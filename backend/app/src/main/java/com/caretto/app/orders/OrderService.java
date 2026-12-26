package com.caretto.app.orders;

import com.caretto.app.auth.Role;
import com.caretto.app.auth.User;
import com.caretto.app.auth.UserRepository;
import com.caretto.app.common.ApiException;
import com.caretto.app.menu.DailyMenuItem;
import com.caretto.app.menu.DailyMenuItemRepository;
import com.caretto.app.menu.MenuDay;
import com.caretto.app.menu.MenuDayRepository;
import com.caretto.app.menu.Product;
import com.caretto.app.slots.PickupSlot;
import com.caretto.app.slots.PickupSlotRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * POST /api/v1/orders (tareas D4-Z1 y D4-Z2).
 *
 * Todo el flujo ocurre en una sola transacción:
 *   cliente → slot bloqueado → menú publicado de la fecha → items → total
 *   → pedido + order_items → cupo del slot.
 *
 * Los precios nunca vienen del front: se resuelven en el servidor.
 */
@Service
public class OrderService {

    private final OrderRepository orderRepo;
    private final OrderItemRepository orderItemRepo;
    private final PickupSlotRepository slotRepo;
    private final MenuDayRepository menuDayRepo;
    private final DailyMenuItemRepository menuItemRepo;
    private final UserRepository userRepo;
    // Zona horaria única del sistema (CDMX): ver AppConfig.clock().
    private final Clock clock;

    public OrderService(OrderRepository orderRepo,
                        OrderItemRepository orderItemRepo,
                        PickupSlotRepository slotRepo,
                        MenuDayRepository menuDayRepo,
                        DailyMenuItemRepository menuItemRepo,
                        UserRepository userRepo,
                        Clock clock) {
        this.orderRepo = orderRepo;
        this.orderItemRepo = orderItemRepo;
        this.slotRepo = slotRepo;
        this.menuDayRepo = menuDayRepo;
        this.menuItemRepo = menuItemRepo;
        this.userRepo = userRepo;
        this.clock = clock;
    }

