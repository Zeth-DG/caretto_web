package com.caretto.app.orders;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Body de POST /api/v1/orders (ver docs/openapi.yaml → CreateOrderRequest).
 *
 * Los nombres de los campos son snake_case, igual que en el resto del contrato.
 * No se envían precios: el total se calcula siempre en el servidor con el
 * precio publicado en daily_menu_items (price_override) o products.base_price.
 *
 * customer_email identifica al cliente mientras no exista login OTP (Vanya);
 * si la petición llega autenticada, el backend usa el usuario de la sesión.
 */
public record CreateOrderRequest(
    @JsonProperty("slot_id")
    @NotNull(message = "El slotId es obligatorio")
    Long slotId,

    @JsonProperty("note")
    @Size(max = 500, message = "La nota no puede superar 500 caracteres")
    String note,

    @JsonProperty("customer_name")
    @Size(max = 120, message = "El nombre no puede superar 120 caracteres")
    String customerName,

    @JsonProperty("customer_phone")
    @Size(max = 20, message = "El teléfono no puede superar 20 caracteres")
    String customerPhone,

    @JsonProperty("customer_email")
    @Email(message = "El correo no tiene un formato válido")
    @Size(max = 255, message = "El correo no puede superar 255 caracteres")
    String customerEmail,

    @NotEmpty(message = "El pedido debe tener al menos un producto")
    @Valid
    List<OrderItemRequest> items
) {
    public record OrderItemRequest(
        @JsonProperty("product_id")
        @NotNull(message = "El productId es obligatorio")
        Long productId,

        @JsonProperty("quantity")
        @NotNull
        @Min(value = 1, message = "La cantidad debe ser mayor a 0")
        Integer quantity
    ) {}
}
