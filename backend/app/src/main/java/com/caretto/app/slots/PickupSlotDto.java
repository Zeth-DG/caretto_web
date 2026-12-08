package com.caretto.app.slots;

import java.time.LocalTime;

public record PickupSlotDto(
    Long id,
    LocalTime slotTime,
    boolean available,
    Integer capacity,
    Integer bookedCount
) {}