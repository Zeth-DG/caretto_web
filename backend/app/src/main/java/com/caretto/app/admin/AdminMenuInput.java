package com.caretto.app.admin;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

/**
 * Body de PUT /api/v1/admin/menu/{date} (schema AdminMenuInput).
 * Reemplaza por completo el menu de la fecha: los items enviados sustituyen
 * a los existentes (una lista vacia deja el menu sin productos).
 */
public record AdminMenuInput(
        @JsonProperty("is_published")
        @NotNull(message = "is_published es obligatorio")
        Boolean isPublished,

        @JsonProperty("items")
        @NotNull(message = "items es obligatorio")
        @Valid
        List<AdminMenuItemInput> items
) {
}
