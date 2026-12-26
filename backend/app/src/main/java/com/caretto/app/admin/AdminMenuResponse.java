package com.caretto.app.admin;

import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;

import java.time.LocalDate;
import java.util.List;

/**
 * Respuesta de GET y PUT /api/v1/admin/menu/{date} (schema AdminMenu).
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AdminMenuResponse(
        @JsonProperty("menu_day_id") Long menuDayId,
        LocalDate date,
        @JsonProperty("is_published") boolean isPublished,
        List<AdminMenuItemResponse> items
) {
}
