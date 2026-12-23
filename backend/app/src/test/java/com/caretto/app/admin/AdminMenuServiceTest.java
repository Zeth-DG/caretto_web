package com.caretto.app.admin;

import com.caretto.app.common.ApiException;
import com.caretto.app.menu.DailyMenuItem;
import com.caretto.app.menu.DailyMenuItemRepository;
import com.caretto.app.menu.MenuDay;
import com.caretto.app.menu.MenuDayRepository;
import com.caretto.app.menu.Product;
import com.caretto.app.menu.ProductRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Endpoints admin de menu (5.1 y 5.2): consulta por fecha y reemplazo
 * completo idempotente con validacion de productos.
 */
class AdminMenuServiceTest {

    private static final LocalDate DATE = LocalDate.of(2026, 12, 20);

    private final MenuDayRepository menuDayRepo = mock(MenuDayRepository.class);
    private final DailyMenuItemRepository itemRepo = mock(DailyMenuItemRepository.class);
    private final ProductRepository productRepo = mock(ProductRepository.class);
    private final AdminMenuService service = new AdminMenuService(menuDayRepo, itemRepo, productRepo);

    private static Product product(long id, String name, String price) {
        Product p = new Product();
        p.setId(id);
        p.setName(name);
        p.setBasePrice(new BigDecimal(price));
        p.setActive(true);
        return p;
    }

    private static MenuDay menuDay(long id, boolean published) {
        MenuDay m = new MenuDay();
        m.setId(id);
        m.setMenuDate(DATE);
        m.setPublished(published);
        return m;
    }

    private static DailyMenuItem item(Product product, int stock, String override) {
        DailyMenuItem d = new DailyMenuItem();
        d.setId(100L);
        d.setProduct(product);
        d.setStockLimit(stock);
        d.setPriceOverride(override == null ? null : new BigDecimal(override));
        return d;
    }

    private static AdminMenuItemInput input(long productId, int stock, String override) {
        return new AdminMenuItemInput(productId, stock,
                override == null ? null : new BigDecimal(override));
    }

    /* ---------- GET /admin/menu/{date} ---------- */

    @Test
    void getMenuDevuelveElMenuConSusItems() {
        MenuDay menu = menuDay(7L, true);
        when(menuDayRepo.findByMenuDate(DATE)).thenReturn(Optional.of(menu));
        Product croissant = product(1L, "Croissant", "35.00");
        Product tarta = product(2L, "Tarta", "55.00");
        when(itemRepo.findByMenuDayId(7L)).thenReturn(List.of(
                item(croissant, 20, null),
                item(tarta, 10, "50.00")));

        AdminMenuResponse res = service.getMenu(DATE);

        assertEquals(7L, res.menuDayId());
        assertEquals(DATE, res.date());
        assertEquals(true, res.isPublished());
        assertEquals(2, res.items().size());

        AdminMenuItemResponse first = res.items().get(0);
        assertEquals(1L, first.productId());
        assertEquals("Croissant", first.name());
        assertEquals(0, new BigDecimal("35.00").compareTo(first.basePrice()));
        assertEquals(20, first.stockLimit());
        assertNull(first.priceOverride());

        AdminMenuItemResponse second = res.items().get(1);
        assertEquals(0, new BigDecimal("50.00").compareTo(second.priceOverride()));
    }

    @Test
    void getMenuInexistenteDevuelve404MenuNotFound() {
        when(menuDayRepo.findByMenuDate(DATE)).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class, () -> service.getMenu(DATE));

