package com.caretto.app.admin;

import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/**
 * Panel admin - menu por fecha. SecurityConfig exige ROLE_ADMIN para
 * /api/v1/admin/**.
 */
@RestController
@RequestMapping("/api/v1/admin/menu")
public class AdminMenuController {

    private final AdminMenuService adminMenuService;

    public AdminMenuController(AdminMenuService adminMenuService) {
        this.adminMenuService = adminMenuService;
    }

    @GetMapping("/{date}")
    public AdminMenuResponse getMenu(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return adminMenuService.getMenu(date);
    }

    @PutMapping("/{date}")
    public AdminMenuResponse replaceMenu(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @Valid @RequestBody AdminMenuInput request) {
        return adminMenuService.replaceMenu(date, request);
    }
}
