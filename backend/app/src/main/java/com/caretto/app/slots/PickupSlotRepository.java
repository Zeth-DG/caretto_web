package com.caretto.app.slots;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface PickupSlotRepository extends JpaRepository<PickupSlot, Long> {
    
    // Spring Data mágicamente crea la query basándose en el nombre
    List<PickupSlot> findBySlotDateOrderBySlotTimeAsc(LocalDate slotDate);
}