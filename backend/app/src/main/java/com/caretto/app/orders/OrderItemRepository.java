package com.caretto.app.orders;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {
    List<OrderItem> findByOrderId(Long orderId);

    /**
     * Unidades ya vendidas de un producto para la fecha de recolección dada
     * (los pedidos cancelados no consumen stock).
     *
     * daily_menu_items no guarda lo vendido, así que el stock disponible se
     * calcula como: stock_limit - SUM(order_items.quantity).
     */
    @Query("""
            select coalesce(sum(i.quantity), 0)
            from OrderItem i
            join i.order o
            join o.slot s
            where i.product.id = :productId
              and s.slotDate = :slotDate
              and o.status <> :cancelled
            """)
    Long sumSoldQuantity(@Param("productId") Long productId,
                         @Param("slotDate") LocalDate slotDate,
                         @Param("cancelled") OrderStatus cancelled);

    /**
     * Mismo cálculo, pero de una sola vez para todos los productos de la
     * fecha: lo usa GET /menu/today para armar `stock_available` sin hacer
     * una query por producto. Los productos sin ventas no aparecen en la
     * lista (se asume 0 vendidos).
     */
    @Query("""
            select new com.caretto.app.orders.SoldQuantityRow(i.product.id, sum(i.quantity))
            from OrderItem i
            join i.order o
            join o.slot s
            where s.slotDate = :slotDate
              and o.status <> :cancelled
            group by i.product.id
            """)
    List<SoldQuantityRow> sumSoldQuantityGroupedByProduct(@Param("slotDate") LocalDate slotDate,
                                                          @Param("cancelled") OrderStatus cancelled);
}
