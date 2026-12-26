package com.caretto.app.admin;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

/**
 * Item de PUT /api/v1/admin/menu/{date} (schema AdminMenuItemInput).
 * price_override es opcional; si viene, debe ser un precio MXN valido (> 0).
 */
public record AdminMenuItemInput(
        @JsonProperty("product_id")
        @NotNull(message = "El product_id es obligatorio")
        Long productId,

        @JsonProperty("stock_limit")
        @NotNull(message = "El stock_limit es obligatorio")
        @Min(value = 0, message = "El stock_limit debe ser mayor o igual a 0")
        Integer stockLimit,

        @JsonProperty("price_override")
        @DecimalMin(value = "0.01", message = "El price_override debe ser mayor a 0")
        @Digits(integer = 8, fraction = 2, message = "El price_override debe tener como maximo 2 decimales")
        BigDecimal priceOverride
) {
}
