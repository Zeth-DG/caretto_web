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
        
        // 1. Validar que la fecha no sea pasada
        if (date.isBefore(today)) {
            // Asumo que tienes una ApiException del paso E1-02
            throw new ApiException("BAD_DATE", "La fecha no puede ser en el pasado", 400);
        }

        LocalTime now = LocalTime.now(clock);
        boolean isToday = date.equals(today);

        return slotRepo.findBySlotDateOrderBySlotTimeAsc(date).stream()
            .map(slot -> {
                // 2. Un horario de hoy que ya pasó no está disponible
                boolean pastTime = isToday && slot.getSlotTime().isBefore(now);
                
                // 3. Hay cupo y no está bloqueado
                boolean hasCapacity = slot.getBookedCount() < slot.getCapacity();
                boolean available = !slot.isBlocked() && hasCapacity && !pastTime;

                return new PickupSlotDto(
                    slot.getId(),
                    slot.getSlotTime(),
                    available,
                    slot.getCapacity(),
                    slot.getBookedCount()
                );
            })
            .toList();
    }
}