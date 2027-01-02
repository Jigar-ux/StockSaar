# StockSaar: Short-Term Stock Analysis Requirements

Business requirements draft, 30 December 2026

## Goal

Help a user find stocks that may gain over a holding period of up to one week, explain why, and show the likely range of profit and loss. The app does not place trades; the user decides and buys through their own broker.

No app can guarantee profit or reach 100% success. Success means paper results that beat the Nifty 50 after costs and tax over at least 3 months and 100 ideas, with no more than a 5% fall in total capital from its peak (proposed).

**Current app status:** new project, built from scratch.

## Scope

Assumed market: Indian equities on NSE and BSE, buying shares for delivery. Excluded from the first version: intraday, futures and options, borrowed money and automatic order placement.

## Functional requirements

| ID | Requirement | Done when |
| --- | --- | --- |
| F1 | Collect prices, volumes and corporate actions | Each figure shows its source and time |
| F2 | Collect news | Yahoo Finance news; each item is linked to a company, dated, de-duplicated and traceable |
| F3 | Rate news impact | Positive, negative or neutral, with reason and confidence |
| F4 | Screen for candidates | Up to 3 ranked ideas a day, using the screening rules below |
| F5 | Stock detail page | Business, financials, valuation, price history, news, upcoming events and risks |
| F6 | Holding-period estimate | User picks 1 to 5 trading days and amount; app shows a probable range from similar past cases and the chance of hitting the stop-loss, after costs and tax |
| F7 | Exit plan | Every idea has an entry range, target, expiry date and a stop-loss based on how much the stock normally moves; the amount invested keeps planned loss within 1% of total capital, including costs |
| F8 | Alerts | Web notification and email for target, stop-loss or important news; prices checked every 15 minutes in market hours |
| F9 | Track record | Every past idea is kept, including losers, and compared with the index |

## Screening, settings and operation

Numbers here are proposed starting points to test and adjust.

- Platform: web app.
- Stocks covered: Nifty 500 with average daily traded value of at least ₹25 crore.
- Score: news 40%, price trend 30%, volume 30% (initial hypothesis to test).
- Settings: total capital set by the owner, at most 20% per stock and 5 open positions.
- Weekly loss limit: stop new ideas after a 3% fall in total capital in a week.
- Trade journal: record actual buys and sells, and base alerts and real profit on them.
- Daily schedule: ideas by 8 PM IST after market close, news rechecked at 8:30 AM. If a refresh fails, show no ideas.
- Stop-loss: place it with the broker, because app alerts can be late.

## Trading rules and acceptance

The score and loss settings are proposals to test.

- Entry: skip an idea if the stock opens outside its entry range.
- Exit: at target, stop-loss or the close on the expiry day, whichever comes first.
- News score: from -2 (very negative) to +2 (very positive), using news up to 3 trading days old. Record the reason for each score.
- News history: save news from day one and test the news score with paper money.
- Paper results: report all ideas and the 5-position portfolio. The success target uses the portfolio.
- Weekly loss: count both sold and open positions.
- Stale data: show the price time and pause price alerts when data is more than 30 minutes old in market hours.
- Loss limit: planned loss per idea is at most 1% of total capital, and across all open positions at most 3%.
- Access: if the app is online, require login and back up data daily.

## User stories

- As the owner, I want to see today's ideas with reasons, so that I can decide what to buy.
- As the owner, I want to record my buys and sells, so that I can see my real profit.
- As the owner, I want exit alerts, so that I can act in time.

## Acceptance criteria by phase

- Phase 1: stock pages show sourced, time-stamped prices and news; the track record saves entries and keeps history.
- Phase 2: screening gives the same ranking for the same data, and past-data results include costs.
- Phase 3: exits and alerts follow the rules above in test cases.
- Phase 4: the success target in the Goal section is met before real money is used.

## Safeguards that improve results

- Test each method on past data it was not built on, including brokerage, taxes and price slippage.
- Run it with paper money for at least three months before anyone relies on it.
- Limit the amount at risk per stock and per sector.
- Filter out illiquid stocks, penny stocks and suspected pump-and-dump activity.
- Show "no good opportunity today" when nothing meets the bar.
- Have the app abstain when data is stale or sources conflict.

## Quality requirements

- Use Yahoo Finance for now, through the unofficial yfinance library, for personal use only. Data can be delayed or incomplete, and access can break without notice. Keep the data source replaceable.
- Show the delay on all data.
- Keep a record of what data and model version produced each idea.
- Protect user accounts and data.

## Legal requirement

This version is for the owner's personal use. If that changes: in India, giving buy, sell or hold calls or price targets to others generally requires [SEBI Research Analyst registration](https://www.fintegrationfs.com/india-fintech-licenses/sebi-research-analyst), and SEBI has treated algorithm-generated signals as research recommendations ([Moneylife report](https://www.moneylife.in/article/research-analyst-registrations-of-prerna-sharma-and-priyanka-yadav-cancelled-by-sebi-over-serious-regulatory-lapses/81628.html)). The app must never promise assured returns. Consult a securities lawyer before sharing it with anyone.

## Release plan

1. Data, news, stock detail pages and track record (F1, F2, F5, F9).
2. Screening and news rating, tested on past data (F3, F4).
3. Estimates and exit plans with paper money (F6, F7), then alerts (F8).
4. Use real money only after acceptable paper results.

## Owner decisions

- Users: the owner only, for now.
- Objective: rank ideas by the highest expected gain after costs, within the loss limit.
- Loss limit: at most 1% of total capital per idea and 3% across open positions. A price gap can cause a larger loss.
- Data source: Yahoo Finance for now.

## Added safeguards

- Each idea shows a probable return range after brokerage, taxes and slippage, with confidence, evidence and risks.
- Show how often the target and stop-loss were hit historically; show "not enough data" when the sample is too small.
- Record every idea, including skipped, expired and losing ones.
- Test on unseen past data in phase 2, with no use of information from after each idea's date.
- Paper trade in phase 3. Phase 4 is the final pass or fail check before real money.

## Sign-off

Phase 1 (F1, F2, F5, F9) approved by the owner on 30 December 2026. Later phases remain draft.

## Data collection limitation (approved by the owner)

NSE and BSE announcements are out of scope. News comes from Yahoo Finance only. The Nifty 500 list is downloaded by hand.

## Dashboard

F10: a dashboard summarising Nifty 50, recorded performance, open positions, latest news and data health. Total capital is set by the owner.
