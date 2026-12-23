package com.caretto.app.menu;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Optional;

public interface MenuDayRepository extends JpaRepository<MenuDay, Long> {
    Optional<MenuDay> findByMenuDateAndPublishedTrue(LocalDate menuDate);
    Optional<MenuDay> findByMenuDate(LocalDate menuDate);
}
