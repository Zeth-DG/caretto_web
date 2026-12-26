package com.caretto.app.admin;

import com.caretto.app.auth.Role;
import com.caretto.app.auth.User;
import com.caretto.app.auth.UserRepository;
import com.caretto.app.menu.DailyMenuItem;
import com.caretto.app.menu.DailyMenuItemRepository;
import com.caretto.app.menu.MenuDay;
import com.caretto.app.menu.MenuDayRepository;
import com.caretto.app.menu.Product;
import com.caretto.app.menu.ProductRepository;
import com.caretto.app.orders.Order;
import com.caretto.app.orders.OrderRepository;
import com.caretto.app.orders.OrderStatus;
import com.caretto.app.security.JwtService;
import com.caretto.app.slots.PickupSlot;
import com.caretto.app.slots.PickupSlotRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Bloque 2 (E3/E5): endpoints /api/v1/admin/** contra H2 con las mismas
 * migraciones que Neon, autenticados con JWT de admin real.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AdminIntegrationTest {

    private static final String ADMIN_EMAIL = "admin@caretto.com";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private UserRepository userRepo;

    @Autowired
    private PickupSlotRepository slotRepo;

    @Autowired
    private OrderRepository orderRepo;

    @Autowired
    private MenuDayRepository menuDayRepo;

    @Autowired
    private DailyMenuItemRepository menuItemRepo;

    @Autowired
    private ProductRepository productRepo;

    @Autowired
    private Clock clock;

    private final ObjectMapper mapper = new ObjectMapper();

    /* ---------- helpers ---------- */

    private JsonNode json(MvcResult result) throws Exception {
        return mapper.readTree(result.getResponse().getContentAsString());
    }

    private String adminToken() {
        User admin = userRepo.findByEmailIgnoreCase(ADMIN_EMAIL).orElseThrow();
        return jwtService.issue(admin);
    }

    private String customerToken() {
        User user = newCustomer("cliente-" + UUID.randomUUID() + "@ejemplo.com");
        return jwtService.issue(user);
    }

    private User newCustomer(String email) {
        User user = new User();
        user.setEmail(email);
        user.setRol(Role.CUSTOMER);
        return userRepo.save(user);
    }

    private PickupSlot newSlot(LocalDate date, LocalTime time, int capacity,
                               int booked, boolean blocked) {
        PickupSlot slot = new PickupSlot();
        slot.setSlotDate(date);
        slot.setSlotTime(time);
        slot.setCapacity(capacity);
        slot.setBookedCount(booked);
        slot.setBlocked(blocked);
        return slotRepo.save(slot);
    }

    private Order newOrder(User user, PickupSlot slot, OrderStatus status,
                           String total, Instant createdAt) {
        Order order = new Order();
        order.setUser(user);
        order.setSlot(slot);
        order.setStatus(status);
        order.setTotal(new BigDecimal(total));
        order.setCustomerEmail(user.getEmail());
        order.setCreatedAt(createdAt);
        return orderRepo.save(order);
    }

    private static String adminAuth(String token) {
        return "Bearer " + token;
    }

    private List<Product> seededProducts() {
        return productRepo.findAll().stream()
                .sorted(Comparator.comparing(Product::getId))
                .toList();
    }

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    /* ================================================================
     * GET /api/v1/admin/orders
     * ================================================================ */

    @Test
    void listarPedidosFiltraPorFechaYEstadoYPagina() throws Exception {
        LocalDate date = today().plusDays(30);
        PickupSlot slot = newSlot(date, LocalTime.of(12, 0), 10, 2, false);
        PickupSlot otherDaySlot = newSlot(date.plusDays(1), LocalTime.of(12, 0), 10, 1, false);
        User userA = newCustomer("ana-" + UUID.randomUUID() + "@ejemplo.com");
        User userB = newCustomer("beto-" + UUID.randomUUID() + "@ejemplo.com");
        User userC = newCustomer("carla-" + UUID.randomUUID() + "@ejemplo.com");

        Order orderA = newOrder(userA, slot, OrderStatus.PENDING, "100.00",
                Instant.parse("2026-12-01T10:00:00Z"));
        Order orderB = newOrder(userB, slot, OrderStatus.READY, "200.00",
                Instant.parse("2026-12-01T11:00:00Z"));
        newOrder(userC, otherDaySlot, OrderStatus.PENDING, "300.00",
                Instant.parse("2026-12-01T12:00:00Z"));

        // Filtro por fecha + estado y paginacion (page_size=1).
        MvcResult result = mockMvc.perform(get("/api/v1/admin/orders")
                        .param("date", date.toString())
                        .param("status", "PENDING")
                        .param("page", "1")
                        .param("page_size", "1")
                        .header("Authorization", adminAuth(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.page_size").value(1))
                .andExpect(jsonPath("$.total_items").value(1))
                .andExpect(jsonPath("$.total_pages").value(1))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].order_public_id")
                        .value(orderA.getPublicId().toString()))
                .andExpect(jsonPath("$.items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.items[0].total").value(100.0))
                .andExpect(jsonPath("$.items[0].customer.public_id")
                        .value(userA.getPublicId().toString()))
                .andExpect(jsonPath("$.items[0].customer.email").value(userA.getEmail()))
                .andExpect(jsonPath("$.items[0].slot.slot_id").value(slot.getId()))
                .andExpect(jsonPath("$.items[0].slot.date").value(date.toString()))
                .andReturn();

        JsonNode body = json(result);
        String createdAt = body.get("items").get(0).get("created_at").asText();
        assertTrue(createdAt.endsWith("-06:00"), createdAt);
        String time = body.get("items").get(0).get("slot").get("time").asText();
        assertTrue(time.startsWith("12:00"), time);

        // Solo filtro por fecha: 2 pedidos (orderB mas reciente primero).
        mockMvc.perform(get("/api/v1/admin/orders")
                        .param("date", date.toString())
                        .header("Authorization", adminAuth(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_items").value(2))
                .andExpect(jsonPath("$.total_pages").value(1))
                .andExpect(jsonPath("$.items[0].order_public_id")
                        .value(orderB.getPublicId().toString()))
                .andExpect(jsonPath("$.items[1].order_public_id")
                        .value(orderA.getPublicId().toString()));

        // Pagina 2 con page_size=1 trae el pedido mas antiguo.
        mockMvc.perform(get("/api/v1/admin/orders")
                        .param("date", date.toString())
                        .param("page", "2")
                        .param("page_size", "1")
                        .header("Authorization", adminAuth(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.total_items").value(2))
                .andExpect(jsonPath("$.total_pages").value(2))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].order_public_id")
                        .value(orderA.getPublicId().toString()));

        // Solo filtro por estado: PENDING (orderA + orderC).
        mockMvc.perform(get("/api/v1/admin/orders")
                        .param("status", "PENDING")
                        .header("Authorization", adminAuth(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_items").value(2));
    }

    @Test
    void listarPedidosValidaFechaEstadoYPaginacion() throws Exception {
        String token = adminToken();

        mockMvc.perform(get("/api/v1/admin/orders")
                        .param("date", "no-es-fecha")
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATE"));

        mockMvc.perform(get("/api/v1/admin/orders")
                        .param("status", "VOLANDO")
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(get("/api/v1/admin/orders")
                        .param("page", "0")
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(get("/api/v1/admin/orders")
                        .param("page_size", "101")
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(get("/api/v1/admin/orders")
                        .param("page", "abc")
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void listarPedidosRequiereAdmin() throws Exception {
        mockMvc.perform(get("/api/v1/admin/orders"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/api/v1/admin/orders")
                        .header("Authorization", adminAuth(customerToken())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    /* ================================================================
     * PATCH /api/v1/admin/orders/{publicId}/status
     * ================================================================ */

    @Test
    void actualizarEstadoConTransicionesValidas() throws Exception {
        LocalDate date = today().plusDays(31);
        PickupSlot slot = newSlot(date, LocalTime.of(14, 0), 10, 1, false);
        User user = newCustomer("flujo-" + UUID.randomUUID() + "@ejemplo.com");
        Order order = newOrder(user, slot, OrderStatus.PENDING, "80.00", Instant.now());
        String path = "/api/v1/admin/orders/" + order.getPublicId() + "/status";

        for (String next : List.of("PREPARING", "READY", "PAID", "DELIVERED")) {
            mockMvc.perform(patch(path)
                            .header("Authorization", adminAuth(adminToken()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"status\":\"" + next + "\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.message").value("Estado actualizado"));

            Order reloaded = orderRepo.findById(order.getId()).orElseThrow();
            assertEquals(OrderStatus.valueOf(next), reloaded.getStatus());
        }

        // DELIVERED es final.
        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(adminToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CANCELLED\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_STATUS_TRANSITION"));
    }

    @Test
    void cancelarPedidoLiberaCupoDelSlot() throws Exception {
        LocalDate date = today().plusDays(32);
        PickupSlot slot = newSlot(date, LocalTime.of(14, 0), 10, 2, false);
        User user = newCustomer("cancel-" + UUID.randomUUID() + "@ejemplo.com");
        Order order = newOrder(user, slot, OrderStatus.PENDING, "80.00", Instant.now());

        mockMvc.perform(patch("/api/v1/admin/orders/" + order.getPublicId() + "/status")
                        .header("Authorization", adminAuth(adminToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CANCELLED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Estado actualizado"));

        assertEquals(OrderStatus.CANCELLED,
                orderRepo.findById(order.getId()).orElseThrow().getStatus());
        assertEquals(1, slotRepo.findById(slot.getId()).orElseThrow().getBookedCount());
    }

    @Test
    void transicionInvalidaDevuelve400InvalidStatusTransition() throws Exception {
        LocalDate date = today().plusDays(33);
        PickupSlot slot = newSlot(date, LocalTime.of(14, 0), 10, 1, false);
        User user = newCustomer("invalida-" + UUID.randomUUID() + "@ejemplo.com");
        Order order = newOrder(user, slot, OrderStatus.PENDING, "80.00", Instant.now());

        mockMvc.perform(patch("/api/v1/admin/orders/" + order.getPublicId() + "/status")
                        .header("Authorization", adminAuth(adminToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"READY\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_STATUS_TRANSITION"));

        assertEquals(OrderStatus.PENDING,
                orderRepo.findById(order.getId()).orElseThrow().getStatus());
    }

    @Test
    void actualizarEstadoValidaPedidoUuidYBody() throws Exception {
        String token = adminToken();
        LocalDate date = today().plusDays(34);
        PickupSlot slot = newSlot(date, LocalTime.of(14, 0), 10, 0, false);
        User user = newCustomer("body-" + UUID.randomUUID() + "@ejemplo.com");
        Order order = newOrder(user, slot, OrderStatus.PENDING, "80.00", Instant.now());

        // UUID inexistente -> 404 ORDER_NOT_FOUND.
        mockMvc.perform(patch("/api/v1/admin/orders/" + UUID.randomUUID() + "/status")
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"PREPARING\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ORDER_NOT_FOUND"));

        // UUID mal formado -> 400 VALIDATION_ERROR (no 500).
        mockMvc.perform(patch("/api/v1/admin/orders/no-es-uuid/status")
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"PREPARING\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        String path = "/api/v1/admin/orders/" + order.getPublicId() + "/status";

        // Sin status -> 400 VALIDATION_ERROR.
        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Status inexistente -> 400 VALIDATION_ERROR.
        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"VOLANDO\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Body que no es JSON -> 400 VALIDATION_ERROR.
        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("no-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void actualizarEstadoRequiereAdmin() throws Exception {
        LocalDate date = today().plusDays(35);
        PickupSlot slot = newSlot(date, LocalTime.of(14, 0), 10, 0, false);
        User user = newCustomer("authz-" + UUID.randomUUID() + "@ejemplo.com");
        Order order = newOrder(user, slot, OrderStatus.PENDING, "80.00", Instant.now());
        String path = "/api/v1/admin/orders/" + order.getPublicId() + "/status";

        mockMvc.perform(patch(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"PREPARING\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(customerToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"PREPARING\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        assertEquals(OrderStatus.PENDING,
                orderRepo.findById(order.getId()).orElseThrow().getStatus());
    }

    /* ================================================================
     * GET/PUT /api/v1/admin/menu/{date}
     * ================================================================ */

    @Test
    void getMenuDeHoyDevuelveElMenuDelSeed() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/admin/menu/" + today())
                        .header("Authorization", adminAuth(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.menu_day_id").isNumber())
                .andExpect(jsonPath("$.date").value(today().toString()))
                .andExpect(jsonPath("$.is_published").value(true))
                .andExpect(jsonPath("$.items.length()").value(4))
                .andReturn();

        JsonNode item = json(result).get("items").get(0);
        assertTrue(item.has("product_id"));
        assertTrue(item.has("name"));
        assertTrue(item.has("base_price"));
        assertTrue(item.has("stock_limit"));
        assertTrue(item.has("price_override"));
        assertFalse(item.has("productId"));
    }

    @Test
    void getMenuValidaFechaEInexistente() throws Exception {
        String token = adminToken();

        mockMvc.perform(get("/api/v1/admin/menu/no-es-fecha")
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATE"));

        mockMvc.perform(get("/api/v1/admin/menu/" + today().plusDays(60))
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("MENU_NOT_FOUND"));
    }

    @Test
    void putMenuCreaReemplazaYEseldempotente() throws Exception {
        String token = adminToken();
        LocalDate date = today().plusDays(41);
        List<Product> products = seededProducts();
        Product first = products.get(0);
        Product second = products.get(1);

        String body = """
                {
                  "is_published": true,
                  "items": [
                    {"product_id": %d, "stock_limit": 5, "price_override": null},
                    {"product_id": %d, "stock_limit": 7, "price_override": 38.50}
                  ]
                }
                """.formatted(first.getId(), second.getId());

        MvcResult created = mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.date").value(date.toString()))
                .andExpect(jsonPath("$.is_published").value(true))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andReturn();

        Long menuDayId = json(created).get("menu_day_id").asLong();
        assertTrue(menuDayId > 0);

        // GET devuelve lo mismo que el PUT.
        mockMvc.perform(get("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.menu_day_id").value(menuDayId))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[?(@.product_id == " + second.getId()
                        + ")].stock_limit").value(7))
                .andExpect(jsonPath("$.items[?(@.product_id == " + second.getId()
                        + ")].price_override").value(38.5));

        // Repetir el mismo PUT es idempotente: sigue habiendo 2 items.
        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2));
        assertEquals(2, menuItemRepo.findByMenuDayId(menuDayId).size());

        // Reemplazo con otro item: sustituye por completo.
        String replacement = """
                {
                  "is_published": false,
                  "items": [
                    {"product_id": %d, "stock_limit": 9, "price_override": null}
                  ]
                }
                """.formatted(first.getId());
        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(replacement))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.menu_day_id").value(menuDayId))
                .andExpect(jsonPath("$.is_published").value(false))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].product_id").value(first.getId()))
                .andExpect(jsonPath("$.items[0].stock_limit").value(9));
        assertEquals(1, menuItemRepo.findByMenuDayId(menuDayId).size());
    }

    @Test
    void putMenuReemplazaElMenuDelSeedDeHoy() throws Exception {
        String token = adminToken();
        LocalDate date = today();
        MenuDay before = menuDayRepo.findByMenuDate(date).orElseThrow();
        assertEquals(4, menuItemRepo.findByMenuDayId(before.getId()).size());

        Product product = seededProducts().get(0);
        String body = """
                {
                  "is_published": true,
                  "items": [
                    {"product_id": %d, "stock_limit": 3, "price_override": null}
                  ]
                }
                """.formatted(product.getId());

        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.menu_day_id").value(before.getId()))
                .andExpect(jsonPath("$.items.length()").value(1));

        // No duplica menu_days ni daily_menu_items (UNIQUE menu_day/product).
        List<DailyMenuItem> items = menuItemRepo.findByMenuDayId(before.getId());
        assertEquals(1, items.size());
        assertEquals(3, items.get(0).getStockLimit());
    }

    @Test
    void putMenuValidaProductosDuplicadosInexistentesYBody() throws Exception {
        String token = adminToken();
        LocalDate date = today().plusDays(42);
        Product product = seededProducts().get(0);

        // Producto duplicado -> 400 DUPLICATE_PRODUCT.
        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"is_published":true,"items":[
                                  {"product_id":%d,"stock_limit":1},
                                  {"product_id":%d,"stock_limit":2}
                                ]}
                                """.formatted(product.getId(), product.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DUPLICATE_PRODUCT"));

        // Producto inexistente -> 400 PRODUCT_NOT_FOUND.
        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"is_published":true,"items":[
                                  {"product_id":999999,"stock_limit":1}
                                ]}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_NOT_FOUND"));

        // stock_limit negativo -> 400 VALIDATION_ERROR.
        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"is_published":true,"items":[
                                  {"product_id":%d,"stock_limit":-1}
                                ]}
                                """.formatted(product.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // price_override 0 -> 400 VALIDATION_ERROR.
        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"is_published":true,"items":[
                                  {"product_id":%d,"stock_limit":1,"price_override":0}
                                ]}
                                """.formatted(product.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Falta is_published -> 400 VALIDATION_ERROR.
        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"items":[{"product_id":%d,"stock_limit":1}]}
                                """.formatted(product.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Falta items -> 400 VALIDATION_ERROR.
        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"is_published\":true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Fecha mal formada -> 400 INVALID_DATE.
        mockMvc.perform(put("/api/v1/admin/menu/no-es-fecha")
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"is_published\":true,\"items\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATE"));
    }

    @Test
    void menuAdminRequiereAdmin() throws Exception {
        String date = today().plusDays(43).toString();

        mockMvc.perform(get("/api/v1/admin/menu/" + date))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/api/v1/admin/menu/" + date)
                        .header("Authorization", adminAuth(customerToken())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        mockMvc.perform(put("/api/v1/admin/menu/" + date)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"is_published\":false,\"items\":[]}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    /* ================================================================
     * GET/PATCH /api/v1/admin/pickup-slots
     * ================================================================ */

    @Test
    void listarSlotsIncluyeBloqueadosYOrdenaPorHora() throws Exception {
        LocalDate date = today().plusDays(44);
        PickupSlot afternoon = newSlot(date, LocalTime.of(14, 0), 8, 2, false);
        PickupSlot morning = newSlot(date, LocalTime.of(12, 0), 10, 0, true);

        MvcResult result = mockMvc.perform(get("/api/v1/admin/pickup-slots")
                        .param("date", date.toString())
                        .header("Authorization", adminAuth(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].slot_id").value(morning.getId()))
                .andExpect(jsonPath("$[0].max_capacity").value(10))
                .andExpect(jsonPath("$[0].current_orders").value(0))
                .andExpect(jsonPath("$[0].is_blocked").value(true))
                .andExpect(jsonPath("$[1].slot_id").value(afternoon.getId()))
                .andExpect(jsonPath("$[1].max_capacity").value(8))
                .andExpect(jsonPath("$[1].current_orders").value(2))
                .andExpect(jsonPath("$[1].is_blocked").value(false))
                .andReturn();

        JsonNode first = json(result).get(0);
        assertTrue(first.get("time").asText().startsWith("12:00"));
        assertFalse(first.has("date"));
    }

    @Test
    void listarSlotsValidaFechaYRequiereAdmin() throws Exception {
        String token = adminToken();

        mockMvc.perform(get("/api/v1/admin/pickup-slots")
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATE"));

        mockMvc.perform(get("/api/v1/admin/pickup-slots")
                        .param("date", "no-es-fecha")
                        .header("Authorization", adminAuth(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATE"));

        mockMvc.perform(get("/api/v1/admin/pickup-slots")
                        .param("date", today().toString()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/api/v1/admin/pickup-slots")
                        .param("date", today().toString())
                        .header("Authorization", adminAuth(customerToken())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void patchSlotActualizaCapacidadYBloqueo() throws Exception {
        LocalDate date = today().plusDays(45);
        PickupSlot slot = newSlot(date, LocalTime.of(14, 0), 10, 3, false);
        String token = adminToken();

        mockMvc.perform(patch("/api/v1/admin/pickup-slots/" + slot.getId())
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"max_capacity\":8,\"is_blocked\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slot_id").value(slot.getId()))
                .andExpect(jsonPath("$.max_capacity").value(8))
                .andExpect(jsonPath("$.current_orders").value(3))
                .andExpect(jsonPath("$.is_blocked").value(true));

        PickupSlot reloaded = slotRepo.findById(slot.getId()).orElseThrow();
        assertEquals(8, reloaded.getCapacity());
        assertTrue(reloaded.isBlocked());

        // Capacidad igual a current_orders se permite.
        mockMvc.perform(patch("/api/v1/admin/pickup-slots/" + slot.getId())
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"max_capacity\":3}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.max_capacity").value(3));

        // Solo bloqueo: conserva la capacidad.
        mockMvc.perform(patch("/api/v1/admin/pickup-slots/" + slot.getId())
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"is_blocked\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.max_capacity").value(3))
                .andExpect(jsonPath("$.is_blocked").value(false));
    }

    @Test
    void patchSlotValidaCapacidadBodyEId() throws Exception {
        LocalDate date = today().plusDays(46);
        PickupSlot slot = newSlot(date, LocalTime.of(14, 0), 10, 5, false);
        String token = adminToken();
        String path = "/api/v1/admin/pickup-slots/" + slot.getId();

        // Capacidad menor que current_orders -> 400 CAPACITY_BELOW_CURRENT.
        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"max_capacity\":4}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CAPACITY_BELOW_CURRENT"));
        assertEquals(10, slotRepo.findById(slot.getId()).orElseThrow().getCapacity());

        // Body vacio -> 400 VALIDATION_ERROR.
        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Capacidad negativa -> 400 VALIDATION_ERROR.
        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"max_capacity\":-1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Slot inexistente -> 404 SLOT_NOT_FOUND.
        mockMvc.perform(patch("/api/v1/admin/pickup-slots/999999")
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"is_blocked\":true}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SLOT_NOT_FOUND"));

        // slot_id no numerico -> 400 VALIDATION_ERROR (no 500).
        mockMvc.perform(patch("/api/v1/admin/pickup-slots/abc")
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"is_blocked\":true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Body que no es JSON -> 400 VALIDATION_ERROR.
        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("no-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void patchSlotRequiereAdmin() throws Exception {
        LocalDate date = today().plusDays(47);
        PickupSlot slot = newSlot(date, LocalTime.of(14, 0), 10, 0, false);
        String path = "/api/v1/admin/pickup-slots/" + slot.getId();

        mockMvc.perform(patch(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"is_blocked\":true}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(patch(path)
                        .header("Authorization", adminAuth(customerToken()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"is_blocked\":true}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        PickupSlot reloaded = slotRepo.findById(slot.getId()).orElseThrow();
        assertNotNull(reloaded);
        assertFalse(reloaded.isBlocked());
    }
}
