"""Business summary, valuation, annual results, corporate actions and events (S6, S15).

Run once with: python fundamentals_job.py
"""
import math
import time

import psycopg
import yfinance as yf
from psycopg.types.json import Jsonb

from config import DB_URL
from price_jobs import finish_run, retry, start_run

VALUATION = ["marketCap", "trailingPE", "priceToBook", "returnOnEquity", "debtToEquity"]


def clean(value):
    """Missing values stay missing, never zero."""
    if isinstance(value, (int, float)) and math.isfinite(value):
        return float(value)
    return None


def save_data(conn, stock_id, period, data):
    conn.execute(
        """INSERT INTO financials (stock_id, period, data, source) VALUES (%s, %s, %s, 'yahoo')
           ON CONFLICT (stock_id, period) DO UPDATE SET data = EXCLUDED.data, fetched_at = now()""",
        (stock_id, period, Jsonb(data)))


def load(conn, stock_id, symbol):
    ticker = yf.Ticker(f"{symbol}.NS")
    info = retry(lambda: ticker.info)
    if info.get("longBusinessSummary"):
        conn.execute("UPDATE stocks SET summary = %s WHERE id = %s", (info["longBusinessSummary"], stock_id))
    save_data(conn, stock_id, "valuation", {k: clean(info.get(k)) for k in VALUATION})

    income = ticker.income_stmt
    for column in list(income.columns)[:4]:
        save_data(conn, stock_id, f"FY{column.year}", {
            key: clean(income[column].get(label))
            for key, label in (("revenue", "Total Revenue"), ("netIncome", "Net Income"))})

    for stamp, row in ticker.actions.tail(12).iterrows():
        for label, kind in (("Dividends", "DIVIDEND"), ("Stock Splits", "SPLIT")):
            if row.get(label):
                conn.execute(
                    """INSERT INTO corporate_actions (stock_id, action_type, ex_date, value, source)
                       VALUES (%s, %s, %s, %s, 'yahoo')
                       ON CONFLICT (stock_id, action_type, ex_date) DO UPDATE SET value = EXCLUDED.value""",
                    (stock_id, kind, stamp.date(), float(row[label])))

    calendar = ticker.calendar or {}
    earnings = calendar.get("Earnings Date") or []
    save_data(conn, stock_id, "events", {
        "earningsDate": str(earnings[0]) if earnings else None,
        "exDividendDate": str(calendar["Ex-Dividend Date"]) if calendar.get("Ex-Dividend Date") else None})


def update_fundamentals():
    with psycopg.connect(DB_URL, autocommit=True) as conn:
        stocks = conn.execute("SELECT id, symbol FROM stocks WHERE is_eligible ORDER BY symbol").fetchall()
        run_id = start_run(conn, "yahoo_fundamentals")
        failed = []
        for i, (stock_id, symbol) in enumerate(stocks, 1):
            try:
                load(conn, stock_id, symbol)
                print(f"{i}/{len(stocks)} {symbol}")
            except Exception as e:
                failed.append(symbol)
                print(f"{i}/{len(stocks)} {symbol}: FAILED {e}")
            time.sleep(0.5)
        finish_run(conn, run_id, len(stocks) - len(failed), len(failed), error=", ".join(failed) or None)


if __name__ == "__main__":
    update_fundamentals()
