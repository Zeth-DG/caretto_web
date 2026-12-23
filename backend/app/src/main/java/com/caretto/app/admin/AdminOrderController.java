package com.caretto.app.admin;

import com.caretto.app.common.MessageResponse;
import com.caretto.app.orders.OrderStatus;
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
import java.util.UUID;

/**
 * Panel admin - pedidos. SecurityConfig exige ROLE_ADMIN para /api/v1/admin/**.
 */
@RestController
@RequestMapping("/api/v1/admin/orders")
public class AdminOrderController {

    private final AdminOrderService adminOrderService;

    public AdminOrderController(AdminOrderService adminOrderService) {
        this.adminOrderService = adminOrderService;
    }

    @GetMapping
    public PaginatedAdminOrders listOrders(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) OrderStatus status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(name = "page_size", defaultValue = "20") int pageSize) {
        return adminOrderService.listOrders(date, status, page, pageSize);
    }

    @PatchMapping("/{publicId}/status")
    public MessageResponse updateStatus(@PathVariable UUID publicId,
                                        @Valid @RequestBody UpdateOrderStatusRequest request) {
        return adminOrderService.updateStatus(publicId, request.status());
    }
}
