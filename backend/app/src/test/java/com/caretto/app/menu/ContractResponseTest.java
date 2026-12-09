package com.caretto.app.menu;

import com.caretto.app.slots.PickupSlotDto;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * El contrato (docs/openapi.yaml) y el mock (tools/dev-server.mjs) usan
 * snake_case con precios en MXN. Estos tests serializan los DTOs con un
 * ObjectMapper "pelado" (sin la propiedad global de Spring) para que solo
 * valgan los nombres declarados en cada DTO: si alguien reintroduce
 * priceCents, available o capacity, el test falla.
 */
class ContractResponseTest {

    private final ObjectMapper mapper = new ObjectMapper();

    /* ---------- GET /api/v1/menu/today ---------- */

    private static MenuTodayResponse menuExample() {
        MenuItemDto item = new MenuItemDto(
                10L,
                "Pastel de Chocolate",
                "Delicioso pastel...",
                new BigDecimal("250.00"),
                "https://cdn.caretto.com/pastel.jpg",
                5);

        return new MenuTodayResponse(1L, LocalDate.of(2026, 12, 8), List.of(item));
    }

    @Test
    void menuUsaLosNombresDelContrato() throws Exception {
        JsonNode json = mapper.readTree(mapper.writeValueAsString(menuExample()));

        assertTrue(json.has("menu_day_id"), json.toString());
        assertTrue(json.has("date"), json.toString());
        assertTrue(json.has("items"), json.toString());

        JsonNode item = json.get("items").get(0);
        assertTrue(item.has("product_id"), item.toString());
        assertTrue(item.has("name"), item.toString());
        assertTrue(item.has("description"), item.toString());
        assertTrue(item.has("price"), item.toString());
        assertTrue(item.has("image_url"), item.toString());
        assertTrue(item.has("stock_available"), item.toString());
    }

    @Test
    void menuNoExponeCamposFueraDelContrato() throws Exception {
        String json = mapper.writeValueAsString(menuExample());

        // Nombres camelCase del backend viejo.
        assertFalse(json.contains("productId"), json);
        assertFalse(json.contains("priceCents"), json);
        assertFalse(json.contains("imageUrl"), json);
        assertFalse(json.contains("menuDayId"), json);
        assertFalse(json.contains("stockAvailable"), json);
        // booleano "available" y el id interno del ítem no están en el contrato.
        assertFalse(json.contains("\"available\""), json);
        assertFalse(json.contains("\"id\""), json);
    }

    @Test
    void menuDevuelveElPrecioEnMxnYNoEnCentavos() throws Exception {
        JsonNode item = mapper.readTree(mapper.writeValueAsString(menuExample()))
                .get("items").get(0);

        // 250.00 MXN, no 25000 centavos (la escala puede variar al serializar).
        BigDecimal price = item.get("price").decimalValue();
        assertEquals(0, price.compareTo(new BigDecimal("250.00")), price.toString());
        assertEquals(5, item.get("stock_available").intValue());
    }

    /* ---------- GET /api/v1/pickup-slots ---------- */

    private static List<PickupSlotDto> slotsExample() {
        return List.of(
                new PickupSlotDto(1L, LocalTime.of(14, 0), true, 3),
                new PickupSlotDto(2L, LocalTime.of(15, 0), false, 0));
    }

    @Test
    void slotsUsanLosNombresDelContrato() throws Exception {
        JsonNode json = mapper.readTree(mapper.writeValueAsString(slotsExample()));

        JsonNode open = json.get(0);
        assertTrue(open.has("slot_id"), open.toString());
        assertTrue(open.has("time"), open.toString());
        assertTrue(open.has("is_available"), open.toString());
        assertTrue(open.has("spots_left"), open.toString());

        JsonNode full = json.get(1);
        assertFalse(full.get("is_available").asBoolean());
        assertEquals(0, full.get("spots_left").intValue());
    }

    @Test
    void slotsNoExponeCamposFueraDelContrato() throws Exception {
        String json = mapper.writeValueAsString(slotsExample());

        assertFalse(json.contains("slotTime"), json);
        assertFalse(json.contains("bookedCount"), json);
        assertFalse(json.contains("capacity"), json);
        assertFalse(json.contains("\"id\""), json);
        assertFalse(json.contains("\"available\""), json);
    }
}
