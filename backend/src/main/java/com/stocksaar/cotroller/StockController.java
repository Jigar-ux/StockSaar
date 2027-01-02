package com.stocksaar;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class StockController {
    public record Stock(String symbol, String name, String sector, BigDecimal price,
                        BigDecimal dayChange, OffsetDateTime priceTime) {}

    public record Price(LocalDate tradeDate, BigDecimal close) {}

    public record News(String headline, OffsetDateTime publishedAt, String url, String source) {}

    private final JdbcClient jdbc;

    public StockController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/stocks")
    public List<Stock> list() {
        return jdbc.sql("""
                SELECT s.symbol, s.name, s.sector, q.price, q.day_change, q.price_time
                FROM stocks s LEFT JOIN latest_quotes q ON q.stock_id = s.id
                WHERE s.is_eligible ORDER BY s.name
                """).query(Stock.class).list();
    }

    @GetMapping("/api/stocks/{symbol}/prices")
    public List<Price> prices(@PathVariable("symbol") String symbol) {
        return jdbc.sql("""
                SELECT p.trade_date, p.close
                FROM daily_prices p JOIN stocks s ON s.id = p.stock_id
                WHERE s.exchange = 'NSE' AND s.symbol = :symbol
                  AND p.trade_date > current_date - 365
                ORDER BY p.trade_date
                """).param("symbol", symbol).query(Price.class).list();
    }

    @GetMapping("/api/stocks/{symbol}/news")
    public List<News> news(@PathVariable("symbol") String symbol) {
        return jdbc.sql("""
                SELECT n.headline, n.published_at,
                       l.url, l.source
                FROM news n
                JOIN LATERAL (SELECT url, source FROM news_links
                              WHERE news_id = n.id ORDER BY url LIMIT 1) l ON TRUE
                JOIN news_stocks ns ON ns.news_id = n.id
                JOIN stocks s ON s.id = ns.stock_id
                WHERE s.exchange = 'NSE' AND s.symbol = :symbol
                ORDER BY n.published_at DESC LIMIT 10
                """).param("symbol", symbol).query(News.class).list();
    }
}
