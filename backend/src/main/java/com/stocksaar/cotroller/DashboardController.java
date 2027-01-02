package com.stocksaar;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DashboardController {
    public record Index(BigDecimal value, BigDecimal changePct, OffsetDateTime priceTime, String trend) {}
    public record Row(String symbol, String name, BigDecimal price, BigDecimal dayChange, Long volume, String trend) {}
    public record Headline(String symbol, String headline, OffsetDateTime publishedAt, String url) {}
    public record Job(String source, String status, OffsetDateTime finishedAt, Integer recordsFailed) {}
    public record Dashboard(Index nifty, List<Row> stocks, List<Headline> news, List<Job> jobs) {}

    private final JdbcClient jdbc;

    public DashboardController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/dashboard")
    public Dashboard dashboard() {
        Index nifty = jdbc.sql("SELECT value, change_pct, price_time, trend FROM index_quotes WHERE name = 'NIFTY50'")
                .query(Index.class).optional().orElse(null);
        return new Dashboard(nifty,
                jdbc.sql("""
                        SELECT s.symbol, s.name, q.price, q.day_change, d.volume,
                               (SELECT string_agg(h.close::text, ',' ORDER BY h.trade_date) FROM daily_prices h
                                WHERE h.stock_id = s.id AND h.trade_date > current_date - 31) AS trend
                        FROM stocks s
                        LEFT JOIN latest_quotes q ON q.stock_id = s.id
                        LEFT JOIN LATERAL (SELECT volume, close FROM daily_prices p WHERE p.stock_id = s.id
                                           ORDER BY trade_date DESC LIMIT 1) d ON TRUE
                        WHERE s.is_eligible
                        ORDER BY d.close * d.volume DESC NULLS LAST LIMIT 5
""").query(Row.class).list(),
                jdbc.sql("""
                        SELECT s.symbol, n.headline, n.published_at,
                               (SELECT min(url) FROM news_links l WHERE l.news_id = n.id) AS url
                        FROM news n
                        JOIN LATERAL (SELECT stock_id FROM news_stocks WHERE news_id = n.id LIMIT 1) ns ON TRUE
                        JOIN stocks s ON s.id = ns.stock_id
                        ORDER BY n.published_at DESC LIMIT 4
""").query(Headline.class).list(),
                jdbc.sql("""
                        SELECT DISTINCT ON (source) source, status, finished_at, records_failed
                        FROM job_runs WHERE source <> 'heartbeat' ORDER BY source, started_at DESC
""").query(Job.class).list());
    }
}
