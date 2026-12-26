package com.caretto.app.orders;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.UUID;

/**
 * Respuesta de POST /api/v1/orders (ver docs/openapi.yaml → OrderCreated).
 *
 * `order_public_id`, `status` y `total` son los campos del contrato;
 * `pickup_time` y `message` son extras para la pantalla de confirmación.
 */
public record OrderResponse(
    @JsonProperty("order_public_id")
    UUID orderPublicId,

    String status,

    BigDecimal total,

    @JsonProperty("pickup_time")
    LocalTime pickupTime,

    String message
) {}
