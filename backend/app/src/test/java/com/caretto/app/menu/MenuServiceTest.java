package com.caretto.app.menu;

import com.caretto.app.common.ApiException;
import com.caretto.app.orders.OrderItemRepository;
import com.caretto.app.orders.OrderStatus;
import com.caretto.app.orders.SoldQuantityRow;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * GET /api/v1/menu/today:
 *  - sin menú publicado → 404 MENU_NOT_FOUND (lo que documenta el contrato);
 *  - con menú → menu_day_id y stock_available = límite − vendido.
 *
 * El reloj va fijo para poder verificar que "hoy" se calcula en CDMX.
 */
class MenuServiceTest {

    private static final ZoneId CDMX = ZoneId.of("America/Mexico_City");

    /** 2026-12-08 23:30 en CDMX: el día sigue siendo el 8 aunque la JVM esté en UTC. */
    private static final Clock FIXED_CLOCK = Clock.fixed(
            LocalDate.of(2026, 12, 8).atTime(23, 30).atZone(CDMX).toInstant(), CDMX);

    private final MenuDayRepository menuDayRepo = mock(MenuDayRepository.class);
    private final DailyMenuItemRepository itemRepo = mock(DailyMenuItemRepository.class);
    private final OrderItemRepository orderItemRepo = mock(OrderItemRepository.class);

    private final MenuService service = new MenuService(menuDayRepo, itemRepo, orderItemRepo,
            FIXED_CLOCK);

    @Test
    void sinMenuPublicadoResponde404MenuNotFound() {
        when(menuDayRepo.findByMenuDateAndPublishedTrue(any(LocalDate.class)))
                .thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class, service::getTodayMenu);

        assertEquals("MENU_NOT_FOUND", ex.getCode());
        assertEquals(404, ex.getStatus());
    }

    @Test
    void calculaHoyEnCdmxYNoEnLaZonaDeLaJvm() {
        // El reloj está a las 23:30 del 8 de diciembre en CDMX: "hoy" tiene
        // que ser el 8 aunque la JVM corra en UTC.
        MenuDay menuDay = new MenuDay();
        menuDay.setId(7L);
        when(menuDayRepo.findByMenuDateAndPublishedTrue(any(LocalDate.class)))
                .thenReturn(Optional.of(menuDay));
        when(itemRepo.findByMenuDayId(7L)).thenReturn(List.of());

        MenuTodayResponse response = service.getTodayMenu();

        assertEquals(LocalDate.of(2026, 12, 8), response.date());
        verify(menuDayRepo).findByMenuDateAndPublishedTrue(LocalDate.of(2026, 12, 8));
    }

    @Test
    void devuelveMenuDayIdPrecioEnMxnYStockDisponible() {
        MenuDay menuDay = new MenuDay();
        menuDay.setId(7L);
        when(menuDayRepo.findByMenuDateAndPublishedTrue(any(LocalDate.class)))
                .thenReturn(Optional.of(menuDay));

        Product product = new Product();
        product.setId(10L);
        product.setName("Pastel de Chocolate");
        product.setBasePrice(new BigDecimal("250.00"));

        DailyMenuItem dailyItem = new DailyMenuItem();
        dailyItem.setProduct(product);
        dailyItem.setStockLimit(20); // sin price_override: manda base_price
        when(itemRepo.findByMenuDayId(7L)).thenReturn(List.of(dailyItem));

        // 5 unidades ya vendidas de ese producto para hoy.
        when(orderItemRepo.sumSoldQuantityGroupedByProduct(any(LocalDate.class),
                eq(OrderStatus.CANCELLED)))
                .thenReturn(List.of(new SoldQuantityRow(10L, 5L)));

        MenuTodayResponse response = service.getTodayMenu();

        assertEquals(7L, response.menuDayId());
        assertEquals(1, response.items().size());

        MenuItemDto item = response.items().get(0);
        assertEquals(10L, item.productId());
        assertEquals(0, item.price().compareTo(new BigDecimal("250.00")), "el precio va en MXN");
        assertEquals(15, item.stockAvailable(), "20 de límite − 5 vendidos");
    }

    @Test
    void stockNuncaBajaDeCero() {
        MenuDay menuDay = new MenuDay();
        menuDay.setId(7L);
        when(menuDayRepo.findByMenuDateAndPublishedTrue(any(LocalDate.class)))
                .thenReturn(Optional.of(menuDay));

        Product product = new Product();
        product.setId(10L);
        product.setBasePrice(new BigDecimal("100.00"));

        DailyMenuItem dailyItem = new DailyMenuItem();
        dailyItem.setProduct(product);
        dailyItem.setStockLimit(3);
        when(itemRepo.findByMenuDayId(7L)).thenReturn(List.of(dailyItem));

        when(orderItemRepo.sumSoldQuantityGroupedByProduct(any(LocalDate.class),
                eq(OrderStatus.CANCELLED)))
                .thenReturn(List.of(new SoldQuantityRow(10L, 50L)));

        assertEquals(0, service.getTodayMenu().items().get(0).stockAvailable());
    }
}
