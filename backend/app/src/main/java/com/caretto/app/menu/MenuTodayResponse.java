package com.caretto.app.menu;

import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;

import java.time.LocalDate;
import java.util.List;

/**
 * Respuesta de GET /api/v1/menu/today (ver docs/openapi.yaml → Menu).
 * El contrato exige `menu_day_id`; sin él el panel admin no puede republicar.
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record MenuTodayResponse(
        @JsonProperty("menu_day_id")
        Long menuDayId,

        LocalDate date,

        List<MenuItemDto> items
) {}
