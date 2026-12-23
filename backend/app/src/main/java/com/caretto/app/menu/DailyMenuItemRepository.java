package com.caretto.app.menu;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DailyMenuItemRepository extends JpaRepository<DailyMenuItem, Long> {

    @Query("""
                select d from DailyMenuItem d
                join fetch d.product p
                where d.menuDay.id = :menuDayId
                order by p.name asc
            """)
    List<DailyMenuItem> findByMenuDayId(@Param("menuDayId") Long menuDayId);

    Optional<DailyMenuItem> findByMenuDayIdAndProductId(Long menuDayId, Long productId);

    /**
     * Borra todos los items de un menu_day (PUT /admin/menu/{date} reemplaza
     * el menu completo). flushAutomatically garantiza que el DELETE llegue a
     * BD antes de insertar de nuevo con el UNIQUE (menu_day_id, product_id).
     */
    @Modifying(flushAutomatically = true)
    @Query("delete from DailyMenuItem d where d.menuDay.id = :menuDayId")
    void deleteByMenuDayId(@Param("menuDayId") Long menuDayId);
}
