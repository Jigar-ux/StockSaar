package com.stocksaar;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class StockController {
    public record Stock(String symbol, String name, String sector, BigDecimal price) {}

    private final JdbcClient jdbc;

    public StockController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/stocks")
    public List<Stock> list() {
        return jdbc.sql("""
                SELECT s.symbol, s.name, s.sector, q.price
                FROM stocks s LEFT JOIN latest_quotes q ON q.stock_id = s.id
                WHERE s.is_eligible ORDER BY s.name
                """).query(Stock.class).list();
    }
}
