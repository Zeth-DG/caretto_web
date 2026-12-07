package com.caretto.app.menu;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DailyMenuItemRepository extends JpaRepository<DailyMenuItem, Long> {
    List<DailyMenuItem> findByMenuDayId(Long menuDayId);
}
