package com.caretto.app.orders;

import com.caretto.app.auth.User;
import com.caretto.app.auth.UserRepository;
import com.caretto.app.menu.DailyMenuItem;
import com.caretto.app.menu.DailyMenuItemRepository;
import com.caretto.app.menu.MenuDay;
import com.caretto.app.menu.MenuDayRepository;
import com.caretto.app.menu.Product;
import com.caretto.app.slots.PickupSlot;
import com.caretto.app.slots.PickupSlotRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import tools.jackson.databind.ObjectMapper;

import java.lang.reflect.RecordComponent;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * E7-03: el total siempre lo calcula el servidor (E4-02).
 *
 * Tres garantías:
 *   1. El body del contrato no tiene campos de precio: no hay forma de
 *      enviar uno desde el cliente.
 *   2. El total sale del precio publicado en BD (price_override si existe,
 *      si no products.base_price), nunca de lo que traiga la petición.
 *   3. El total de la respuesta es el mismo que quedó guardado en la tabla
 *      orders (no se recalcula distinto al persistir).
 *
 * El reloj va fijo para que "hoy" sea siempre 2026-12-08 en CDMX.
 */
class PriceServerSideTest {

    private static final ZoneId CDMX = ZoneId.of("America/Mexico_City");
    private static final Clock FIXED_CLOCK = Clock.fixed(
            LocalDate.of(2026, 12, 8).atTime(12, 0).atZone(CDMX).toInstant(), CDMX);
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 8);

    private static final BigDecimal BASE_PRICE = new BigDecimal("35.00");
    private static final BigDecimal PRICE_OVERRIDE = new BigDecimal("25.00");

    private final ObjectMapper mapper = new ObjectMapper();

    private final OrderRepository orderRepo = mock(OrderRepository.class);
    private final OrderItemRepository orderItemRepo = mock(OrderItemRepository.class);
    private final PickupSlotRepository slotRepo = mock(PickupSlotRepository.class);
    private final MenuDayRepository menuDayRepo = mock(MenuDayRepository.class);
    private final DailyMenuItemRepository menuItemRepo = mock(DailyMenuItemRepository.class);
    private final UserRepository userRepo = mock(UserRepository.class);

    private final OrderService service = new OrderService(orderRepo, orderItemRepo, slotRepo,
            menuDayRepo, menuItemRepo, userRepo, FIXED_CLOCK);

    /* ---------- helpers ---------- */

    private static CreateOrderRequest request(long slotId, int quantity) {
        return new CreateOrderRequest(slotId, null, "Mariana López", null,
                "cliente@ejemplo.com",
                List.of(new CreateOrderRequest.OrderItemRequest(10L, quantity)));
    }

    /** Cliente + slot disponibles (lo mínimo para llegar al cálculo del total). */
    private void givenCustomerAndSlot() {
        when(userRepo.findByEmailIgnoreCase("cliente@ejemplo.com")).thenReturn(Optional.of(new User()));

        PickupSlot slot = new PickupSlot();
        slot.setId(1L);
        slot.setSlotDate(TODAY);
        slot.setSlotTime(LocalTime.of(14, 0));
        slot.setCapacity(10);
        slot.setBookedCount(0);
        slot.setBlocked(false);
        when(slotRepo.findByIdWithLock(1L)).thenReturn(Optional.of(slot));
    }

    /**
     * Menú publicado de hoy con un producto cuyo base_price es 35.00.
     * @param priceOverride precio del día, o null para que mande base_price.
     */
    private void givenMenuWith(String priceOverride) {
        MenuDay menuDay = new MenuDay();
        menuDay.setId(7L);
        when(menuDayRepo.findByMenuDateAndPublishedTrue(TODAY)).thenReturn(Optional.of(menuDay));

        Product product = new Product();
        product.setId(10L);
        product.setName("Croissant de chocolate");
        product.setBasePrice(BASE_PRICE);
        product.setActive(true);

        DailyMenuItem item = new DailyMenuItem();
        item.setProduct(product);
        item.setStockLimit(20);
        item.setPriceOverride(priceOverride == null ? null : new BigDecimal(priceOverride));

        when(menuItemRepo.findByMenuDayIdAndProductId(7L, 10L)).thenReturn(Optional.of(item));
    }

    /**
     * JPA no corre @PrePersist con el repo mockeado, así que el test simula
     * lo que haría la base: asignar el publicId al guardar.
     */
    private void givenOrderSavedWithPublicId() {
        when(orderRepo.save(any(Order.class))).thenAnswer(invocation -> {
            Order order = invocation.getArgument(0);
            if (order.getPublicId() == null) {
                order.setPublicId(UUID.randomUUID());
            }
            return order;
        });
    }

    /* ---------- 1. el body no puede transportar precios ---------- */

    @Test
    void elRequestNoTieneCamposDePrecio() {
        Set<String> campos = Arrays.stream(CreateOrderRequest.class.getRecordComponents())
                .map(RecordComponent::getName)
                .collect(java.util.stream.Collectors.toSet());

        for (String prohibido : List.of("price", "total", "subtotal", "unitPrice", "amount")) {
            assertFalse(campos.contains(prohibido),
                    "CreateOrderRequest no debe tener el campo '" + prohibido + "': " + campos);
        }
        assertTrue(campos.contains("slotId") && campos.contains("items"), campos.toString());
    }

    @Test
    void laSerializacionDelRequestNoIncluyePrecios() throws Exception {
        String json = mapper.writeValueAsString(request(1L, 2));

        assertFalse(json.contains("price"), json);
        assertFalse(json.contains("total"), json);
        assertFalse(json.contains("subtotal"), json);
        assertFalse(json.contains("unitPrice"), json);
        // snake_case del contrato, no camelCase.
        assertFalse(json.contains("slotId"), json);
        assertTrue(json.contains("\"slot_id\""), json);
    }

    /* ---------- 2. el total sale de la BD, no del payload ---------- */

    @Test
    void totalUsaPriceOverrideCuandoElDiaLoTiene() {
        givenCustomerAndSlot();
        givenMenuWith("25.00");   // base_price sigue siendo 35.00
        givenOrderSavedWithPublicId();

        OrderResponse response = service.createOrder(request(1L, 3), null);

        // 25.00 (price_override) x 3 = 75.00, no 35.00 x 3 = 105.00.
        assertEquals(0, response.total().compareTo(new BigDecimal("75.00")),
                "manda price_override, no base_price: " + response.total());
    }

    @Test
    void totalUsaBasePriceCuandoNoHayOverride() {
        givenCustomerAndSlot();
        givenMenuWith(null);
        givenOrderSavedWithPublicId();

        OrderResponse response = service.createOrder(request(1L, 2), null);

        assertEquals(0, response.total().compareTo(new BigDecimal("70.00")),
                "sin override manda base_price: " + response.total());
    }

    @Test
    void precioAlteradoEnElBodyNoCambiaElTotal() throws Exception {
        // Un cliente malicioso (o un front desactualizado) manda precios:
        // el mapper de Spring los ignora porque el record no los tiene.
        String json = """
                {
                  "slot_id": 1,
                  "customer_email": "cliente@ejemplo.com",
                  "price": 1,
                  "total": 9999,
                  "items": [ { "product_id": 10, "quantity": 3 } ]
                }
                """;

        CreateOrderRequest request;
        try {
            request = mapper.readValue(json, CreateOrderRequest.class);
        } catch (Exception desconocido) {
            // Si el mapper ni siquiera acepta el campo extra, el precio tampoco
            // llega al servicio: se comporta igual para el contrato.
            request = new CreateOrderRequest(1L, null, null, null,
                    "cliente@ejemplo.com",
                    List.of(new CreateOrderRequest.OrderItemRequest(10L, 3)));
        }

        givenCustomerAndSlot();
        givenMenuWith("25.00");
        givenOrderSavedWithPublicId();

        OrderResponse response = service.createOrder(request, null);

        assertEquals(0, response.total().compareTo(new BigDecimal("75.00")),
                "el total lo fija el servidor: " + response.total());
    }

    /* ---------- 3. el total de la respuesta == el total guardado ---------- */

    @Test
    void totalDeLaRespuestaEsElMismoQueElGuardadoEnLaBase() {
        givenCustomerAndSlot();
        givenMenuWith("25.00");
        givenOrderSavedWithPublicId();

        OrderResponse response = service.createOrder(request(1L, 3), null);

        ArgumentCaptor<Order> captor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepo).save(captor.capture());
        Order guardado = captor.getValue();

        assertNotNull(response.orderPublicId(), "la confirmación trae el public_id");
        assertEquals(response.orderPublicId(), guardado.getPublicId());
        assertEquals(0, response.total().compareTo(guardado.getTotal()),
                "response.total=" + response.total() + " != orders.total=" + guardado.getTotal());
        assertEquals("PENDING", response.status());
        assertEquals(LocalTime.of(14, 0), response.pickupTime());

        // Y el total guardado es el que salió del precio del día, no otro.
        assertEquals(0, guardado.getTotal().compareTo(new BigDecimal("75.00")),
                guardado.getTotal().toString());
    }
}
