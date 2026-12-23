package com.caretto.app.admin;

import com.caretto.app.auth.Role;
import com.caretto.app.auth.User;
import com.caretto.app.common.ApiException;
import com.caretto.app.common.MessageResponse;
import com.caretto.app.orders.Order;
import com.caretto.app.orders.OrderRepository;
import com.caretto.app.orders.OrderStatus;
import com.caretto.app.slots.PickupSlot;
import com.caretto.app.slots.PickupSlotRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Endpoints admin de pedidos (5.3 y 5.4): paginacion, mapeo al contrato,
 * tabla de transiciones y liberacion de cupo al cancelar.
 */
class AdminOrderServiceTest {

    private final OrderRepository orderRepo = mock(OrderRepository.class);
    private final PickupSlotRepository slotRepo = mock(PickupSlotRepository.class);
    private final AdminOrderService service = new AdminOrderService(orderRepo, slotRepo);

    private static User customer() {
        User u = new User();
        u.setId(5L);
        u.setPublicId(UUID.fromString("550e8400-e29b-41d4-a716-446655440000"));
        u.setEmail("cliente@ejemplo.com");
        u.setRol(Role.CUSTOMER);
        return u;
    }

    private static PickupSlot slot(int booked) {
        PickupSlot s = new PickupSlot();
        s.setId(3L);
        s.setSlotDate(LocalDate.of(2026, 12, 8));
        s.setSlotTime(LocalTime.of(14, 0));
        s.setCapacity(10);
        s.setBookedCount(booked);
        return s;
    }

    private static Order order(OrderStatus status, int booked) {
        Order o = new Order();
        o.setId(1L);
        o.setPublicId(UUID.fromString("123e4567-e89b-12d3-a456-426614174000"));
        o.setUser(customer());
        o.setSlot(slot(booked));
        o.setStatus(status);
        o.setTotal(new BigDecimal("450.00"));
        o.setCustomerEmail("cliente@ejemplo.com");
        o.setCreatedAt(Instant.parse("2026-12-08T14:30:00Z"));
        return o;
    }

    /* ---------- GET /admin/orders ---------- */

    @Test
    void listaPedidosConElShapeDelContratoYPaginacion() {
        Order o = order(OrderStatus.PENDING, 2);
        when(orderRepo.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(o), PageRequest.of(0, 20), 21));

        PaginatedAdminOrders res = service.listOrders(null, null, 1, 20);

        assertEquals(1, res.page());
        assertEquals(20, res.pageSize());
        assertEquals(21, res.totalItems());
        assertEquals(2, res.totalPages());
        assertEquals(1, res.items().size());

