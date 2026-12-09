package com.caretto.app.slots;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface PickupSlotRepository extends JpaRepository<PickupSlot, Long> {

    // Spring Data mágicamente crea la query basándose en el nombre
    List<PickupSlot> findBySlotDateOrderBySlotTimeAsc(LocalDate slotDate);

    /**
     * Carga el slot bloqueándolo (SELECT ... FOR UPDATE) dentro de la
     * transacción que crea el pedido: evita que dos pedidos simultáneos
     * tomen el último cupo de la misma franja.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from PickupSlot s where s.id = :id")
    Optional<PickupSlot> findByIdWithLock(@Param("id") Long id);
}
