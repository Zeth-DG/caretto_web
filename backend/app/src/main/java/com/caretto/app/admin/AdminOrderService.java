package com.caretto.app.admin;

import com.caretto.app.auth.User;
import com.caretto.app.common.ApiException;
import com.caretto.app.common.MessageResponse;
import com.caretto.app.orders.Order;
import com.caretto.app.orders.OrderRepository;
import com.caretto.app.orders.OrderStatus;
import com.caretto.app.slots.PickupSlot;
import com.caretto.app.slots.PickupSlotRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Endpoints admin de pedidos (docs/api-design.md 5.3 y 5.4):
 *   GET   /api/v1/admin/orders?date=&status=&page=&page_size=
 *   PATCH /api/v1/admin/orders/{publicId}/status
 */
@Service
public class AdminOrderService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final ZoneId CDMX = ZoneId.of("America/Mexico_City");

    private final OrderRepository orderRepo;
    private final PickupSlotRepository slotRepo;

    public AdminOrderService(OrderRepository orderRepo, PickupSlotRepository slotRepo) {
        this.orderRepo = orderRepo;
        this.slotRepo = slotRepo;
    }

    @Transactional(readOnly = true)
    public PaginatedAdminOrders listOrders(LocalDate date, OrderStatus status, int page, int pageSize) {
        if (page < 1) {
            throw new ApiException("VALIDATION_ERROR", "page debe ser mayor o igual a 1.", 400);
        }
        if (pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
            throw new ApiException("VALIDATION_ERROR",
                    "page_size debe estar entre 1 y " + MAX_PAGE_SIZE + ".", 400);
        }

        // Filtros opcionales: sin date/status se listan todos los pedidos
        // (el contrato no define fecha por defecto para el panel).
        Specification<Order> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (date != null) {
                predicates.add(cb.equal(root.join("slot").get("slotDate"), date));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Pageable pageable = PageRequest.of(page - 1, pageSize,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));

        Page<Order> result = orderRepo.findAll(spec, pageable);

        List<AdminOrderSummary> items = result.getContent().stream()
                .map(this::toSummary)
                .toList();

        return new PaginatedAdminOrders(
                items,
                page,
                pageSize,
                result.getTotalElements(),
                result.getTotalPages());
    }

    @Transactional(rollbackFor = Exception.class)
    public MessageResponse updateStatus(UUID publicId, OrderStatus newStatus) {
        Order order = orderRepo.findByPublicId(publicId)
                .orElseThrow(() -> new ApiException(
                        "ORDER_NOT_FOUND", "El pedido no existe.", 404));

        OrderStatus current = order.getStatus();
        if (newStatus == null || !current.canTransitionTo(newStatus)) {
            throw new ApiException(
                    "INVALID_STATUS_TRANSITION",
                    "No se puede cambiar el estado del pedido de " + current + " a " + newStatus + ".",
                    400);
        }

        order.setStatus(newStatus);
        orderRepo.save(order);

        // Al cancelar se libera el cupo del slot (los pedidos cancelados
        // tampoco consumen stock; ver OrderItemRepository). Se bloquea el
        // slot para no competir con POST /orders.
        if (newStatus == OrderStatus.CANCELLED) {
            releaseSlotCapacity(order);
        }

        return new MessageResponse("Estado actualizado");
    }

    private void releaseSlotCapacity(Order order) {
        PickupSlot slot = order.getSlot();
        if (slot == null || slot.getId() == null) return;

        PickupSlot locked = slotRepo.findByIdWithLock(slot.getId()).orElse(slot);
        int currentOrders = locked.getBookedCount() == null ? 0 : locked.getBookedCount();
        if (currentOrders > 0) {
            locked.setBookedCount(currentOrders - 1);
            slotRepo.save(locked);
        }
    }

    private AdminOrderSummary toSummary(Order order) {
        User user = order.getUser();
        String email = order.getCustomerEmail() != null && !order.getCustomerEmail().isBlank()
                ? order.getCustomerEmail()
                : user.getEmail();

        PickupSlot slot = order.getSlot();
        OffsetDateTime createdAt = order.getCreatedAt() == null
                ? null
                : order.getCreatedAt().atZone(CDMX).toOffsetDateTime();

        return new AdminOrderSummary(
                order.getPublicId(),
                order.getStatus(),
                order.getTotal(),
                createdAt,
                new AdminCustomerRef(user.getPublicId(), email),
                new AdminOrderSlot(slot.getId(), slot.getSlotDate(), slot.getSlotTime()));
    }
}
