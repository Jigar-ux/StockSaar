package com.stocksaar;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/track")
public class TrackController {
    public record Entry(Long id, String symbol, LocalDate entryDate, String reason, BigDecimal entryPrice,
                        BigDecimal target, BigDecimal stopLoss, Integer quantity, BigDecimal exitPrice,
                        LocalDate exitDate, BigDecimal estimatedCosts, BigDecimal actualCosts,
                        BigDecimal result, Integer version, BigDecimal currentPrice) {}

    public record Change(Integer version, OffsetDateTime changedAt, String oldValues) {}

    public record Capital(BigDecimal totalCapital) {}

    private final JdbcClient jdbc;

    public TrackController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    public List<Entry> list() {
        return jdbc.sql("""
                SELECT t.id, s.symbol, t.entry_date, t.reason, t.entry_price, t.target, t.stop_loss,
                       t.quantity, t.exit_price, t.exit_date, t.estimated_costs, t.actual_costs,
                       t.result, t.version, q.price AS current_price
                FROM track_entries t
                JOIN stocks s ON s.id = t.stock_id
                LEFT JOIN latest_quotes q ON q.stock_id = s.id
                ORDER BY t.entry_date DESC, t.id DESC
                """).query(Entry.class).list();
    }

    @GetMapping("/symbols")
    public List<String> symbols() {
        return jdbc.sql("SELECT symbol FROM stocks WHERE exchange = 'NSE' ORDER BY symbol")
                .query(String.class).list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public void add(@RequestBody Entry e) {
        bind(jdbc.sql("""
                INSERT INTO track_entries (stock_id, entry_date, reason, entry_price, target, stop_loss,
                    quantity, exit_price, exit_date, estimated_costs, actual_costs, result)
                VALUES (:stockId, :entryDate, :reason, :entryPrice, :target, :stopLoss,
                    :quantity, :exitPrice, :exitDate, :estimatedCosts, :actualCosts, :result)
                """), e).update();
    }

    /** Keeps the previous values in track_history before changing an entry. */
    @PutMapping("/{id}")
    @Transactional
    public void update(@PathVariable("id") long id, @RequestBody Entry e) {
        jdbc.sql("""
                INSERT INTO track_history (entry_id, version, old_values)
                SELECT id, version, to_jsonb(t) FROM track_entries t WHERE id = :id AND version = :version
                """).param("id", id).param("version", e.version()).update();
        int changed = bind(jdbc.sql("""
                UPDATE track_entries SET stock_id = :stockId, entry_date = :entryDate, reason = :reason,
                    entry_price = :entryPrice, target = :target, stop_loss = :stopLoss, quantity = :quantity,
                    exit_price = :exitPrice, exit_date = :exitDate, estimated_costs = :estimatedCosts,
                    actual_costs = :actualCosts, result = :result, version = version + 1
                WHERE id = :id AND version = :version
                """), e).param("id", id).param("version", e.version()).update();
        if (changed == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Entry changed or missing. Reload and try again.");
        }
    }

    @GetMapping("/{id}/history")
    public List<Change> history(@PathVariable("id") long id) {
        return jdbc.sql("""
                SELECT version, changed_at, old_values::text AS old_values
                FROM track_history WHERE entry_id = :id ORDER BY version DESC
                """).param("id", id).query(Change.class).list();
    }

    @GetMapping("/capital")
    public Capital capital() {
        return jdbc.sql("SELECT total_capital FROM settings WHERE id = 1").query(Capital.class).single();
    }

    @PutMapping("/capital")
    public void setCapital(@RequestBody Capital c) {
        require(positive(c.totalCapital()), "Capital must be above zero");
        jdbc.sql("UPDATE settings SET total_capital = :capital WHERE id = 1")
                .param("capital", c.totalCapital()).update();
    }

    private JdbcClient.StatementSpec bind(JdbcClient.StatementSpec sql, Entry e) {
        require(e.entryDate() != null && e.reason() != null && !e.reason().isBlank(), "Date and reason are required");
        require(positive(e.entryPrice()) && e.quantity() != null && e.quantity() > 0, "Price and quantity must be above zero");
        require((e.exitPrice() == null) == (e.exitDate() == null), "Enter both exit price and exit date");
        require(e.exitPrice() == null || positive(e.exitPrice()), "Exit price must be above zero");
        require(e.exitDate() == null || !e.exitDate().isBefore(e.entryDate()), "Exit date is before entry date");
        require(notNegative(e.estimatedCosts()) && notNegative(e.actualCosts()), "Costs cannot be negative");
        long stockId = jdbc.sql("SELECT id FROM stocks WHERE exchange = 'NSE' AND symbol = :symbol")
                .param("symbol", e.symbol()).query(Long.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown stock symbol"));

        // Result is after costs: actual costs if entered, otherwise the estimate.
        BigDecimal result = null;
        if (e.exitPrice() != null) {
            BigDecimal costs = e.actualCosts() != null ? e.actualCosts()
                    : e.estimatedCosts() != null ? e.estimatedCosts() : BigDecimal.ZERO;
            result = e.exitPrice().subtract(e.entryPrice())
                    .multiply(BigDecimal.valueOf(e.quantity())).subtract(costs);
        }
        return sql.param("stockId", stockId).param("entryDate", e.entryDate()).param("reason", e.reason().strip())
                .param("entryPrice", e.entryPrice()).param("target", e.target()).param("stopLoss", e.stopLoss())
                .param("quantity", e.quantity()).param("exitPrice", e.exitPrice()).param("exitDate", e.exitDate())
                .param("estimatedCosts", e.estimatedCosts()).param("actualCosts", e.actualCosts())
                .param("result", result);
    }

    private static boolean positive(BigDecimal v) {
        return v != null && v.signum() > 0;
    }

    private static boolean notNegative(BigDecimal v) {
        return v == null || v.signum() >= 0;
    }

    private static void require(boolean ok, String message) {
        if (!ok) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
        }
    }
}
