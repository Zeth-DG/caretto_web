package com.caretto.app.orders;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * El contrato (docs/openapi.yaml) usa snake_case en todo: estos tests evitan
 * que el front reciba o envíe campos con otro nombre.
 */
class CreateOrderRequestTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void leeElBodySnakeCaseDelContrato() throws Exception {
        String json = """
                {
                  "slot_id": 1,
                  "customer_name": "Mariana López",
                  "customer_phone": "5512345678",
                  "customer_email": "mariana@ejemplo.com",
                  "note": "Sin azúcar extra",
                  "items": [ { "product_id": 10, "quantity": 2 } ]
                }
                """;

        CreateOrderRequest request = mapper.readValue(json, CreateOrderRequest.class);

        assertEquals(1L, request.slotId());
        assertEquals("Mariana López", request.customerName());
        assertEquals("5512345678", request.customerPhone());
        assertEquals("mariana@ejemplo.com", request.customerEmail());
        assertEquals("Sin azúcar extra", request.note());
        assertEquals(1, request.items().size());
        assertEquals(10L, request.items().get(0).productId());
        assertEquals(2, request.items().get(0).quantity());
    }

    @Test
    void laRespuestaUsaLosNombresDelContrato() throws Exception {
        OrderResponse response = new OrderResponse(
                UUID.randomUUID(), "PENDING", new BigDecimal("125.00"),
                LocalTime.of(14, 0), "¡Pedido confirmado!");

        String json = mapper.writeValueAsString(response);

        assertTrue(json.contains("\"order_public_id\""), json);
        assertTrue(json.contains("\"pickup_time\""), json);
        assertFalse(json.contains("\"orderPublicId\""), json);
        assertFalse(json.contains("\"pickupTime\""), json);
    }
}
