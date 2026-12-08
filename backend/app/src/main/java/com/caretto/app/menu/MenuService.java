package com.caretto.app.menu;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class MenuService {

    private static final ZoneId ZONE = ZoneId.of("America/Mexico_City");

    private final MenuDayRepository menuDayRepo;
    private final DailyMenuItemRepository itemRepo;

    public MenuService(MenuDayRepository menuDayRepo, DailyMenuItemRepository itemRepo) {
        this.menuDayRepo = menuDayRepo;
        this.itemRepo = itemRepo;
    }

    public MenuTodayResponse getTodayMenu() {
        LocalDate today = LocalDate.now(ZONE);

        return menuDayRepo.findByMenuDateAndPublishedTrue(today)
                .map(menuDay -> {
                    List<MenuItemDto> items = itemRepo.findByMenuDayId(menuDay.getId())
                            .stream()
                            .map(this::toDto)
                            .toList();
                    return new MenuTodayResponse(today, true, items);
                })
                .orElseGet(() -> MenuTodayResponse.empty(today));
    }

    private MenuItemDto toDto(DailyMenuItem d) {
        Product p = d.getProduct();

        // 1. Resolver precio: si hay override en el día, lo usamos. Si no, el base del producto.
        BigDecimal finalPrice = d.getPriceOverride() != null
                ? d.getPriceOverride()
                : p.getBasePrice();

        // Convertir BigDecimal (ej. 25.50) a entero en centavos (2550)
        int priceCents = finalPrice != null
                ? finalPrice.movePointRight(2).intValueExact()
                : 0;

        // 2. Disponibilidad: > 0 significa disponible.
        // (Si en tu negocio 0 significa "ilimitado", cambia esta línea a: d.getStockLimit() == 0 || d.getStockLimit() > 0)
        boolean available = d.getStockLimit() != null && d.getStockLimit() > 0;

        return new MenuItemDto(
                d.getId(),
                p.getId(),
                p.getName(),
                p.getDescription(),
                priceCents,
                available,
                p.getImageUrl()
        );
    }
}