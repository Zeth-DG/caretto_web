package com.caretto.app.slots;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalTime;

@Entity
@Table(name = "pickup_slots")
@Getter
@Setter
@NoArgsConstructor
public class PickupSlot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "slot_date", nullable = false)
    private LocalDate slotDate;

    @Column(name = "slot_time", nullable = false)
    private LocalTime slotTime;

    // Mapeamos capacity a max_capacity de la BD
    @Column(name = "max_capacity", nullable = false)
    private Integer capacity = 10;

    // Mapeamos bookedCount a current_orders de la BD
    @Column(name = "current_orders", nullable = false)
    private Integer bookedCount = 0;

    @Column(name = "is_blocked", nullable = false)
    private boolean blocked = false;
}