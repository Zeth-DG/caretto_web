package com.caretto.app.menu;

import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;

import java.math.BigDecimal;

/**
 * Ítem de GET /api/v1/menu/today (ver docs/openapi.yaml → MenuItem).
 *
 * `price` va en MXN (el mismo BigDecimal de la BD, sin pasar por centavos) y
 * `stock_available` son unidades reales: stock_limit del día menos lo ya
 * vendido para esa fecha. El nombre snake_case es el del contrato.
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record MenuItemDto(
        @JsonProperty("product_id")
        Long productId,

        String name,

        String description,

        BigDecimal price,

        @JsonProperty("image_url")
        String imageUrl,

        @JsonProperty("stock_available")
        Integer stockAvailable
) {}
