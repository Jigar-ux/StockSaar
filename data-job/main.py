"""StockSaar data job. Collectors are added in the next tasks."""
import os

import psycopg
from apscheduler.schedulers.blocking import BlockingScheduler

DB_URL = os.getenv("DB_URL", "postgresql://stocksaar:stocksaar@localhost:5432/stocksaar")


def heartbeat() -> None:
    """Record a run so the database connection can be checked."""
    with psycopg.connect(DB_URL) as conn:
        conn.execute(
            "INSERT INTO job_runs (source, started_at, finished_at, status) "
            "VALUES ('heartbeat', now(), now(), 'SUCCESS')"
        )
    print("heartbeat recorded")


if __name__ == "__main__":
    heartbeat()
    scheduler = BlockingScheduler(timezone="Asia/Kolkata")
    scheduler.add_job(heartbeat, "interval", minutes=30)
    scheduler.start()
