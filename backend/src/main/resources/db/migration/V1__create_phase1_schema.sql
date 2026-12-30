-- StockSaar phase 1 schema (PostgreSQL). Managed by Flyway from Spring Boot.

CREATE TABLE stocks (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    symbol      VARCHAR(30)  NOT NULL UNIQUE,
    name        VARCHAR(200) NOT NULL,
    sector      VARCHAR(100),
    summary     TEXT,
    is_eligible BOOLEAN      NOT NULL DEFAULT FALSE
);

CREATE TABLE daily_prices (
    stock_id   BIGINT        NOT NULL REFERENCES stocks(id),
    trade_date DATE          NOT NULL,
    open       NUMERIC(14,4),
    high       NUMERIC(14,4),
    low        NUMERIC(14,4),
    close      NUMERIC(14,4),
    adj_close  NUMERIC(14,4),
    volume     BIGINT,
    source     VARCHAR(30)   NOT NULL,
    fetched_at TIMESTAMPTZ   NOT NULL DEFAULT now(),
    PRIMARY KEY (stock_id, trade_date)
);

CREATE TABLE latest_quotes (
    stock_id   BIGINT        PRIMARY KEY REFERENCES stocks(id),
    price      NUMERIC(14,4),
    day_change NUMERIC(14,4),
    price_time TIMESTAMPTZ,
    source     VARCHAR(30)   NOT NULL,
    fetched_at TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE TABLE corporate_actions (
    stock_id    BIGINT        NOT NULL REFERENCES stocks(id),
    action_type VARCHAR(20)   NOT NULL,
    ex_date     DATE          NOT NULL,
    value       NUMERIC(14,6),
    source      VARCHAR(30)   NOT NULL,
    fetched_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
    PRIMARY KEY (stock_id, action_type, ex_date)
);

CREATE TABLE financials (
    stock_id   BIGINT      NOT NULL REFERENCES stocks(id),
    period     VARCHAR(20) NOT NULL,
    data       JSONB       NOT NULL,
    source     VARCHAR(30) NOT NULL,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (stock_id, period)
);

CREATE TABLE news (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    headline     TEXT        NOT NULL,
    news_type    VARCHAR(20) NOT NULL CHECK (news_type IN ('NEWS', 'ANNOUNCEMENT', 'EVENT')),
    published_at TIMESTAMPTZ NOT NULL,
    fetched_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE news_stocks (
    news_id  BIGINT NOT NULL REFERENCES news(id) ON DELETE CASCADE,
    stock_id BIGINT NOT NULL REFERENCES stocks(id),
    PRIMARY KEY (news_id, stock_id)
);

CREATE TABLE news_links (
    news_id BIGINT      NOT NULL REFERENCES news(id) ON DELETE CASCADE,
    url     TEXT        NOT NULL,
    source  VARCHAR(30) NOT NULL,
    PRIMARY KEY (news_id, url)
);

CREATE TABLE track_entries (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    stock_id    BIGINT        NOT NULL REFERENCES stocks(id),
    entry_date  DATE          NOT NULL,
    reason      TEXT          NOT NULL,
    entry_price NUMERIC(14,4) NOT NULL CHECK (entry_price > 0),
    target      NUMERIC(14,4),
    stop_loss   NUMERIC(14,4),
    quantity    INTEGER       NOT NULL CHECK (quantity > 0),
    exit_price  NUMERIC(14,4) CHECK (exit_price > 0),
    exit_date   DATE,
    result      NUMERIC(16,4),
    version     INTEGER       NOT NULL DEFAULT 1,
    CHECK ((exit_price IS NULL) = (exit_date IS NULL)),
    CHECK (exit_date >= entry_date)
);

CREATE TABLE track_history (
    entry_id   BIGINT      NOT NULL REFERENCES track_entries(id),
    version    INTEGER     NOT NULL,
    old_values JSONB       NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (entry_id, version)
);

CREATE TABLE job_runs (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source      VARCHAR(30) NOT NULL,
    started_at  TIMESTAMPTZ NOT NULL,
    finished_at TIMESTAMPTZ,
    status      VARCHAR(20) NOT NULL CHECK (status IN ('RUNNING', 'SUCCESS', 'FAILED')),
    error       TEXT
);

CREATE INDEX idx_news_published   ON news (published_at DESC);
CREATE INDEX idx_news_stocks      ON news_stocks (stock_id);
CREATE INDEX idx_news_links_url   ON news_links (url);
CREATE INDEX idx_track_stock      ON track_entries (stock_id);
CREATE INDEX idx_job_runs_source  ON job_runs (source, started_at DESC);
