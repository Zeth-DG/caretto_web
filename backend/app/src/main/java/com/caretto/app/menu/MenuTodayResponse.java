package com.caretto.app.menu;

import java.time.LocalDate;
import java.util.List;

public record MenuTodayResponse(
        LocalDate date,
        boolean published,
        List<MenuItemDto> items
) {
    public static MenuTodayResponse empty(LocalDate date) {
        return new MenuTodayResponse(date, false, List.of());
    }
}