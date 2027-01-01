-- Phase 1 additions (S9 to S15). S10 and S15 need no change: V1 already has them.

-- S9: exchange and instrument identifiers
ALTER TABLE stocks ADD COLUMN exchange VARCHAR(10) NOT NULL DEFAULT 'NSE';
ALTER TABLE stocks ADD COLUMN isin VARCHAR(12);
ALTER TABLE stocks DROP CONSTRAINT stocks_symbol_key;
ALTER TABLE stocks ADD CONSTRAINT stocks_exchange_symbol_key UNIQUE (exchange, symbol);
ALTER TABLE stocks ADD CONSTRAINT stocks_exchange_isin_key UNIQUE (exchange, isin);

-- S11: price data problems
CREATE TABLE data_issues (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    stock_id    BIGINT      NOT NULL REFERENCES stocks(id),
    trade_date  DATE        NOT NULL,
    issue_type  VARCHAR(30) NOT NULL,
    detail      TEXT,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (stock_id, trade_date, issue_type)
);

-- S12: duplicate news matching
ALTER TABLE news ADD COLUMN headline_hash CHAR(64);
CREATE INDEX idx_news_headline_hash ON news (headline_hash);

-- S13: job monitoring
ALTER TABLE job_runs ADD COLUMN records_processed INTEGER;
ALTER TABLE job_runs ADD COLUMN records_failed INTEGER;
ALTER TABLE job_runs ADD COLUMN data_as_of TIMESTAMPTZ;

-- S14: transaction costs
ALTER TABLE track_entries ADD COLUMN estimated_costs NUMERIC(14,4) CHECK (estimated_costs >= 0);
ALTER TABLE track_entries ADD COLUMN actual_costs NUMERIC(14,4) CHECK (actual_costs >= 0);