    @Transactional(rollbackFor = Exception.class)
    public OrderResponse createOrder(CreateOrderRequest request, String authenticatedEmail) {
        LocalDate today = LocalDate.now(clock);

        // 1. Cliente: sesión si existe (futuro login OTP), si no, customer_email.
        User customer = resolveCustomer(authenticatedEmail, request.customerEmail());

        // 2. Slot: se bloquea el registro para no vender el último cupo dos veces.
        PickupSlot slot = slotRepo.findByIdWithLock(request.slotId())
                .orElseThrow(() -> new ApiException(
                        "SLOT_NOT_FOUND", "El horario de recolección no existe.", 404));

        // Errores de negocio con status diferenciado (tabla de códigos en
        // docs/api-design.md → Reglas generales; criterio D4-Z2):
        // 409 = conflicto con el estado actual del servidor (otro cliente se
        // llevó el cupo o el stock cambió), 422 = payload válido pero incumple
        // una regla de negocio (fecha pasada). El front ramifica por `code`,
        // así que estos cambios no afectan al cliente.
        if (slot.isBlocked() || slot.getBookedCount() >= slot.getCapacity()) {
            throw new ApiException(
                    "SLOT_FULL", "Este horario ya no tiene cupo disponible.", 409);
        }

        if (slot.getSlotDate().isBefore(today)) {
            throw new ApiException(
                    "INVALID_DATE", "No se pueden hacer pedidos para fechas pasadas.", 422);
        }

        // 3. Menú publicado de la fecha de recolección (no el de hoy por defecto:
        //    un pedido para mañana consume el menú de mañana).
        MenuDay menu = menuDayRepo.findByMenuDateAndPublishedTrue(slot.getSlotDate())
                .orElseThrow(() -> new ApiException(
                        "MENU_NOT_FOUND", "No hay menú publicado para esa fecha.", 404));

        // 4. Validar items y calcular el total en el servidor.
        List<OrderItem> items = new ArrayList<>();
        Set<Long> seenProducts = new HashSet<>();
        BigDecimal total = BigDecimal.ZERO;

        for (CreateOrderRequest.OrderItemRequest itemRequest : request.items()) {
            Long productId = itemRequest.productId();
            int quantity = itemRequest.quantity();

            if (!seenProducts.add(productId)) {
                throw new ApiException(
                        "DUPLICATE_PRODUCT", "Un mismo producto no puede repetirse en el pedido.", 400);
            }

            DailyMenuItem dailyItem = menuItemRepo
                    .findByMenuDayIdAndProductId(menu.getId(), productId)
                    .orElseThrow(() -> new ApiException(
                            "PRODUCT_NOT_FOUND", "Un producto del pedido no está en el menú de esa fecha.", 400));

            Product product = dailyItem.getProduct();
            if (!product.isActive()) {
                throw new ApiException(
                        "PRODUCT_NOT_FOUND", "Un producto del pedido ya no está disponible.", 400);
            }

            // Stock del día: lo vendido hoy + lo que pide este pedido no puede
            // pasar de stock_limit. 0 significa agotado (igual que en /menu/today).
            long sold = soldQuantity(product.getId(), slot.getSlotDate());
            int stockLimit = dailyItem.getStockLimit() == null ? 0 : dailyItem.getStockLimit();
            if (stockLimit <= 0 || sold + quantity > stockLimit) {
                // 409: el stock publicado cambió en el servidor respecto a lo
                // que el cliente vio al armar el carrito (conflicto, no un
                // error del payload).
                throw new ApiException(
                        "INSUFFICIENT_STOCK",
                        "No hay suficiente stock de " + product.getName() + ".", 409);
            }

            // Precio real del día: price_override si existe, si no el base.
            BigDecimal unitPrice = dailyItem.getPriceOverride() != null
                    ? dailyItem.getPriceOverride()
                    : product.getBasePrice();
            BigDecimal subtotal = unitPrice.multiply(BigDecimal.valueOf(quantity));
            total = total.add(subtotal);

            OrderItem item = new OrderItem();
            item.setProduct(product);
            item.setProductName(product.getName()); // snapshot (V3)
            item.setQuantity(quantity);
            item.setUnitPrice(unitPrice);
            item.setSubtotal(subtotal);
            items.add(item);
        }

        if (total.signum() <= 0) {
            throw new ApiException("VALIDATION_ERROR", "El pedido no tiene un total válido.", 400);
        }

        // 5. Pedido + items.
        Order order = new Order();
        order.setUser(customer);
        order.setSlot(slot);
        order.setStatus(OrderStatus.PENDING);
        order.setTotal(total);
        order.setNote(blankToNull(request.note()));
        order.setCustomerName(blankToNull(request.customerName()));
        order.setCustomerPhone(blankToNull(request.customerPhone()));
        order.setCustomerEmail(customer.getEmail());
        order.setItems(items);
        items.forEach(item -> item.setOrder(order));
        orderRepo.save(order);

        // 6. Consumir un cupo de la franja (ya está bloqueada por el lock).
        slot.setBookedCount(slot.getBookedCount() + 1);
        slotRepo.save(slot);

        // 7. Confirmación.
        return new OrderResponse(
                order.getPublicId(),
                order.getStatus().name(),
                order.getTotal(),
                slot.getSlotTime(),
                "¡Pedido confirmado!");
    }

    /**
     * Cliente del pedido: el de la sesión autenticada si la hay; si no, el que
     * venga en customer_email (se crea el usuario CUSTOMER la primera vez).
     * Sin ninguno de los dos no hay forma de atribuir el pedido → 401.
     */
    private User resolveCustomer(String authenticatedEmail, String requestEmail) {
        String email = authenticatedEmail != null && !authenticatedEmail.isBlank()
                ? authenticatedEmail
                : requestEmail;

        if (email == null || email.isBlank()) {
            throw new ApiException(
                    "UNAUTHORIZED",
                    "Indica tu correo para identificar el pedido.", 401);
        }

        String normalized = email.trim().toLowerCase(Locale.ROOT);

        return userRepo.findByEmailIgnoreCase(normalized)
                .orElseGet(() -> {
                    User user = new User();
                    user.setEmail(normalized);
                    user.setRol(Role.CUSTOMER);
                    return userRepo.save(user);
                });
    }

    private long soldQuantity(Long productId, LocalDate slotDate) {
        Long sold = orderItemRepo.sumSoldQuantity(productId, slotDate, OrderStatus.CANCELLED);
        return sold == null ? 0L : sold;
    }

    private static String blankToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
