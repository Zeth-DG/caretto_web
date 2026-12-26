package com.caretto.app.admin;

import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;

import java.time.LocalDate;
import java.time.LocalTime;

/**
 * Slot embebido en AdminOrderSummary (schema OrderSlot).
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AdminOrderSlot(
        @JsonProperty("slot_id") Long slotId,
        LocalDate date,
        LocalTime time
) {
}
