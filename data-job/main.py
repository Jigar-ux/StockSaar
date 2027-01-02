"""StockSaar data job. Keep it running; times are IST."""
from apscheduler.schedulers.blocking import BlockingScheduler

import load_stocks
from fundamentals_job import update_fundamentals
from news_job import update_news
from price_jobs import update_daily, update_quotes


def weekly_stock_load():
    try:
        load_stocks.main(load_stocks.LIST_FILE)
    except (SystemExit, FileNotFoundError) as e:  # missing or wrong list file
        print(e)


if __name__ == "__main__":
    update_quotes()
    update_news()
    scheduler = BlockingScheduler(timezone="Asia/Kolkata",
                                  job_defaults={"coalesce": True, "misfire_grace_time": 3600})
    scheduler.add_job(update_quotes, "cron", day_of_week="mon-fri", hour="9-15", minute="1,16,31,46")
    scheduler.add_job(update_fundamentals, "cron", day_of_week="sun", hour=10)
    scheduler.add_job(update_news, "interval", minutes=30)
    scheduler.add_job(update_daily, "cron", day_of_week="mon-fri", hour=16, minute=30)
    scheduler.add_job(weekly_stock_load, "cron", day_of_week="sat", hour=10)
    scheduler.start()
