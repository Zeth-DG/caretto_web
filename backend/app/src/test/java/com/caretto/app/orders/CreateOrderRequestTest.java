package com.caretto.app.orders;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * El contrato (docs/openapi.yaml) usa snake_case en todo: estos tests evitan
 * que el front reciba o envíe campos con otro nombre.
 *
 * La segunda mitad (E7-04) valida las anotaciones del record con Bean
 * Validation real: si alguien quita @Min o @NotEmpty, el pedido vacío o con
 * cantidad 0 volvería a pasar.
 */
class CreateOrderRequestTest {

    private final ObjectMapper mapper = new ObjectMapper();

    private static final Validator VALIDATOR = Validation.buildDefaultValidatorFactory().getValidator();

    private static CreateOrderRequest validRequest() {
        return new CreateOrderRequest(1L, null, "Mariana López", null,
                "cliente@ejemplo.com",
                List.of(new CreateOrderRequest.OrderItemRequest(10L, 1)));
    }

    private static Set<String> messagesOf(Object bean) {
        return VALIDATOR.validate(bean).stream()
                .map(ConstraintViolation::getMessage)
                .collect(Collectors.toSet());
    }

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

    /* ---------- E7-04: validaciones del body ---------- */

    @Test
    void pedidoValidoNoTieneViolaciones() {
        assertTrue(VALIDATOR.validate(validRequest()).isEmpty());
    }

    @Test
    void cantidadCeroONegativaNoPasaValidacion() {
        for (int quantity : new int[] { 0, -1 }) {
            CreateOrderRequest request = new CreateOrderRequest(1L, null, "Mariana López", null,
                    "cliente@ejemplo.com",
                    List.of(new CreateOrderRequest.OrderItemRequest(10L, quantity)));

            Set<String> mensajes = messagesOf(request);

            assertTrue(mensajes.stream().anyMatch(m -> m.contains("cantidad")),
                    "quantity=" + quantity + " debe rechazarse: " + mensajes);
        }
    }

    @Test
    void pedidoSinItemsNoPasaValidacion() {
        CreateOrderRequest vacio = new CreateOrderRequest(1L, null, "Mariana López", null,
                "cliente@ejemplo.com", List.of());

        Set<String> mensajes = messagesOf(vacio);

        assertTrue(mensajes.stream().anyMatch(m -> m.contains("al menos un producto")),
                "items vacío debe rechazarse: " + mensajes);
    }

    @Test
    void itemSinProductoNiCantidadNoPasaValidacion() {
        CreateOrderRequest incompleto = new CreateOrderRequest(1L, null, null, null, null,
                List.of(new CreateOrderRequest.OrderItemRequest(null, null)));

        Set<String> mensajes = messagesOf(incompleto);

        assertTrue(mensajes.stream().anyMatch(m -> m.contains("productId")),
                "sin product_id debe rechazarse: " + mensajes);
        assertTrue(mensajes.stream().anyMatch(m -> m.contains("cantidad") || m.contains("obligatorio")),
                "sin quantity debe rechazarse: " + mensajes);
    }

    @Test
    void slotIdAusenteNoPasaValidacion() {
        CreateOrderRequest sinSlot = new CreateOrderRequest(null, null, null, null, null,
                List.of(new CreateOrderRequest.OrderItemRequest(10L, 1)));

        Set<String> mensajes = messagesOf(sinSlot);

        assertTrue(mensajes.stream().anyMatch(m -> m.contains("slotId")),
                "sin slot_id debe rechazarse: " + mensajes);
    }

    @Test
    void notaLargaNoPasaValidacion() {
        CreateOrderRequest notaLarga = new CreateOrderRequest(1L, "x".repeat(501), null, null,
                "cliente@ejemplo.com",
                List.of(new CreateOrderRequest.OrderItemRequest(10L, 1)));

        Set<String> mensajes = messagesOf(notaLarga);

        assertTrue(mensajes.stream().anyMatch(m -> m.contains("500")),
                "nota de 501 caracteres debe rechazarse: " + mensajes);
    }
}
