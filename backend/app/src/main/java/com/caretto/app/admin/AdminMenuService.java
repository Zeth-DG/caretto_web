package com.caretto.app.admin;

import com.caretto.app.common.ApiException;
import com.caretto.app.menu.DailyMenuItem;
import com.caretto.app.menu.DailyMenuItemRepository;
import com.caretto.app.menu.MenuDay;
import com.caretto.app.menu.MenuDayRepository;
import com.caretto.app.menu.Product;
import com.caretto.app.menu.ProductRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Endpoints admin de menu (docs/api-design.md 5.1 y 5.2):
 *   GET /api/v1/admin/menu/{date}
 *   PUT /api/v1/admin/menu/{date}
 */
@Service
public class AdminMenuService {

    private final MenuDayRepository menuDayRepo;
    private final DailyMenuItemRepository itemRepo;
    private final ProductRepository productRepo;

    public AdminMenuService(MenuDayRepository menuDayRepo,
                            DailyMenuItemRepository itemRepo,
                            ProductRepository productRepo) {
        this.menuDayRepo = menuDayRepo;
        this.itemRepo = itemRepo;
        this.productRepo = productRepo;
    }

    @Transactional(readOnly = true)
    public AdminMenuResponse getMenu(LocalDate date) {
        MenuDay menuDay = menuDayRepo.findByMenuDate(date)
                .orElseThrow(() -> new ApiException(
                        "MENU_NOT_FOUND", "No existe un men\u00fa para esa fecha.", 404));

        List<DailyMenuItem> items = itemRepo.findByMenuDayId(menuDay.getId());
        return toResponse(menuDay, items);
    }

    /**
     * Reemplaza por completo el menu de la fecha (idempotente). Crea el
     * menu_day si no existia y sustituye todos sus daily_menu_items.
     */
    @Transactional(rollbackFor = Exception.class)
    public AdminMenuResponse replaceMenu(LocalDate date, AdminMenuInput input) {
        if (input == null || input.isPublished() == null || input.items() == null) {
            throw new ApiException("VALIDATION_ERROR",
                    "is_published e items son obligatorios.", 400);
        }

        // 1. Validar items y detectar productos repetidos antes de tocar BD.
        Set<Long> productIds = new HashSet<>();
        for (AdminMenuItemInput item : input.items()) {
            if (item == null || item.productId() == null || item.stockLimit() == null
                    || item.stockLimit() < 0) {
                throw new ApiException("VALIDATION_ERROR",
                        "Cada item requiere product_id y stock_limit >= 0.", 400);
            }
            BigDecimal override = item.priceOverride();
            if (override != null && override.signum() <= 0) {
                throw new ApiException("VALIDATION_ERROR",
                        "El price_override debe ser mayor a 0.", 400);
            }
            if (!productIds.add(item.productId())) {
                throw new ApiException("DUPLICATE_PRODUCT",
                        "Un producto no puede repetirse en el men\u00fa.", 400);
            }
        }

        // 2. Resolver productos (todos deben existir).
        Map<Long, Product> productsById = new HashMap<>();
        if (!productIds.isEmpty()) {
            for (Product product : productRepo.findAllById(productIds)) {
                productsById.put(product.getId(), product);
            }
            if (productsById.size() != productIds.size()) {
                throw new ApiException("PRODUCT_NOT_FOUND",
                        "Uno de los productos del men\u00fa no existe.", 400);
            }
        }

        // 3. Crear o actualizar el menu_day de la fecha.
        MenuDay menuDay = menuDayRepo.findByMenuDate(date).orElseGet(() -> {
            MenuDay created = new MenuDay();
            created.setMenuDate(date);
            return created;
        });
        menuDay.setPublished(input.isPublished());
        menuDay = menuDayRepo.save(menuDay);

        // 4. Reemplazar items: borrar los anteriores y guardar los nuevos.
        itemRepo.deleteByMenuDayId(menuDay.getId());

        List<DailyMenuItem> newItems = new ArrayList<>();
        for (AdminMenuItemInput item : input.items()) {
            DailyMenuItem dailyItem = new DailyMenuItem();
            dailyItem.setMenuDay(menuDay);
            dailyItem.setProduct(productsById.get(item.productId()));
            dailyItem.setStockLimit(item.stockLimit());
            dailyItem.setPriceOverride(item.priceOverride());
            newItems.add(dailyItem);
        }
        if (!newItems.isEmpty()) {
            itemRepo.saveAll(newItems);
        }

        // Mismo orden que GET (por nombre de producto) para que ambas
        // respuestas sean consistentes.
        List<DailyMenuItem> sorted = newItems.stream()
                .sorted(Comparator.comparing(d -> d.getProduct().getName()))
                .toList();
        return toResponse(menuDay, sorted);
    }

    private AdminMenuResponse toResponse(MenuDay menuDay, List<DailyMenuItem> items) {
        List<AdminMenuItemResponse> itemDtos = items.stream()
                .map(AdminMenuItemResponse::from)
                .toList();
        return new AdminMenuResponse(
                menuDay.getId(),
                menuDay.getMenuDate(),
                menuDay.isPublished(),
                itemDtos);
    }
}
