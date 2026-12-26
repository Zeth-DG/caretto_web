package com.caretto.app.admin;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Min;

/**
 * Body de PATCH /api/v1/admin/pickup-slots/{slotId} (schema AdminPickupSlotPatch).
 * Al menos uno de los dos campos debe venir (se valida en el service para
 * responder con el codigo VALIDATION_ERROR del contrato).
 */
public record AdminPickupSlotPatch(
        @JsonProperty("max_capacity")
        @Min(value = 0, message = "max_capacity debe ser mayor o igual a 0")
        Integer maxCapacity,

        @JsonProperty("is_blocked")
        Boolean isBlocked
) {
}
