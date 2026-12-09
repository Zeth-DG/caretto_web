package com.caretto.app.slots;

import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;

import java.time.LocalTime;

/**
 * Slot de GET /api/v1/pickup-slots (ver docs/openapi.yaml → PickupSlot).
 *
 * Los slots bloqueados no llegan hasta aquí (los omite el service) y los
 * llenos sí se envían, con `is_available: false` y `spots_left: 0`.
 * `capacity` y `bookedCount` no son parte del contrato público: de ahí sale
 * `spots_left`.
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record PickupSlotDto(
    @JsonProperty("slot_id")
    Long slotId,

    LocalTime time,

    @JsonProperty("is_available")
    boolean isAvailable,

    @JsonProperty("spots_left")
    Integer spotsLeft
) {}
