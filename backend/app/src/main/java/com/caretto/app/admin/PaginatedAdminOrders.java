package com.caretto.app.admin;

import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;

import java.util.List;

/**
 * Respuesta de GET /api/v1/admin/orders (schema PaginatedAdminOrders).
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record PaginatedAdminOrders(
        List<AdminOrderSummary> items,
        int page,
        @JsonProperty("page_size") int pageSize,
        @JsonProperty("total_items") long totalItems,
        @JsonProperty("total_pages") int totalPages
) {
}
