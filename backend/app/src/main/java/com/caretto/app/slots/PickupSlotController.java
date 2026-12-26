package com.caretto.app.slots;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/pickup-slots")
public class PickupSlotController {

    private final PickupSlotService slotService;

    public PickupSlotController(PickupSlotService slotService) {
        this.slotService = slotService;
    }

    @GetMapping
    public List<PickupSlotDto> getSlots(
            @RequestParam 
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        return slotService.getSlots(date);
    }
}