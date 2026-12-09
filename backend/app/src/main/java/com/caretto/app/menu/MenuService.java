package com.caretto.app.menu;

import com.caretto.app.common.ApiException;
import com.caretto.app.orders.OrderItemRepository;
import com.caretto.app.orders.OrderStatus;
import com.caretto.app.orders.SoldQuantityRow;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * GET /api/v1/menu/today (ver docs/openapi.yaml → Menu).
 *
 * `price` es el precio final del día en MXN (price_override si existe, si no
 * base_price) y `stock_available` son unidades reales: stock_limit menos lo
 * ya vendido para esa fecha, sin bajar de 0.
 */
@Service
public class MenuService {

    private final MenuDayRepository menuDayRepo;
    private final DailyMenuItemRepository itemRepo;
    private final OrderItemRepository orderItemRepo;
    // Zona horaria única del sistema (CDMX): ver AppConfig.clock().
    private final Clock clock;

    public MenuService(MenuDayRepository menuDayRepo,
                       DailyMenuItemRepository itemRepo,
                       OrderItemRepository orderItemRepo,
                       Clock clock) {
        this.menuDayRepo = menuDayRepo;
        this.itemRepo = itemRepo;
        this.orderItemRepo = orderItemRepo;
        this.clock = clock;
    }

    public MenuTodayResponse getTodayMenu() {
        LocalDate today = LocalDate.now(clock);

        return menuDayRepo.findByMenuDateAndPublishedTrue(today)
                .map(menuDay -> {
                    Map<Long, Long> soldByProduct = soldByProduct(today);

                    List<MenuItemDto> items = itemRepo.findByMenuDayId(menuDay.getId())
                            .stream()
                            .map(d -> toDto(d, soldByProduct))
                            .toList();

                    return new MenuTodayResponse(menuDay.getId(), today, items);
                })
                // Sin menú publicado hoy el contrato pide 404 MENU_NOT_FOUND
                // (docs/openapi.yaml → GET /menu/today), no un 200 vacío.
                .orElseThrow(() -> new ApiException(
                        "MENU_NOT_FOUND", "No hay menú publicado para hoy.", 404));
    }

    /** Unidades ya vendidas de cada producto en la fecha dada (una sola query). */
    private Map<Long, Long> soldByProduct(LocalDate date) {
        Map<Long, Long> sold = new HashMap<>();
        for (SoldQuantityRow row : orderItemRepo.sumSoldQuantityGroupedByProduct(date, OrderStatus.CANCELLED)) {
            sold.put(row.productId(), row.soldQuantity());
        }
        return sold;
    }

    private MenuItemDto toDto(DailyMenuItem d, Map<Long, Long> soldByProduct) {
        Product p = d.getProduct();

        // Precio del día: override en la entrada del menú, si no el base.
        BigDecimal finalPrice = d.getPriceOverride() != null
                ? d.getPriceOverride()
                : p.getBasePrice();

        // Stock real: límite del día menos lo vendido, sin bajar de 0.
        int stockLimit = d.getStockLimit() == null ? 0 : d.getStockLimit();
        long sold = soldByProduct.getOrDefault(p.getId(), 0L);
        int stockAvailable = (int) Math.max(0, stockLimit - sold);

        return new MenuItemDto(
                p.getId(),
                p.getName(),
                p.getDescription(),
                finalPrice,
                p.getImageUrl(),
                stockAvailable
        );
    }
}
