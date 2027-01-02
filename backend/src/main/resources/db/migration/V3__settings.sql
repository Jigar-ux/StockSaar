-- Single-row owner settings.
CREATE TABLE settings (
    id            INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    total_capital NUMERIC(16,2) CHECK (total_capital > 0)
);
INSERT INTO settings (id) VALUES (1);
