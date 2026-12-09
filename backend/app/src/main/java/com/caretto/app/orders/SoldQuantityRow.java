package com.caretto.app.orders;

/**
 * Fila de la query agrupada de unidades vendidas por producto
 * (ver OrderItemRepository.sumSoldQuantityGroupedByProduct).
 */
public record SoldQuantityRow(Long productId, Long soldQuantity) {}
