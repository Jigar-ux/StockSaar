"""Latest quotes, daily price update and price checks (S2, S8, S11, S13)."""
import time
from datetime import datetime, timedelta

import psycopg
import yfinance as yf

from config import DB_URL
from load_stocks import IST, fetch_prices, save_prices

CHECKS = """
WITH recent AS (
    SELECT *, avg(volume) OVER (PARTITION BY stock_id ORDER BY trade_date
                                ROWS BETWEEN 20 PRECEDING AND 1 PRECEDING) AS avg_volume
    FROM daily_prices WHERE trade_date > current_date - 90
), sessions AS (  -- a date counts as a session if most stocks have it
    SELECT trade_date FROM recent GROUP BY trade_date
    HAVING count(*) > (SELECT count(DISTINCT stock_id) / 2 FROM recent)
), issues AS (
    SELECT stock_id, trade_date, 'INVALID_OHLC' AS issue_type FROM recent
    WHERE low <= 0 OR high < low OR high < greatest(open, close) OR low > least(open, close)
    UNION ALL
    SELECT stock_id, trade_date, 'SUSPICIOUS_VOLUME' FROM recent
    WHERE volume = 0 OR volume > 10 * avg_volume
    UNION ALL
    SELECT f.stock_id, s.trade_date, 'MISSING_SESSION'
    FROM (SELECT stock_id, min(trade_date) AS first_date FROM recent GROUP BY stock_id) f
    JOIN sessions s ON s.trade_date > f.first_date
    WHERE NOT EXISTS (SELECT 1 FROM recent r
                      WHERE r.stock_id = f.stock_id AND r.trade_date = s.trade_date)
)
INSERT INTO data_issues (stock_id, trade_date, issue_type)
SELECT stock_id, trade_date, issue_type FROM issues
WHERE trade_date > current_date - 30
ON CONFLICT DO NOTHING
"""


def retry(action, attempts=3):
    for attempt in range(1, attempts + 1):
        try:
            return action()
        except Exception:
            if attempt == attempts:
                raise
            time.sleep(5 * attempt)


def download(symbols, **options):
    def action():
        frame = yf.download([f"{s}.NS" for s in symbols], group_by="ticker",
                            auto_adjust=False, progress=False, **options)
        if frame.empty:
            raise ValueError("Yahoo returned no data")
        return frame
    return retry(action)


def start_run(conn, source):
    return conn.execute(
        "INSERT INTO job_runs (source, started_at, status) VALUES (%s, now(), 'RUNNING') RETURNING id",
        (source,)).fetchone()[0]


def finish_run(conn, run_id, done, failed, as_of=None, error=None):
    conn.execute(
        "UPDATE job_runs SET finished_at = now(), status = %s, records_processed = %s, "
        "records_failed = %s, data_as_of = %s, error = %s WHERE id = %s",
        ("FAILED" if failed or error else "SUCCESS", done, failed, as_of, error, run_id))


def update_index():
    """Nifty 50 for the dashboard."""
    bars = retry(lambda: yf.Ticker("^NSEI").history(period="10d", interval="15m"))["Close"].dropna()
    daily = retry(lambda: yf.Ticker("^NSEI").history(period="1mo", interval="1d"))["Close"].dropna()
    start = bars.index[-1].to_pydatetime().astimezone(IST)
    value = float(bars.iloc[-1])
    previous = daily[[d.date() < start.date() for d in daily.index]]
    change = (value / float(previous.iloc[-1]) - 1) * 100 if len(previous) else None
    with psycopg.connect(DB_URL, autocommit=True) as conn:
        conn.execute(
            """INSERT INTO index_quotes (name, value, change_pct, price_time, trend)
               VALUES ('NIFTY50', %s, %s, %s, %s)
               ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value,
                 change_pct = EXCLUDED.change_pct, price_time = EXCLUDED.price_time, trend = EXCLUDED.trend""",
            (value, change, min(start + timedelta(minutes=15), datetime.now(IST)),
             ",".join(f"{v:.2f}" for v in daily)))


def update_quotes():
    try:
        update_index()
    except Exception as e:
        print(f"Nifty 50 failed: {e}")
    with psycopg.connect(DB_URL, autocommit=True) as conn:
        stocks = conn.execute("SELECT id, symbol FROM stocks WHERE is_eligible").fetchall()
        if not stocks:
            print("No eligible stocks. Run load_stocks.py first.")
            return
        run_id = start_run(conn, "yahoo_quotes")
        try:
            symbols = [s for _, s in stocks]
            intraday = download(symbols, period="5d", interval="15m")
            daily = download(symbols, period="10d", interval="1d")
        except Exception as e:  # old quotes stay; their price_time shows their age
            finish_run(conn, run_id, 0, len(stocks), error=str(e))
            print(f"Quotes failed: {e}")
            return
        done, latest = 0, None
        for stock_id, symbol in stocks:
            try:
                bars = intraday[f"{symbol}.NS"]["Close"].dropna()
                price = float(bars.iloc[-1])
                start = bars.index[-1].to_pydatetime().astimezone(IST)
                price_time = min(start + timedelta(minutes=15), datetime.now(IST))
                closes = daily[f"{symbol}.NS"]["Close"].dropna()
                previous = closes[[d.date() < start.date() for d in closes.index]]
                change = price - float(previous.iloc[-1]) if len(previous) else None
                conn.execute(
                    """INSERT INTO latest_quotes (stock_id, price, day_change, price_time, source)
                       VALUES (%s, %s, %s, %s, 'yahoo')
                       ON CONFLICT (stock_id) DO UPDATE SET price = EXCLUDED.price,
                         day_change = EXCLUDED.day_change, price_time = EXCLUDED.price_time,
                         fetched_at = now()""",
                    (stock_id, price, change, price_time))
                done += 1
                latest = max(latest or price_time, price_time)
            except Exception as e:
                print(f"{symbol}: {e}")
        finish_run(conn, run_id, done, len(stocks) - done, latest)
        print(f"Quotes: {done} updated, {len(stocks) - done} failed")


def update_daily():
    with psycopg.connect(DB_URL, autocommit=True) as conn:
        stocks = conn.execute("SELECT id, symbol FROM stocks").fetchall()
        run_id = start_run(conn, "yahoo_daily")
        failed = []
        for stock_id, symbol in stocks:
            try:
                rows = retry(lambda: fetch_prices(symbol))
                if not rows:
                    raise ValueError("no price data")
                with conn.transaction():
                    save_prices(conn, stock_id, rows[-30:])
            except Exception as e:
                failed.append(symbol)
                print(f"{symbol}: {e}")
            time.sleep(0.5)
        conn.execute(CHECKS)
        finish_run(conn, run_id, len(stocks) - len(failed), len(failed),
                   error=", ".join(failed) or None)
        print(f"Daily prices: {len(stocks) - len(failed)} updated, {len(failed)} failed")
