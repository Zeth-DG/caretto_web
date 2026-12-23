package com.caretto.app.admin;

import com.caretto.app.orders.OrderStatus;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Los DTOs de admin deben serializarse con los nombres snake_case del
 * contrato (docs/openapi.yaml). Un ObjectMapper "pelado" valida solo lo
 * declarado en cada record.
 */
class AdminContractResponseTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void adminMenuUsaLosNombresDelContrato() throws Exception {
        AdminMenuResponse menu = new AdminMenuResponse(
                2L,
                LocalDate.of(2024, 5, 21),
                true,
                List.of(new AdminMenuItemResponse(
                        10L, "Pastel de Chocolate",
                        new BigDecimal("250.00"), 10, null)));

        JsonNode json = mapper.readTree(mapper.writeValueAsString(menu));

        assertTrue(json.has("menu_day_id"), json.toString());
        assertTrue(json.has("date"), json.toString());
        assertTrue(json.has("is_published"), json.toString());
        assertTrue(json.get("is_published").asBoolean());
        JsonNode item = json.get("items").get(0);
        assertTrue(item.has("product_id"), item.toString());
        assertTrue(item.has("name"), item.toString());
        assertTrue(item.has("base_price"), item.toString());
        assertTrue(item.has("stock_limit"), item.toString());
        assertTrue(item.has("price_override"), item.toString());
        assertTrue(item.get("price_override").isNull());

        String raw = mapper.writeValueAsString(menu);
        assertFalse(raw.contains("menuDayId"), raw);
        assertFalse(raw.contains("isPublished"), raw);
        assertFalse(raw.contains("stockLimit"), raw);
    }

    @Test
    void paginatedAdminOrdersUsaLosNombresDelContrato() throws Exception {
        AdminOrderSummary summary = new AdminOrderSummary(
                UUID.fromString("123e4567-e89b-12d3-a456-426614174000"),
                OrderStatus.PENDING,
                new BigDecimal("450.00"),
                OffsetDateTime.of(2024, 5, 20, 8, 30, 0, 0, ZoneOffset.ofHours(-6)),
                new AdminCustomerRef(
                        UUID.fromString("550e8400-e29b-41d4-a716-446655440000"),
                        "cliente@ejemplo.com"),
                new AdminOrderSlot(1L, LocalDate.of(2024, 5, 20), LocalTime.of(14, 0)));
        PaginatedAdminOrders page = new PaginatedAdminOrders(List.of(summary), 1, 20, 1, 1);

        JsonNode json = mapper.readTree(mapper.writeValueAsString(page));

        assertTrue(json.has("items"), json.toString());
        assertTrue(json.has("page"), json.toString());
        assertTrue(json.has("page_size"), json.toString());
        assertTrue(json.has("total_items"), json.toString());
        assertTrue(json.has("total_pages"), json.toString());
        assertEquals(1, json.get("total_items").asInt());

        JsonNode item = json.get("items").get(0);
        assertTrue(item.has("order_public_id"), item.toString());
        assertEquals("PENDING", item.get("status").asText());
        assertTrue(item.has("total"), item.toString());
        assertTrue(item.has("created_at"), item.toString());
        String createdAt = item.get("created_at").asText();
        assertTrue(createdAt.startsWith("2024-05-20T08:30"), createdAt);
        assertTrue(createdAt.endsWith("-06:00"), createdAt);

        JsonNode customer = item.get("customer");
        assertTrue(customer.has("public_id"), customer.toString());
        assertTrue(customer.has("email"), customer.toString());

        JsonNode slot = item.get("slot");
        assertTrue(slot.has("slot_id"), slot.toString());
        assertTrue(slot.has("date"), slot.toString());
        assertTrue(slot.has("time"), slot.toString());

        String raw = mapper.writeValueAsString(page);
        assertFalse(raw.contains("orderPublicId"), raw);
        assertFalse(raw.contains("pageSize"), raw);
        assertFalse(raw.contains("totalItems"), raw);
    }

    @Test
    void adminPickupSlotUsaLosNombresDelContrato() throws Exception {
        AdminPickupSlotDto slot = new AdminPickupSlotDto(1L, LocalTime.MIN.plusHours(14), 10, 3, false);

        JsonNode json = mapper.readTree(mapper.writeValueAsString(slot));

        assertTrue(json.has("slot_id"), json.toString());
        assertTrue(json.has("time"), json.toString());
        assertTrue(json.has("max_capacity"), json.toString());
        assertTrue(json.has("current_orders"), json.toString());
        assertTrue(json.has("is_blocked"), json.toString());
        assertEquals("14:00:00", json.get("time").asText());

        String raw = mapper.writeValueAsString(slot);
        assertFalse(raw.contains("slotId"), raw);
        assertFalse(raw.contains("maxCapacity"), raw);
        assertFalse(raw.contains("currentOrders"), raw);
    }
}
