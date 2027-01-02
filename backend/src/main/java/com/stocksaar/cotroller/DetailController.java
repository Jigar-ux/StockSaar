package com.stocksaar;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DetailController {
    public record Period(String period, String data) {}
    public record Action(String actionType, LocalDate exDate, BigDecimal value) {}
    public record Risk(BigDecimal yearHigh, BigDecimal lastClose, BigDecimal averageMove, Long dataIssues) {}
    public record Details(String summary, List<Period> financials, List<Action> actions, Risk risk) {}

    private final JdbcClient jdbc;

    public DetailController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/stocks/{symbol}/details")
    public Details details(@PathVariable("symbol") String symbol) {
        String summary = jdbc.sql("SELECT coalesce(summary, '') FROM stocks WHERE exchange = 'NSE' AND symbol = :symbol")
                .param("symbol", symbol).query(String.class).optional().orElse("");
        return new Details(summary,
                jdbc.sql("""
                        SELECT f.period, f.data::text AS data FROM financials f JOIN stocks s ON s.id = f.stock_id
                        WHERE s.exchange = 'NSE' AND s.symbol = :symbol ORDER BY f.period DESC
""").param("symbol", symbol).query(Period.class).list(),
                jdbc.sql("""
                        SELECT a.action_type, a.ex_date, a.value FROM corporate_actions a JOIN stocks s ON s.id = a.stock_id
                        WHERE s.exchange = 'NSE' AND s.symbol = :symbol ORDER BY a.ex_date DESC LIMIT 8
""").param("symbol", symbol).query(Action.class).list(),
                jdbc.sql("""
                        WITH p AS (
                            SELECT d.trade_date, d.close, d.close / nullif(lag(d.close) OVER (ORDER BY d.trade_date), 0) - 1 AS move
                            FROM daily_prices d JOIN stocks s ON s.id = d.stock_id
                            WHERE s.exchange = 'NSE' AND s.symbol = :symbol AND d.trade_date > current_date - 365)
                        SELECT (SELECT max(close) FROM p) AS year_high,
                               (SELECT close FROM p ORDER BY trade_date DESC LIMIT 1) AS last_close,
                               (SELECT avg(abs(move)) * 100 FROM (SELECT move FROM p ORDER BY trade_date DESC LIMIT 20) r) AS average_move,
                               (SELECT count(*) FROM data_issues i JOIN stocks s ON s.id = i.stock_id
                                WHERE s.exchange = 'NSE' AND s.symbol = :symbol) AS data_issues
""").param("symbol", symbol).query(Risk.class).single());
    }
}
