# StockSaar: System Requirements, Phase 1

Draft dated 30 December 2026. Implements business requirements F1, F2, F5 and F9 in `BUSINESS_REQUIREMENTS.md`.

## Setup

- Back end: Java with Spring Boot (screen APIs and track record)
- Data job: Python with yfinance, run on a schedule with APScheduler (prices, corporate actions, financials, news)
- Database: PostgreSQL
- Front end: React
- Runs on the owner's Mac first; login and daily backups are needed if it goes online.

The Python job writes market data and job status. Spring Boot reads that data and writes track record entries and their history. The job and the back end communicate only through the database.

## System requirements

| ID | For | Requirement | Behaviour |
| --- | --- | --- | --- |
| S1 | F1 | Stock list | Load the Nifty 500; weekly, keep stocks with a 20-day average daily traded value of at least ₹25 crore |
| S2 | F1 | Prices and corporate actions | Store daily prices and corporate actions after market close; keep 3 years of history; refresh delayed prices every 15 minutes in market hours |
| S3 | F2 | News and announcements | Collect Yahoo Finance news every 30 minutes; store headline, link, source, publish time and company |
| S4 | F2 | Duplicates | Merge items with the same link or near-identical headline for the same company, keeping all source links |
| S5 | F5 | Stock list screen | Search by name, filter by sector; show price, daily change and data time |
| S6 | F5 | Stock detail screen | Show business summary, price chart, financials, valuation, news, upcoming events and risks |
| S7 | F9 | Track record | Owner adds entries manually; edits keep the earlier version; entries are never permanently deleted |
| S8 | F1, F2 | Failures | Retry 3 times, then keep the old data, mark it stale and show the error |

## Track record fields

Stock, date, reason, entry price, target, stop-loss, quantity, exit price, exit date and result. Exit fields stay empty while the entry is open.

## Data rules

- Every price and news item shows its source and time, in IST.
- Missing values show as "not available", never as zero.

## Acceptance checks

- A stock page shows prices and news with source and time.
- The same news item collected twice appears once.
- When a source fails, old data is marked stale.
- Editing a track record entry keeps the previous version.

## Before development

- Confirm that Yahoo terms allow the planned collection.
- Decide the source for business summaries, upcoming events and risks where Yahoo Finance has gaps.

## Approved screen design (version F)

Dark dashboard with a left menu: Dashboard, Stocks, Track record and Data status. The Dashboard shows Nifty 50, eligible stock count, closed entries, recorded performance (gross, net, return on total capital), open positions, latest news, eligible stocks and data health. No company logos.

Mockups: https://claude.ai/artifact/CYh1nULjonrfXt6ehUFnM1

## Additions after sign-off (approved by the owner)

Database changes go in a new `V2` migration; `V1` stays unchanged.

### Phase 1

| ID | Requirement |
| --- | --- |
| S9 | Store exchange and instrument identifiers (ISIN) to distinguish NSE and BSE listings |
| S10 | Keep adjusted and unadjusted prices clearly separate |
| S11 | Flag missing sessions, invalid open/high/low/close values and suspicious volumes |
| S12 | Match duplicate news by a hash of the normalised headline as well as the URL |
| S13 | Record rows processed, failures and data freshness for each job |
| S14 | Store estimated and actual transaction costs on track record entries and show results after them |
| S15 | Collect splits, bonuses and dividends |

### Phases 2 and 3

- Account for corporate actions in historical analysis.
- Prevent future information from leaking into historical recommendations.
- Record confidence, evidence and target and stop-loss hit frequencies.

## Data collection limitation (approved by the owner)

NSE and BSE announcements are out of scope. News comes from Yahoo Finance only. The Nifty 500 list is downloaded by hand.
