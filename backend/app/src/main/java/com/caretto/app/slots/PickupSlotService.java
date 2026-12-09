package com.caretto.app.slots;

import com.caretto.app.common.ApiException;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

@Service
public class PickupSlotService {

    private final PickupSlotRepository slotRepo;
    private final Clock clock;

    public PickupSlotService(PickupSlotRepository slotRepo, Clock clock) {
        this.slotRepo = slotRepo;
        this.clock = clock;
    }

    public List<PickupSlotDto> getSlots(LocalDate date) {
        LocalDate today = LocalDate.now(clock);

        // 1. Validar que la fecha no sea pasada. El formato lo valida el
        //    controller (400 INVALID_DATE); aquí se rechaza una fecha bien
        //    formada que incumple la regla de negocio → 422 (tabla de códigos
        //    en docs/api-design.md → Reglas generales).
        if (date.isBefore(today)) {
            throw new ApiException("INVALID_DATE", "La fecha no puede ser en el pasado", 422);
        }

        LocalTime now = LocalTime.now(clock);
        boolean isToday = date.equals(today);

        return slotRepo.findBySlotDateOrderBySlotTimeAsc(date).stream()
            // 2. Los slots bloqueados se omiten de la respuesta (contrato).
            .filter(slot -> !slot.isBlocked())
            .map(slot -> {
                // 3. Un horario de hoy que ya pasó no está disponible
                boolean pastTime = isToday && slot.getSlotTime().isBefore(now);

                // 4. Cupos restantes: capacity - bookedCount, sin bajar de 0.
                int capacity = slot.getCapacity() == null ? 0 : slot.getCapacity();
                int booked = slot.getBookedCount() == null ? 0 : slot.getBookedCount();
                int spotsLeft = Math.max(0, capacity - booked);

                // Los llenos se incluyen con is_available=false y spots_left=0.
                boolean available = spotsLeft > 0 && !pastTime;

                return new PickupSlotDto(
                    slot.getId(),
                    slot.getSlotTime(),
                    available,
                    spotsLeft
                );
            })
            .toList();
    }
}
