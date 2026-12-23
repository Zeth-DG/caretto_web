package com.caretto.app.orders;

public enum OrderStatus {
    PENDING,
    PREPARING,
    READY,
    PAID,
    DELIVERED,
    CANCELLED;

    /**
     * Transiciones permitidas (docs/api-design.md -> Flujo de estados del pedido):
     *   PENDING   -> PREPARING | CANCELLED
     *   PREPARING -> READY | CANCELLED
     *   READY     -> PAID | CANCELLED
     *   PAID      -> DELIVERED
     *   DELIVERED y CANCELLED son estados finales.
     */
    public boolean canTransitionTo(OrderStatus next) {
        if (next == null) return false;
        return switch (this) {
            case PENDING -> next == PREPARING || next == CANCELLED;
            case PREPARING -> next == READY || next == CANCELLED;
            case READY -> next == PAID || next == CANCELLED;
            case PAID -> next == DELIVERED;
            case DELIVERED, CANCELLED -> false;
        };
    }
}