        AdminOrderSummary item = res.items().get(0);
        assertEquals(o.getPublicId(), item.orderPublicId());
        assertEquals(OrderStatus.PENDING, item.status());
        assertEquals(0, new BigDecimal("450.00").compareTo(item.total()));
        // 14:30 UTC = 08:30 en CDMX (-06:00).
        assertEquals(OffsetDateTime.of(2026, 12, 8, 8, 30, 0, 0, ZoneOffset.ofHours(-6)),
                item.createdAt());
        assertEquals(customer().getPublicId(), item.customer().publicId());
        assertEquals("cliente@ejemplo.com", item.customer().email());
        assertEquals(3L, item.slot().slotId());
        assertEquals(LocalDate.of(2026, 12, 8), item.slot().date());
        assertEquals(LocalTime.of(14, 0), item.slot().time());

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(orderRepo).findAll(any(Specification.class), pageable.capture());
        assertEquals(0, pageable.getValue().getPageNumber());
        assertEquals(20, pageable.getValue().getPageSize());
    }

    @Test
    void usaElCorreoSnapshotDelPedidoSiExiste() {
        Order o = order(OrderStatus.PENDING, 2);
        o.setCustomerEmail("snapshot@ejemplo.com");
        when(orderRepo.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(o)));

        PaginatedAdminOrders res = service.listOrders(null, null, 1, 20);

        assertEquals("snapshot@ejemplo.com", res.items().get(0).customer().email());
    }

    @Test
    void validaPageYPageSize() {
        ApiException pageCero = assertThrows(ApiException.class,
                () -> service.listOrders(null, null, 0, 20));
        assertEquals("VALIDATION_ERROR", pageCero.getCode());
        assertEquals(400, pageCero.getStatus());

        ApiException sizeCero = assertThrows(ApiException.class,
                () -> service.listOrders(null, null, 1, 0));
        assertEquals("VALIDATION_ERROR", sizeCero.getCode());
        assertEquals(400, sizeCero.getStatus());

        ApiException sizeMayor = assertThrows(ApiException.class,
                () -> service.listOrders(null, null, 1, 101));
        assertEquals("VALIDATION_ERROR", sizeMayor.getCode());
        assertEquals(400, sizeMayor.getStatus());

        verify(orderRepo, never()).findAll(any(Specification.class), any(Pageable.class));
    }

    @Test
    void aceptaPageSizeMaximoDe100() {
        when(orderRepo.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 100), 0));

        PaginatedAdminOrders res = service.listOrders(null, null, 1, 100);

        assertEquals(100, res.pageSize());
        assertEquals(0, res.totalItems());
        assertEquals(0, res.totalPages());
    }

    /* ---------- PATCH /admin/orders/{id}/status ---------- */

    @Test
    void transicionesPermitidasActualizanElEstado() {
        OrderStatus[][] allowed = {
                {OrderStatus.PENDING, OrderStatus.PREPARING},
                {OrderStatus.PENDING, OrderStatus.CANCELLED},
                {OrderStatus.PREPARING, OrderStatus.READY},
                {OrderStatus.PREPARING, OrderStatus.CANCELLED},
                {OrderStatus.READY, OrderStatus.PAID},
                {OrderStatus.READY, OrderStatus.CANCELLED},
                {OrderStatus.PAID, OrderStatus.DELIVERED},
        };

        for (OrderStatus[] pair : allowed) {
            Order o = order(pair[0], 2);
            UUID id = UUID.randomUUID();
            o.setPublicId(id);
            when(orderRepo.findByPublicId(id)).thenReturn(Optional.of(o));

            MessageResponse res = service.updateStatus(id, pair[1]);

            assertEquals("Estado actualizado", res.message());
            assertEquals(pair[1], o.getStatus(), pair[0] + " -> " + pair[1]);
            verify(orderRepo).save(o);
        }
    }

    @Test
    void transicionesNoPermitidasDevuelven400InvalidStatusTransition() {
        for (OrderStatus current : OrderStatus.values()) {
            for (OrderStatus next : OrderStatus.values()) {
                if (current.canTransitionTo(next)) continue;

                Order o = order(current, 2);
                UUID id = UUID.randomUUID();
                o.setPublicId(id);
                when(orderRepo.findByPublicId(id)).thenReturn(Optional.of(o));

                ApiException ex = assertThrows(ApiException.class,
                        () -> service.updateStatus(id, next),
                        current + " -> " + next);

                assertEquals("INVALID_STATUS_TRANSITION", ex.getCode(),
                        current + " -> " + next);
                assertEquals(400, ex.getStatus());
                assertEquals(current, o.getStatus());
            }
        }
    }

    @Test
    void pedidoInexistenteDevuelve404OrderNotFound() {
        UUID id = UUID.randomUUID();
        when(orderRepo.findByPublicId(id)).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class,
                () -> service.updateStatus(id, OrderStatus.PREPARING));

        assertEquals("ORDER_NOT_FOUND", ex.getCode());
        assertEquals(404, ex.getStatus());
    }

    @Test
    void cancelarLiberaUnCupoDelSlot() {
        Order o = order(OrderStatus.PENDING, 3);
        UUID id = o.getPublicId();
        PickupSlot locked = slot(3);
        when(orderRepo.findByPublicId(id)).thenReturn(Optional.of(o));
        when(slotRepo.findByIdWithLock(3L)).thenReturn(Optional.of(locked));

        service.updateStatus(id, OrderStatus.CANCELLED);

        assertEquals(2, locked.getBookedCount());
        verify(slotRepo).save(locked);
    }

    @Test
    void cancelarNoDejaElCupoEnNegativo() {
        Order o = order(OrderStatus.PENDING, 0);
        UUID id = o.getPublicId();
        when(orderRepo.findByPublicId(id)).thenReturn(Optional.of(o));
        when(slotRepo.findByIdWithLock(3L)).thenReturn(Optional.of(slot(0)));

        service.updateStatus(id, OrderStatus.CANCELLED);

        verify(slotRepo, never()).save(any(PickupSlot.class));
    }

    @Test
    void transicionQueNoCancelaNoTocaElSlot() {
        Order o = order(OrderStatus.PENDING, 3);
        UUID id = o.getPublicId();
        when(orderRepo.findByPublicId(id)).thenReturn(Optional.of(o));

        service.updateStatus(id, OrderStatus.PREPARING);

        verify(slotRepo, never()).findByIdWithLock(any());
        verify(slotRepo, never()).save(any(PickupSlot.class));
        assertEquals(3, o.getSlot().getBookedCount());
    }

    @Test
    void canTransitionToRechazaNull() {
        assertTrue(OrderStatus.PENDING.canTransitionTo(OrderStatus.PREPARING));
        assertTrue(!OrderStatus.PENDING.canTransitionTo(null));
    }
}
