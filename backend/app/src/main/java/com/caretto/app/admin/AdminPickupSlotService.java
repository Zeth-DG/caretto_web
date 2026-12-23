package com.caretto.app.admin;

import com.caretto.app.common.ApiException;
import com.caretto.app.slots.PickupSlot;
import com.caretto.app.slots.PickupSlotRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

/**
 * Endpoints admin de slots (docs/api-design.md 5.5 y 5.6):
 *   GET   /api/v1/admin/pickup-slots?date=
 *   PATCH /api/v1/admin/pickup-slots/{slotId}
 */
@Service
public class AdminPickupSlotService {

    private final PickupSlotRepository slotRepo;

    public AdminPickupSlotService(PickupSlotRepository slotRepo) {
        this.slotRepo = slotRepo;
    }

    @Transactional(readOnly = true)
    public List<AdminPickupSlotDto> listSlots(LocalDate date) {
        // Admin ve todos los slots de la fecha, incluidos los bloqueados.
        return slotRepo.findBySlotDateOrderBySlotTimeAsc(date).stream()
                .map(AdminPickupSlotDto::from)
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public AdminPickupSlotDto updateSlot(Long slotId, AdminPickupSlotPatch patch) {
        if (patch == null || (patch.maxCapacity() == null && patch.isBlocked() == null)) {
            throw new ApiException("VALIDATION_ERROR",
                    "Debe indicar al menos un campo: max_capacity o is_blocked.", 400);
        }
        if (patch.maxCapacity() != null && patch.maxCapacity() < 0) {
            throw new ApiException("VALIDATION_ERROR",
                    "max_capacity debe ser mayor o igual a 0.", 400);
        }

        PickupSlot slot = slotRepo.findById(slotId)
                .orElseThrow(() -> new ApiException(
                        "SLOT_NOT_FOUND", "El horario de recolecci\u00f3n no existe.", 404));

        if (patch.maxCapacity() != null) {
            int currentOrders = slot.getBookedCount() == null ? 0 : slot.getBookedCount();
            if (patch.maxCapacity() < currentOrders) {
                throw new ApiException(
                        "CAPACITY_BELOW_CURRENT",
                        "max_capacity no puede ser menor que los pedidos actuales del horario.",
                        400);
            }
            slot.setCapacity(patch.maxCapacity());
        }

        if (patch.isBlocked() != null) {
            slot.setBlocked(patch.isBlocked());
        }

        slotRepo.save(slot);
        return AdminPickupSlotDto.from(slot);
    }
}
