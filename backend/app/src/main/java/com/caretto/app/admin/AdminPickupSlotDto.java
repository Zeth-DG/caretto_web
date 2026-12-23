package com.caretto.app.admin;

import com.caretto.app.slots.PickupSlot;
import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;

import java.time.LocalTime;

/**
 * Slot de admin (schema AdminPickupSlot). A diferencia del endpoint publico,
 * incluye los bloqueados y expone max_capacity / current_orders / is_blocked.
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AdminPickupSlotDto(
        @JsonProperty("slot_id") Long slotId,
        LocalTime time,
        @JsonProperty("max_capacity") Integer maxCapacity,
        @JsonProperty("current_orders") Integer currentOrders,
        @JsonProperty("is_blocked") boolean isBlocked
) {
    static AdminPickupSlotDto from(PickupSlot slot) {
        return new AdminPickupSlotDto(
                slot.getId(),
                slot.getSlotTime(),
                slot.getCapacity() == null ? 0 : slot.getCapacity(),
                slot.getBookedCount() == null ? 0 : slot.getBookedCount(),
                slot.isBlocked());
    }
}
