package com.caretto.app.admin;

import com.caretto.app.common.ApiException;
import com.caretto.app.slots.PickupSlot;
import com.caretto.app.slots.PickupSlotRepository;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Endpoints admin de slots (5.5 y 5.6): listado con bloqueados y ajuste de
 * capacidad / bloqueo con validaciones.
 */
class AdminPickupSlotServiceTest {

    private static final LocalDate DATE = LocalDate.of(2026, 12, 20);

    private final PickupSlotRepository slotRepo = mock(PickupSlotRepository.class);
    private final AdminPickupSlotService service = new AdminPickupSlotService(slotRepo);

    private static PickupSlot slot(long id, LocalTime time, int capacity, int booked, boolean blocked) {
        PickupSlot s = new PickupSlot();
        s.setId(id);
        s.setSlotDate(DATE);
        s.setSlotTime(time);
        s.setCapacity(capacity);
        s.setBookedCount(booked);
        s.setBlocked(blocked);
        return s;
    }

    @Test
    void listaTodosLosSlotsIncluidosLosBloqueados() {
        when(slotRepo.findBySlotDateOrderBySlotTimeAsc(DATE)).thenReturn(List.of(
                slot(1L, LocalTime.of(12, 0), 10, 0, true),
                slot(2L, LocalTime.of(14, 0), 8, 3, false)));

        List<AdminPickupSlotDto> res = service.listSlots(DATE);

        assertEquals(2, res.size());
        assertEquals(1L, res.get(0).slotId());
        assertEquals(LocalTime.of(12, 0), res.get(0).time());
        assertEquals(10, res.get(0).maxCapacity());
        assertEquals(0, res.get(0).currentOrders());
        assertTrue(res.get(0).isBlocked());

        assertEquals(2L, res.get(1).slotId());
        assertEquals(8, res.get(1).maxCapacity());
        assertEquals(3, res.get(1).currentOrders());
        assertFalse(res.get(1).isBlocked());
    }

    @Test
    void patchActualizaCapacidadYBloqueo() {
        PickupSlot slot = slot(2L, LocalTime.of(14, 0), 10, 3, false);
        when(slotRepo.findById(2L)).thenReturn(Optional.of(slot));

        AdminPickupSlotDto res = service.updateSlot(2L, new AdminPickupSlotPatch(8, true));

        assertEquals(8, slot.getCapacity());
        assertTrue(slot.isBlocked());
        assertEquals(8, res.maxCapacity());
        assertEquals(3, res.currentOrders());
        assertTrue(res.isBlocked());
        verify(slotRepo).save(slot);
    }

    @Test
    void patchSoloBloqueoMantieneLaCapacidad() {
        PickupSlot slot = slot(2L, LocalTime.of(14, 0), 10, 3, false);
        when(slotRepo.findById(2L)).thenReturn(Optional.of(slot));

        AdminPickupSlotDto res = service.updateSlot(2L, new AdminPickupSlotPatch(null, true));

        assertEquals(10, res.maxCapacity());
        assertTrue(res.isBlocked());
    }

    @Test
    void patchSoloCapacidadMantieneElBloqueo() {
        PickupSlot slot = slot(2L, LocalTime.of(14, 0), 10, 3, true);
        when(slotRepo.findById(2L)).thenReturn(Optional.of(slot));

        AdminPickupSlotDto res = service.updateSlot(2L, new AdminPickupSlotPatch(6, null));

        assertEquals(6, res.maxCapacity());
        assertTrue(res.isBlocked());
    }

    @Test
    void patchCapacidadIgualAlCurrentEsValida() {
        PickupSlot slot = slot(2L, LocalTime.of(14, 0), 10, 3, false);
        when(slotRepo.findById(2L)).thenReturn(Optional.of(slot));

        AdminPickupSlotDto res = service.updateSlot(2L, new AdminPickupSlotPatch(3, null));

        assertEquals(3, res.maxCapacity());
    }

    @Test
    void patchCapacidadMenorAlCurrentDevuelve400CapacityBelowCurrent() {
        PickupSlot slot = slot(2L, LocalTime.of(14, 0), 10, 4, false);
        when(slotRepo.findById(2L)).thenReturn(Optional.of(slot));

        ApiException ex = assertThrows(ApiException.class,
                () -> service.updateSlot(2L, new AdminPickupSlotPatch(3, null)));

        assertEquals("CAPACITY_BELOW_CURRENT", ex.getCode());
        assertEquals(400, ex.getStatus());
        assertEquals(10, slot.getCapacity());
        verify(slotRepo, never()).save(any());
    }

    @Test
    void patchVacioDevuelve400ValidationError() {
        ApiException ex = assertThrows(ApiException.class,
                () -> service.updateSlot(2L, new AdminPickupSlotPatch(null, null)));

        assertEquals("VALIDATION_ERROR", ex.getCode());
        assertEquals(400, ex.getStatus());
        verify(slotRepo, never()).findById(any());
    }

    @Test
    void patchCapacidadNegativaDevuelve400ValidationError() {
        ApiException ex = assertThrows(ApiException.class,
                () -> service.updateSlot(2L, new AdminPickupSlotPatch(-1, null)));

        assertEquals("VALIDATION_ERROR", ex.getCode());
        assertEquals(400, ex.getStatus());
        verify(slotRepo, never()).findById(any());
    }

    @Test
    void patchSlotInexistenteDevuelve404SlotNotFound() {
        when(slotRepo.findById(99L)).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class,
                () -> service.updateSlot(99L, new AdminPickupSlotPatch(null, true)));

        assertEquals("SLOT_NOT_FOUND", ex.getCode());
        assertEquals(404, ex.getStatus());
    }
}
