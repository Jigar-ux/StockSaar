"""Download the Nifty 500 list, store daily prices and apply the liquidity rule.

Usage: python load_stocks.py                 (downloads the list)
       python load_stocks.py some_file.csv   (uses a file you already have)
"""
import csv
import math
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import psycopg
import yfinance as yf

from config import DB_URL

MIN_TRADED_VALUE = 25_00_00_000  # Rs 25 crore
IST = ZoneInfo("Asia/Kolkata")


LIST_URLS = [
    "https://nsearchives.nseindia.com/content/indices/ind_nifty500list.csv",
    "https://www.niftyindices.com/IndexConstituent/ind_nifty500list.csv",
]
LIST_FILE = Path(__file__).with_name("ind_nifty500list.csv")


def download_list():
    for url in LIST_URLS:
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(request, timeout=30) as response:
                body = response.read()
            if not body.lstrip(b"\xef\xbb\xbf").startswith(b"Company Name"):
                raise ValueError("response is not the expected CSV")
            LIST_FILE.write_bytes(body)
            print(f"Downloaded the Nifty 500 list from {url}")
            return LIST_FILE
        except Exception as e:
            print(f"Could not download from {url}: {e}")
    sys.exit("Download failed. Get the CSV in a browser and pass its path to this script.")


def read_list(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = [
            (r["Symbol"].strip(), r["Company Name"].strip(), r["Industry"].strip(),
             r["ISIN Code"].strip())
            for r in csv.DictReader(f)
            if not r["Symbol"].startswith("DUMMY")
        ]
    if len(rows) < 450:
        sys.exit(f"Only {len(rows)} stocks in {path}. Is this the Nifty 500 file?")
    return rows


def number(value):
    return None if value is None or math.isnan(value) else float(value)


def fetch_prices(symbol):
    frame = yf.Ticker(f"{symbol}.NS").history(period="3y", auto_adjust=False)
    now = datetime.now(IST)
    rows = []
    for stamp, r in frame.iterrows():
        day = stamp.date()
        if day == now.date() and now.hour < 16:
            continue  # today's candle is not complete yet
        if number(r["Close"]) is None:
            continue
        volume = number(r["Volume"])
        rows.append((day, number(r["Open"]), number(r["High"]), number(r["Low"]),
                     number(r["Close"]), number(r.get("Adj Close")),
                     None if volume is None else int(volume)))
    return rows


def save_prices(conn, stock_id, rows):
    conn.cursor().executemany(
        """INSERT INTO daily_prices
             (stock_id, trade_date, open, high, low, close, adj_close, volume, source)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'yahoo')
           ON CONFLICT (stock_id, trade_date) DO UPDATE SET
             open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low,
             close = EXCLUDED.close, adj_close = EXCLUDED.adj_close,
             volume = EXCLUDED.volume, fetched_at = now()""",
        [(stock_id, *row) for row in rows],
    )


def is_liquid(rows):
    last = [r for r in rows if r[6] is not None][-20:]
    return len(last) == 20 and sum(r[4] * r[6] for r in last) / 20 >= MIN_TRADED_VALUE


def main(path):
    stocks = read_list(path)
    failed = []
    with psycopg.connect(DB_URL, autocommit=True) as conn:
        run_id = conn.execute(
            "INSERT INTO job_runs (source, started_at, status) "
            "VALUES ('stock_load', now(), 'RUNNING') RETURNING id").fetchone()[0]
        # Stocks that have left the index stop being eligible.
        conn.execute("UPDATE stocks SET is_eligible = FALSE WHERE exchange = 'NSE' AND symbol <> ALL(%s)",
                     ([s[0] for s in stocks],))
        for i, (symbol, name, sector, isin) in enumerate(stocks, 1):
            stock_id = conn.execute(
                """INSERT INTO stocks (exchange, symbol, name, sector, isin) VALUES ('NSE', %s, %s, %s, %s)
                   ON CONFLICT (exchange, symbol) DO UPDATE SET
                     name = EXCLUDED.name, sector = EXCLUDED.sector, isin = EXCLUDED.isin
                   RETURNING id""", (symbol, name, sector, isin)).fetchone()[0]
            try:
                rows = fetch_prices(symbol)
                if not rows:
                    raise ValueError("no price data")
                with conn.transaction():
                    save_prices(conn, stock_id, rows)
                    conn.execute("UPDATE stocks SET is_eligible = %s WHERE id = %s",
                                 (is_liquid(rows), stock_id))
                print(f"{i}/{len(stocks)} {symbol}: {len(rows)} days")
            except Exception as e:  # keep old data and carry on with the next stock
                failed.append(symbol)
                print(f"{i}/{len(stocks)} {symbol}: FAILED {e}")
            time.sleep(0.5)
        conn.execute(
            "UPDATE job_runs SET finished_at = now(), status = %s, error = %s, "
            "records_processed = %s, records_failed = %s WHERE id = %s",
            ("FAILED" if failed else "SUCCESS", ", ".join(failed) or None,
             len(stocks) - len(failed), len(failed), run_id))
    print(f"Done. {len(failed)} failed.")


if __name__ == "__main__":
    if len(sys.argv) > 2:
        sys.exit(__doc__)
    main(sys.argv[1] if len(sys.argv) == 2 else download_list())
