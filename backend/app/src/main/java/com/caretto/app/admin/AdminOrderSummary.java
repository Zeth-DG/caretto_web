package com.caretto.app.admin;

import com.caretto.app.orders.OrderStatus;
import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Item de GET /api/v1/admin/orders (schema AdminOrderSummary).
 * created_at va como ISO 8601 con offset de CDMX (-06:00).
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AdminOrderSummary(
        @JsonProperty("order_public_id") UUID orderPublicId,
        OrderStatus status,
        BigDecimal total,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        AdminCustomerRef customer,
        AdminOrderSlot slot
) {
}
