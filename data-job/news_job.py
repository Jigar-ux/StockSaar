"""Yahoo Finance news for eligible stocks (S3, S4, S12)."""
import hashlib
import re
import time
from datetime import datetime

import psycopg
import yfinance as yf

from config import DB_URL
from price_jobs import finish_run, retry, start_run


def headline_hash(headline):
    words = " ".join(re.findall(r"\w+", headline.lower()))
    return hashlib.sha256(words.encode()).hexdigest()


def parse(item):
    content = item.get("content") or {}
    title = (content.get("title") or "").strip()
    link = content.get("canonicalUrl") or content.get("clickThroughUrl") or {}
    url = link.get("url") or ""
    published = content.get("pubDate")
    if not (title and published and url.startswith(("https://", "http://"))):
        return None
    return title, url, datetime.fromisoformat(published.replace("Z", "+00:00"))


def save(conn, stock_id, title, url, published):
    digest = headline_hash(title)
    with conn.transaction():
        found = conn.execute(
            """SELECT n.id FROM news n
               LEFT JOIN news_links l ON l.news_id = n.id
               WHERE l.url = %s OR (n.headline_hash = %s
                 AND n.published_at BETWEEN %s - interval '3 days' AND %s + interval '3 days')
               LIMIT 1""", (url, digest, published, published)).fetchone()
        news_id = found[0] if found else conn.execute(
            "INSERT INTO news (headline, news_type, published_at, headline_hash) "
            "VALUES (%s, 'NEWS', %s, %s) RETURNING id", (title, published, digest)).fetchone()[0]
        conn.execute("INSERT INTO news_stocks (news_id, stock_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                     (news_id, stock_id))
        conn.execute("INSERT INTO news_links (news_id, url, source) VALUES (%s, %s, 'yahoo') "
                     "ON CONFLICT DO NOTHING", (news_id, url))


def update_news():
    with psycopg.connect(DB_URL, autocommit=True) as conn:
        stocks = conn.execute("SELECT id, symbol FROM stocks WHERE is_eligible").fetchall()
        run_id = start_run(conn, "yahoo_news")
        failed = []
        for stock_id, symbol in stocks:
            try:
                for item in retry(lambda: yf.Ticker(f"{symbol}.NS").news):
                    parsed = parse(item)
                    if parsed:
                        save(conn, stock_id, *parsed)
            except Exception as e:
                failed.append(symbol)
                print(f"{symbol}: {e}")
            time.sleep(0.5)
        finish_run(conn, run_id, len(stocks) - len(failed), len(failed),
                   error=", ".join(failed) or None)
        print(f"News: {len(stocks) - len(failed)} stocks checked, {len(failed)} failed")