        assertEquals("MENU_NOT_FOUND", ex.getCode());
        assertEquals(404, ex.getStatus());
    }

    /* ---------- PUT /admin/menu/{date} ---------- */

    @Test
    void putCreaMenuyGuardaItemsOrdenadosPorNombre() {
        when(menuDayRepo.findByMenuDate(DATE)).thenReturn(Optional.empty());
        Product croissant = product(1L, "Croissant", "35.00");
        Product tarta = product(2L, "Tarta", "55.00");
        when(productRepo.findAllById(anyIterable())).thenReturn(List.of(croissant, tarta));
        when(menuDayRepo.save(any(MenuDay.class))).thenAnswer(inv -> {
            MenuDay m = inv.getArgument(0);
            if (m.getId() == null) m.setId(9L);
            return m;
        });
        when(itemRepo.saveAll(anyIterable())).thenAnswer(inv -> inv.getArgument(0));

        AdminMenuResponse res = service.replaceMenu(DATE, new AdminMenuInput(true,
                List.of(input(2L, 10, "50.00"), input(1L, 20, null))));

        assertEquals(9L, res.menuDayId());
        assertEquals(DATE, res.date());
        assertEquals(true, res.isPublished());
        assertEquals(2, res.items().size());
        // Ordenado por nombre: Croissant (1) antes que Tarta (2).
        assertEquals("Croissant", res.items().get(0).name());
        assertEquals("Tarta", res.items().get(1).name());
        assertEquals(0, new BigDecimal("50.00").compareTo(res.items().get(1).priceOverride()));

        verify(itemRepo).deleteByMenuDayId(9L);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<DailyMenuItem>> saved = ArgumentCaptor.forClass(List.class);
        verify(itemRepo).saveAll(saved.capture());
        assertEquals(2, saved.getValue().size());
        assertEquals(9L, saved.getValue().get(0).getMenuDay().getId());
    }

    @Test
    void putReemplazaMenuExistenteYActualizaIsPublished() {
        MenuDay existing = menuDay(7L, true);
        when(menuDayRepo.findByMenuDate(DATE)).thenReturn(Optional.of(existing));
        Product croissant = product(1L, "Croissant", "35.00");
        when(productRepo.findAllById(anyIterable())).thenReturn(List.of(croissant));
        when(menuDayRepo.save(any(MenuDay.class))).thenAnswer(inv -> inv.getArgument(0));
        when(itemRepo.saveAll(anyIterable())).thenAnswer(inv -> inv.getArgument(0));

        AdminMenuResponse res = service.replaceMenu(DATE,
                new AdminMenuInput(false, List.of(input(1L, 5, null))));

        assertEquals(7L, res.menuDayId());
        assertEquals(false, res.isPublished());
        assertEquals(false, existing.isPublished());
        assertEquals(1, res.items().size());
        assertEquals(5, res.items().get(0).stockLimit());
        verify(itemRepo).deleteByMenuDayId(7L);
    }

    @Test
    void putPermiteListaVaciaYDejaElMenuSinProductos() {
        MenuDay existing = menuDay(7L, true);
        when(menuDayRepo.findByMenuDate(DATE)).thenReturn(Optional.of(existing));
        when(menuDayRepo.save(any(MenuDay.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminMenuResponse res = service.replaceMenu(DATE,
                new AdminMenuInput(false, List.of()));

        assertEquals(0, res.items().size());
        assertEquals(false, res.isPublished());
        verify(productRepo, never()).findAllById(anyIterable());
        verify(itemRepo).deleteByMenuDayId(7L);
        verify(itemRepo, never()).saveAll(anyIterable());
    }

    @Test
    void putConProductoDuplicadoDevuelve400DuplicateProduct() {
        ApiException ex = assertThrows(ApiException.class,
                () -> service.replaceMenu(DATE, new AdminMenuInput(true,
                        List.of(input(1L, 5, null), input(1L, 8, null)))));

        assertEquals("DUPLICATE_PRODUCT", ex.getCode());
        assertEquals(400, ex.getStatus());
        verify(menuDayRepo, never()).save(any());
        verify(itemRepo, never()).deleteByMenuDayId(any());
    }

    @Test
    void putConProductoInexistenteDevuelve400ProductNotFound() {
        when(productRepo.findAllById(anyIterable()))
                .thenReturn(List.of(product(1L, "Croissant", "35.00")));

        ApiException ex = assertThrows(ApiException.class,
                () -> service.replaceMenu(DATE, new AdminMenuInput(true,
                        List.of(input(1L, 5, null), input(999L, 8, null)))));

        assertEquals("PRODUCT_NOT_FOUND", ex.getCode());
        assertEquals(400, ex.getStatus());
        verify(menuDayRepo, never()).save(any());
        verify(itemRepo, never()).deleteByMenuDayId(any());
    }

    @Test
    void putValidaStockNegativoYPrecioNoPositivo() {
        ApiException stock = assertThrows(ApiException.class,
                () -> service.replaceMenu(DATE, new AdminMenuInput(true,
                        List.of(input(1L, -1, null)))));
        assertEquals("VALIDATION_ERROR", stock.getCode());
        assertEquals(400, stock.getStatus());

        ApiException price = assertThrows(ApiException.class,
                () -> service.replaceMenu(DATE, new AdminMenuInput(true,
                        List.of(input(1L, 5, "0")))));
        assertEquals("VALIDATION_ERROR", price.getCode());
        assertEquals(400, price.getStatus());

        verify(productRepo, never()).findAllById(anyIterable());
    }
}
