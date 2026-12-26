package com.caretto.app.orders;

import com.caretto.app.auth.User;
import com.caretto.app.auth.UserRepository;
import com.caretto.app.common.ApiException;
import com.caretto.app.menu.DailyMenuItem;
import com.caretto.app.menu.DailyMenuItemRepository;
import com.caretto.app.menu.MenuDay;
import com.caretto.app.menu.MenuDayRepository;
import com.caretto.app.menu.Product;
import com.caretto.app.slots.PickupSlot;
import com.caretto.app.slots.PickupSlotRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * POST /api/v1/orders: fija la asignación de status del criterio D4-Z2
 * (tabla en docs/api-design.md → Reglas generales):
 *
 *   400 = petición mal formada o que se contradice a sí misma
 *   409 = conflicto con el estado actual del servidor (cupos / stock)
 *   422 = petición válida que incumple una regla de negocio (fecha pasada)
 *   404 = recurso inexistente
 *
 * Si alguien cambia un status sin actualizar la tabla, este test falla.
 * El reloj va fijo para que "hoy" sea siempre 2026-12-08 en CDMX.
 */
class OrderServiceTest {

    private static final ZoneId CDMX = ZoneId.of("America/Mexico_City");
    private static final Clock FIXED_CLOCK = Clock.fixed(
            LocalDate.of(2026, 12, 8).atTime(12, 0).atZone(CDMX).toInstant(), CDMX);
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 8);

    private final OrderRepository orderRepo = mock(OrderRepository.class);
    private final OrderItemRepository orderItemRepo = mock(OrderItemRepository.class);
    private final PickupSlotRepository slotRepo = mock(PickupSlotRepository.class);
    private final MenuDayRepository menuDayRepo = mock(MenuDayRepository.class);
    private final DailyMenuItemRepository menuItemRepo = mock(DailyMenuItemRepository.class);
    private final UserRepository userRepo = mock(UserRepository.class);

    private final OrderService service = new OrderService(orderRepo, orderItemRepo, slotRepo,
            menuDayRepo, menuItemRepo, userRepo, FIXED_CLOCK);

    /* ---------- helpers ---------- */

    private static PickupSlot slot(LocalDate date, int capacity, int booked, boolean blocked) {
        PickupSlot slot = new PickupSlot();
        slot.setId(1L);
        slot.setSlotDate(date);
        slot.setSlotTime(LocalTime.of(14, 0));
        slot.setCapacity(capacity);
        slot.setBookedCount(booked);
        slot.setBlocked(blocked);
        return slot;
    }

    private static CreateOrderRequest request(long slotId, int quantity) {
        return new CreateOrderRequest(slotId, null, "Mariana López", null,
                "cliente@ejemplo.com",
                List.of(new CreateOrderRequest.OrderItemRequest(10L, quantity)));
    }

    /** Cliente + slot encontrados (lo mínimo para llegar a las validaciones). */
    private void givenSlot(PickupSlot slot) {
        when(userRepo.findByEmailIgnoreCase("cliente@ejemplo.com")).thenReturn(Optional.of(new User()));
        when(slotRepo.findByIdWithLock(slot.getId())).thenReturn(Optional.of(slot));
    }

    /** Menú publicado de hoy con el producto 10 y su límite de stock. */
    private void givenMenuWithStock(int stockLimit) {
        MenuDay menuDay = new MenuDay();
        menuDay.setId(7L);
        when(menuDayRepo.findByMenuDateAndPublishedTrue(TODAY)).thenReturn(Optional.of(menuDay));

        Product product = new Product();
        product.setId(10L);
        product.setName("Croissant de chocolate");
        product.setBasePrice(new BigDecimal("35.00"));
        product.setActive(true);

        DailyMenuItem item = new DailyMenuItem();
        item.setProduct(product);
        item.setStockLimit(stockLimit);
        when(menuItemRepo.findByMenuDayIdAndProductId(7L, 10L)).thenReturn(Optional.of(item));
    }

    /* ---------- 409: conflicto con el estado del servidor ---------- */

    @Test
    void slotBloqueadoResponde409SlotFull() {
        givenSlot(slot(TODAY, 10, 0, true));

        ApiException ex = assertThrows(ApiException.class,
                () -> service.createOrder(request(1L, 1), null));

        assertEquals("SLOT_FULL", ex.getCode());
        assertEquals(409, ex.getStatus());
    }

    @Test
    void slotSinCupoResponde409SlotFull() {
        givenSlot(slot(TODAY, 10, 10, false));

        ApiException ex = assertThrows(ApiException.class,
                () -> service.createOrder(request(1L, 1), null));

        assertEquals("SLOT_FULL", ex.getCode());
        assertEquals(409, ex.getStatus());
    }

    @Test
    void stockInsuficienteResponde409InsufficientStock() {
        givenSlot(slot(TODAY, 10, 0, false));
        givenMenuWithStock(2);
        // Ya se vendieron 1 de 2 y este pedido pide 3.
        when(orderItemRepo.sumSoldQuantity(10L, TODAY, OrderStatus.CANCELLED)).thenReturn(1L);

        ApiException ex = assertThrows(ApiException.class,
                () -> service.createOrder(request(1L, 3), null));

        assertEquals("INSUFFICIENT_STOCK", ex.getCode());
        assertEquals(409, ex.getStatus());
    }

    /* ---------- 422: regla de negocio incumplida ---------- */

    @Test
    void fechaPasadaResponde422InvalidDate() {
        givenSlot(slot(LocalDate.of(2026, 12, 7), 10, 0, false));

        ApiException ex = assertThrows(ApiException.class,
                () -> service.createOrder(request(1L, 1), null));

        assertEquals("INVALID_DATE", ex.getCode());
        assertEquals(422, ex.getStatus());
        // Se rechaza antes de consultar el menú.
        verify(menuDayRepo, never()).findByMenuDateAndPublishedTrue(any());
    }

    /* ---------- 404: recurso inexistente ---------- */

    @Test
    void sinMenuPublicadoResponde404MenuNotFound() {
        givenSlot(slot(TODAY, 10, 0, false));
        when(menuDayRepo.findByMenuDateAndPublishedTrue(TODAY)).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class,
                () -> service.createOrder(request(1L, 1), null));

        assertEquals("MENU_NOT_FOUND", ex.getCode());
        assertEquals(404, ex.getStatus());
    }

    /* ---------- 400: la petición se contradice a sí misma ---------- */

    @Test
    void productoFueraDelMenuResponde400ProductNotFound() {
        givenSlot(slot(TODAY, 10, 0, false));
        MenuDay menuDay = new MenuDay();
        menuDay.setId(7L);
        when(menuDayRepo.findByMenuDateAndPublishedTrue(TODAY)).thenReturn(Optional.of(menuDay));
        when(menuItemRepo.findByMenuDayIdAndProductId(7L, 10L)).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class,
                () -> service.createOrder(request(1L, 1), null));

        assertEquals("PRODUCT_NOT_FOUND", ex.getCode());
        assertEquals(400, ex.getStatus());
    }

    @Test
    void productoRepetidoResponde400DuplicateProduct() {
        givenSlot(slot(TODAY, 10, 0, false));
        givenMenuWithStock(10);

        CreateOrderRequest duplicated = new CreateOrderRequest(1L, null, "Mariana López", null,
                "cliente@ejemplo.com",
                List.of(new CreateOrderRequest.OrderItemRequest(10L, 1),
                        new CreateOrderRequest.OrderItemRequest(10L, 2)));

        ApiException ex = assertThrows(ApiException.class,
                () -> service.createOrder(duplicated, null));

        assertEquals("DUPLICATE_PRODUCT", ex.getCode());
        assertEquals(400, ex.getStatus());
    }
}
