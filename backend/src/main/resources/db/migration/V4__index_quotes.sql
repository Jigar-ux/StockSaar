CREATE TABLE index_quotes (
    name       VARCHAR(30)   PRIMARY KEY,
    value      NUMERIC(14,2) NOT NULL,
    change_pct NUMERIC(8,2),
    price_time TIMESTAMPTZ   NOT NULL
);
