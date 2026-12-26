package com.caretto.app.admin;

import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/**
 * Panel admin - franjas de recoleccion. SecurityConfig exige ROLE_ADMIN para
 * /api/v1/admin/**.
 */
@RestController
@RequestMapping("/api/v1/admin/pickup-slots")
public class AdminPickupSlotController {

    private final AdminPickupSlotService adminPickupSlotService;

    public AdminPickupSlotController(AdminPickupSlotService adminPickupSlotService) {
        this.adminPickupSlotService = adminPickupSlotService;
    }

    @GetMapping
    public List<AdminPickupSlotDto> listSlots(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return adminPickupSlotService.listSlots(date);
    }

    @PatchMapping("/{slotId}")
    public AdminPickupSlotDto updateSlot(@PathVariable Long slotId,
                                         @Valid @RequestBody AdminPickupSlotPatch request) {
        return adminPickupSlotService.updateSlot(slotId, request);
    }
}
