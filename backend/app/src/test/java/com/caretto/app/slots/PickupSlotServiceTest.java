package com.caretto.app.slots;

import com.caretto.app.common.ApiException;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * GET /api/v1/pickup-slots con el reloj fijo: verifica que "hoy" se calcula
 * en CDMX (y no en la zona de la JVM), que los bloqueados se omiten y que
 * `spots_left` nunca baja de 0.
 */
class PickupSlotServiceTest {

    private static final ZoneId CDMX = ZoneId.of("America/Mexico_City");

    /** 2026-12-08 23:30 en CDMX: de madrugada la JVM podría estar en otro día. */
    private static final Clock FIXED_CLOCK = Clock.fixed(
            LocalDate.of(2026, 12, 8).atTime(23, 30).atZone(CDMX).toInstant(), CDMX);

    private final PickupSlotRepository slotRepo = mock(PickupSlotRepository.class);
    private final PickupSlotService service = new PickupSlotService(slotRepo, FIXED_CLOCK);

    private static PickupSlot slot(Long id, LocalDate date, LocalTime time,
                                   int capacity, int booked, boolean blocked) {
        PickupSlot slot = new PickupSlot();
        slot.setId(id);
        slot.setSlotDate(date);
        slot.setSlotTime(time);
        slot.setCapacity(capacity);
        slot.setBookedCount(booked);
        slot.setBlocked(blocked);
        return slot;
    }

    @Test
    void fechaPasadaResponde422InvalidDate() {
        ApiException ex = assertThrows(ApiException.class,
                () -> service.getSlots(LocalDate.of(2026, 12, 7)));

        assertEquals("INVALID_DATE", ex.getCode());
        // 422 (no 400): el formato es válido, incumple la regla de negocio.
        assertEquals(422, ex.getStatus());
    }

    @Test
    void slotDeHoyQueYaPasoNoEstaDisponible() {
        // 12:00 de hoy, con el reloj a las 23:30: quedó en el pasado.
        when(slotRepo.findBySlotDateOrderBySlotTimeAsc(LocalDate.of(2026, 12, 8)))
                .thenReturn(List.of(slot(1L, LocalDate.of(2026, 12, 8), LocalTime.of(12, 0), 10, 2, false)));

        PickupSlotDto dto = service.getSlots(LocalDate.of(2026, 12, 8)).get(0);

        assertFalse(dto.isAvailable());
        assertEquals(8, dto.spotsLeft());
    }

    @Test
    void slotConCupoYEnElFuturoEstaDisponible() {
        when(slotRepo.findBySlotDateOrderBySlotTimeAsc(LocalDate.of(2026, 12, 9)))
                .thenReturn(List.of(slot(2L, LocalDate.of(2026, 12, 9), LocalTime.of(14, 0), 10, 3, false)));

        PickupSlotDto dto = service.getSlots(LocalDate.of(2026, 12, 9)).get(0);

        assertTrue(dto.isAvailable());
        assertEquals(7, dto.spotsLeft());
    }

    @Test
    void losBloqueadosSeOmiten() {
        when(slotRepo.findBySlotDateOrderBySlotTimeAsc(LocalDate.of(2026, 12, 9)))
                .thenReturn(List.of(
                        slot(1L, LocalDate.of(2026, 12, 9), LocalTime.of(14, 0), 10, 0, true),
                        slot(2L, LocalDate.of(2026, 12, 9), LocalTime.of(15, 0), 10, 0, false)));

        List<PickupSlotDto> result = service.getSlots(LocalDate.of(2026, 12, 9));

        assertEquals(1, result.size());
        assertEquals(2L, result.get(0).slotId());
    }

    @Test
    void losLlenosSeIncluyenConCeroCuposYNuncaNegativos() {
        when(slotRepo.findBySlotDateOrderBySlotTimeAsc(LocalDate.of(2026, 12, 9))).thenReturn(List.of(
                slot(1L, LocalDate.of(2026, 12, 9), LocalTime.of(14, 0), 10, 10, false),
                // Dato inconsistente (booked > capacity): spots_left se queda en 0.
                slot(2L, LocalDate.of(2026, 12, 9), LocalTime.of(15, 0), 10, 15, false)));

        List<PickupSlotDto> result = service.getSlots(LocalDate.of(2026, 12, 9));

        assertFalse(result.get(0).isAvailable());
        assertEquals(0, result.get(0).spotsLeft());
        assertFalse(result.get(1).isAvailable());
        assertEquals(0, result.get(1).spotsLeft());
    }

    @Test
    void laFechaPedidaEsLaQueMandaNoLaDeLaJvm() {
        // El reloj está en CDMX: pedir "hoy" tiene que funcionar aunque la
        // zona por defecto de la JVM sea distinta.
        when(slotRepo.findBySlotDateOrderBySlotTimeAsc(LocalDate.of(2026, 12, 8)))
                .thenReturn(List.of());

        assertTrue(service.getSlots(LocalDate.of(2026, 12, 8)).isEmpty());
        org.mockito.Mockito.verify(slotRepo)
                .findBySlotDateOrderBySlotTimeAsc(LocalDate.of(2026, 12, 8));
    }

    @Test
    void fechaPasadaSeRechazaSinConsultarLaBase() {
        ApiException ex = assertThrows(ApiException.class,
                () -> service.getSlots(LocalDate.of(2020, 1, 1)));

        assertEquals("INVALID_DATE", ex.getCode());
        // Nunca llega a tocar la BD.
        org.mockito.Mockito.verify(slotRepo, org.mockito.Mockito.never())
                .findBySlotDateOrderBySlotTimeAsc(any());
    }
}
