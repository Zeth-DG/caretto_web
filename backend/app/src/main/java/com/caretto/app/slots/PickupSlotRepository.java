package com.caretto.app.slots;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface PickupSlotRepository extends JpaRepository<PickupSlot, Long> {
    List<PickupSlot> findBySlotDateAndBlockedFalseOrderBySlotTime(LocalDate slotDate);
    List<PickupSlot> findBySlotDateOrderBySlotTime(LocalDate slotDate);
}
