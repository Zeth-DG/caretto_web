package com.caretto.app.menu;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DailyMenuItemRepository extends JpaRepository<DailyMenuItem, Long> {

    @Query("""
                select d from DailyMenuItem d
                join fetch d.product p
                where d.menuDay.id = :menuDayId
                order by p.name asc
            """)
    List<DailyMenuItem> findByMenuDayId(@Param("menuDayId") Long menuDayId);
}