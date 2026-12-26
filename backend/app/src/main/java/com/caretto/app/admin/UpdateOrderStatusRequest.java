package com.caretto.app.admin;

import com.caretto.app.orders.OrderStatus;
import jakarta.validation.constraints.NotNull;

/**
 * Body de PATCH /api/v1/admin/orders/{publicId}/status.
 */
public record UpdateOrderStatusRequest(
        @NotNull(message = "El estado es obligatorio")
        OrderStatus status
) {
}
