package com.caretto.app.admin;

import com.caretto.app.menu.DailyMenuItem;
import com.caretto.app.menu.Product;
import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;

import java.math.BigDecimal;

/**
 * Item de GET/PUT /api/v1/admin/menu/{date} (schema AdminMenuItem).
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AdminMenuItemResponse(
        @JsonProperty("product_id") Long productId,
        String name,
        @JsonProperty("base_price") BigDecimal basePrice,
        @JsonProperty("stock_limit") Integer stockLimit,
        @JsonProperty("price_override") BigDecimal priceOverride
) {
    static AdminMenuItemResponse from(DailyMenuItem item) {
        Product product = item.getProduct();
        return new AdminMenuItemResponse(
                product.getId(),
                product.getName(),
                product.getBasePrice(),
                item.getStockLimit() == null ? 0 : item.getStockLimit(),
                item.getPriceOverride());
    }
}
