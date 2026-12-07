# Guía Día 2 — Auth + modelo

> Base: Día 1 cerrado (Neon + perfiles + Flyway V1/V2 aplicadas en el branch `dev`).
> Esta guía cubre las tareas del **Día 2** del desglose JIRA.

## Tareas y dueños

| ID | Tarea | Owner | Criterio |
|---|---|---|---|
| D2-Z1 | Entidades JPA, enums y repositorios de las 8 tablas | Zeth | Modelo soporta el flujo P0 |
| D2-Z2 | Seed demo (admin, productos, menú de hoy, franjas) | Zeth | Datos demo cargan sin error |
| D2-V1 | Login admin con BCrypt + Spring Security | Vanya | Admin válido entra; inválido falla |
| D2-V2 | `/auth/me`, `/auth/logout`, proteger `/admin/**` | Vanya | No admin recibe 401/403 |
| D2-A1 | Prueba manual login admin (ok/error) | Ale | Evidencia en Jira |
| D2-L1/L2 | Integrar login admin en front | Lau | Panel abre solo con login válido |

## Orden recomendado

1. **Zeth:** migración V3 (snapshot de `product_name`) → entidades/repos → seed V4.
2. **Vanya:** puede avanzar en paralelo con `SecurityConfig`, pero necesita `User` y `UserRepository` de Zeth para el login.
3. **Ale/Lau:** esperan a que Vanya tenga el endpoint de login funcionando.

---

# Parte A — Zeth: D2-Z1 (modelo)

## A.1 Migración complementaria V3

La guía E1-07 pide que `order_items` guarde **snapshot del nombre y precio** del producto. El precio ya está (`unit_price`), pero falta el nombre. Como V1 ya está aplicada, se agrega con una migración nueva.

Crea:

```
backend/app/src/main/resources/db/migration/V3__add_order_items_product_name.sql
```

```sql
-- V3: snapshot del nombre del producto en el detalle del pedido
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS product_name VARCHAR(150) NOT NULL DEFAULT '';

-- Opcional cuando ya no existan filas viejas:
-- ALTER TABLE order_items ALTER COLUMN product_name DROP DEFAULT;
```

> No edites V1 ni V2. Regla: migración aplicada = inmutable.

## A.2 Estructura de paquetes

Usa los paquetes que ya existen (puedes crear `slots`):

```
com.caretto.app
├── auth
│   ├── Role.java
│   ├── User.java
│   ├── AuthOtpCode.java
│   ├── UserRepository.java
│   └── AuthOtpCodeRepository.java
├── menu
│   ├── Product.java
│   ├── MenuDay.java
│   ├── DailyMenuItem.java
│   ├── ProductRepository.java
│   ├── MenuDayRepository.java
│   └── DailyMenuItemRepository.java
├── slots
│   ├── PickupSlot.java
│   └── PickupSlotRepository.java
└── orders
    ├── Order.java
    ├── OrderItem.java
    ├── OrderStatus.java
    ├── OrderRepository.java
    └── OrderItemRepository.java
```

## A.3 Enums

### `auth/Role.java`

```java
package com.caretto.app.auth;

public enum Role {
    CUSTOMER,
    ADMIN
}
```

### `orders/OrderStatus.java`

Según `docs/api-design.md`:

```java
package com.caretto.app.orders;

public enum OrderStatus {
    PENDING,
    PREPARING,
    READY,
    PAID,
    DELIVERED,
    CANCELLED
}
```

## A.4 Entidades JPA

> Usamos Lombok `@Getter/@Setter` y **no** `@Data` en entidades (evita `equals/hashCode` con asociaciones lazy).

### `auth/User.java`

```java
package com.caretto.app.auth;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "public_id", nullable = false, unique = true, updatable = false)
    private UUID publicId;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "password_hash", length = 255)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role rol = Role.CUSTOMER;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String preferences;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (publicId == null) publicId = UUID.randomUUID();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }
}
```

> `public_id` se genera en `@PrePersist`. No basta con el `DEFAULT` de la BD: Hibernate incluye la columna en el INSERT y mandaría `NULL` si no la seteas.

### `auth/AuthOtpCode.java`

```java
package com.caretto.app.auth;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "auth_otp_codes")
@Getter
@Setter
@NoArgsConstructor
public class AuthOtpCode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 6)
    private String code;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "is_used", nullable = false)
    private boolean used = false;
}
```

> Para Día 4 (OTP con hash) habrá que ampliar `code` o agregar `code_hash VARCHAR(255)` en una migración nueva.

### `menu/Product.java`

```java
package com.caretto.app.menu;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;

@Entity
@Table(name = "products")
@Getter
@Setter
@NoArgsConstructor
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(columnDefinition = "text")
    private String description;

    @Column(name = "base_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal basePrice;

    @Column(name = "image_url", length = 512)
    private String imageUrl;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String attributes;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
```

### `menu/MenuDay.java`

```java
package com.caretto.app.menu;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "menu_days")
@Getter
@Setter
@NoArgsConstructor
public class MenuDay {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "menu_date", nullable = false, unique = true)
    private LocalDate menuDate;

    @Column(name = "is_published", nullable = false)
    private boolean published = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }
}
```

### `menu/DailyMenuItem.java`

```java
package com.caretto.app.menu;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Table(name = "daily_menu_items")
@Getter
@Setter
@NoArgsConstructor
public class DailyMenuItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "menu_day_id", nullable = false)
    private MenuDay menuDay;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(name = "stock_limit", nullable = false)
    private Integer stockLimit = 0;

    @Column(name = "price_override", precision = 10, scale = 2)
    private BigDecimal priceOverride;
}
```

### `slots/PickupSlot.java`

```java
package com.caretto.app.slots;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalTime;

@Entity
@Table(name = "pickup_slots")
@Getter
@Setter
@NoArgsConstructor
public class PickupSlot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "slot_date", nullable = false)
    private LocalDate slotDate;

    @Column(name = "slot_time", nullable = false)
    private LocalTime slotTime;

    @Column(name = "max_capacity", nullable = false)
    private Integer maxCapacity;

    @Column(name = "current_orders", nullable = false)
    private Integer currentOrders = 0;

    @Column(name = "is_blocked", nullable = false)
    private boolean blocked = false;
}
```

### `orders/Order.java`

```java
package com.caretto.app.orders;

import com.caretto.app.auth.User;
import com.caretto.app.slots.PickupSlot;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "orders")
@Getter
@Setter
@NoArgsConstructor
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "public_id", nullable = false, unique = true, updatable = false)
    private UUID publicId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "slot_id", nullable = false)
    private PickupSlot slot;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private OrderStatus status = OrderStatus.PENDING;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal total;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (publicId == null) publicId = UUID.randomUUID();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }
}
```

### `orders/OrderItem.java`

```java
package com.caretto.app.orders;

import com.caretto.app.menu.Product;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Table(name = "order_items")
@Getter
@Setter
@NoArgsConstructor
public class OrderItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    // Snapshot del nombre al momento de la compra
    @Column(name = "product_name", nullable = false, length = 150)
    private String productName;

    @Column(nullable = false)
    private Integer quantity;

    @Column(name = "unit_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal unitPrice;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal subtotal;
}
```

## A.5 Repositorios

### `auth/UserRepository.java`

```java
package com.caretto.app.auth;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmailIgnoreCase(String email);
    Optional<User> findByPublicId(UUID publicId);
    boolean existsByEmailIgnoreCase(String email);
}
```

### `auth/AuthOtpCodeRepository.java`

```java
package com.caretto.app.auth;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AuthOtpCodeRepository extends JpaRepository<AuthOtpCode, Long> {
    Optional<AuthOtpCode> findTopByUserIdAndUsedFalseOrderByExpiresAtDesc(Long userId);
}
```

### `menu/ProductRepository.java`

```java
package com.caretto.app.menu;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProductRepository extends JpaRepository<Product, Long> {
    List<Product> findByActiveTrue();
    boolean existsByName(String name);
}
```

### `menu/MenuDayRepository.java`

```java
package com.caretto.app.menu;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Optional;

public interface MenuDayRepository extends JpaRepository<MenuDay, Long> {
    Optional<MenuDay> findByMenuDate(LocalDate menuDate);
    Optional<MenuDay> findByMenuDateAndPublishedTrue(LocalDate menuDate);
}
```

### `menu/DailyMenuItemRepository.java`

```java
package com.caretto.app.menu;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DailyMenuItemRepository extends JpaRepository<DailyMenuItem, Long> {
    List<DailyMenuItem> findByMenuDayId(Long menuDayId);
}
```

### `slots/PickupSlotRepository.java`

```java
package com.caretto.app.slots;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface PickupSlotRepository extends JpaRepository<PickupSlot, Long> {
    List<PickupSlot> findBySlotDateAndBlockedFalseOrderBySlotTime(LocalDate slotDate);
    List<PickupSlot> findBySlotDateOrderBySlotTime(LocalDate slotDate);
}
```

### `orders/OrderRepository.java`

```java
package com.caretto.app.orders;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderRepository extends JpaRepository<Order, Long> {
    List<Order> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<Order> findByPublicId(UUID publicId);
    List<Order> findByStatusOrderByCreatedAtAsc(OrderStatus status);
}
```

### `orders/OrderItemRepository.java`

```java
package com.caretto.app.orders;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {
    List<OrderItem> findByOrderId(Long orderId);
}
```

## A.6 Validar el modelo

1. Corre la app (Run Configuration `AppApplication (dev)`).
2. Debe seguir arrancando con `ddl-auto: validate`.
3. Si falla con `Schema-validation: missing column/table`, revisa:
   - Nombre de columna (`@Column(name = ...)`).
   - Tipo: `Instant` ↔ `timestamptz`, `LocalDate` ↔ `date`, `LocalTime` ↔ `time`, `BigDecimal` ↔ `numeric`.
   - JSONB: `@JdbcTypeCode(SqlTypes.JSON)`.

## A.7 Buenas prácticas

- No serialices entidades directamente en los controllers; usa DTOs (evita lazy loading y filtrar `password_hash`).
- Relaciones `@ManyToOne` siempre `FetchType.LAZY`.
- No uses `@Data` en entidades.
- Para consultas por email usa `IgnoreCase`.
- Mantén los enums como `@Enumerated(EnumType.STRING)`.

---

# Parte B — Zeth: D2-Z2 (seed demo)

## B.1 Migración de seed

Crea:

```
backend/app/src/main/resources/db/migration/V4__seed_demo.sql
```

```sql
-- V4: datos demo para pruebas locales
-- Credenciales demo: admin@caretto.com / Admin123!
-- Las fechas se calculan en horario de Ciudad de Mexico (America/Mexico_City),
-- no con CURRENT_DATE, porque la sesion de PostgreSQL en Neon corre en UTC.

INSERT INTO users (public_id, email, password_hash, rol)
VALUES (
    gen_random_uuid(),
    'admin@caretto.com',
    '$2a$10$Km3RFyyG6mGcBu7vEr15rOF5HpoNWV9ucG9vmYUwfwEOycuf6NF0.',
    'ADMIN'
)
ON CONFLICT (email) DO NOTHING;

INSERT INTO products (name, description, base_price, is_active)
SELECT v.name, v.description, v.base_price, TRUE
FROM (VALUES
    ('Croissant de chocolate',       'Croissant de mantequilla relleno de chocolate', 35.00),
    ('Nido de manzana con queso',    'Nido de hojaldre con manzana y queso crema',    48.00),
    ('Tarta de frambuesa',           'Tarta de frambuesa con crema pastelera',        55.00),
    ('Tarta de uva',                 'Tarta de uva fresca sobre crema',               55.00)
) AS v(name, description, base_price)
WHERE NOT EXISTS (
    SELECT 1 FROM products p WHERE p.name = v.name
);

INSERT INTO menu_days (menu_date, is_published)
VALUES ((now() AT TIME ZONE 'America/Mexico_City')::date, TRUE)
ON CONFLICT (menu_date) DO UPDATE SET is_published = TRUE;

INSERT INTO daily_menu_items (menu_day_id, product_id, stock_limit)
SELECT md.id, p.id, 20
FROM menu_days md
JOIN products p ON p.name IN (
    'Croissant de chocolate',
    'Nido de manzana con queso',
    'Tarta de frambuesa',
    'Tarta de uva'
)
WHERE md.menu_date = (now() AT TIME ZONE 'America/Mexico_City')::date
ON CONFLICT (menu_day_id, product_id) DO NOTHING;

INSERT INTO pickup_slots (slot_date, slot_time, max_capacity)
VALUES
    ((now() AT TIME ZONE 'America/Mexico_City')::date,     TIME '12:00', 10),
    ((now() AT TIME ZONE 'America/Mexico_City')::date,     TIME '14:00', 10),
    ((now() AT TIME ZONE 'America/Mexico_City')::date + 1, TIME '12:00', 10),
    ((now() AT TIME ZONE 'America/Mexico_City')::date + 1, TIME '14:00', 10)
ON CONFLICT (slot_date, slot_time) DO NOTHING;
```

Notas:

- El hash corresponde a `Admin123!`. **Cambiar en producción.**
- El seed es idempotente: se puede volver a ejecutar sin duplicar.
- Las fechas usan `(now() AT TIME ZONE 'America/Mexico_City')::date` en vez de `CURRENT_DATE`. La sesión de PostgreSQL en Neon corre en `GMT`, así que `CURRENT_DATE` puede devolver el día siguiente entre las 18:00 y las 23:59 de CDMX. `now() AT TIME ZONE 'America/Mexico_City'` convierte el instante a la hora local de CDMX y luego se toma solo la fecha.
- Para "mañana" se suma un día a esa fecha: `(now() AT TIME ZONE 'America/Mexico_City')::date + 1`.
- Esta migración también correría en prod si aplicas todas las migraciones. Para un proyecto escolar está bien; si van a prod real, muevan el seed a un `CommandLineRunner` con `@Profile("dev")`.

## B.2 Verificar el seed

En el SQL Editor de Neon (branch `dev`):

```sql
select email, rol from users;
select name, base_price from products order by name;
select menu_date, is_published from menu_days;
select slot_date, slot_time, max_capacity, is_blocked from pickup_slots order by slot_date, slot_time;
select md.menu_date, p.name, dmi.stock_limit
from daily_menu_items dmi
join menu_days md on md.id = dmi.menu_day_id
join products p on p.id = dmi.product_id
order by p.name;
```

---

# Parte C — Vanya: D2-V1 y D2-V2 (resumen)

> Vanya necesita `User` y `UserRepository` de Zeth. Coordinar antes.

## C.1 Dependencias

Si eligen **JWT con Nimbus** (recomendado en Spring Boot 4):

```groovy
implementation 'org.springframework.boot:spring-boot-starter-oauth2-resource-server'
```

Si prefieren **jjwt**, agregar `jjwt-api`, `jjwt-impl`, `jjwt-jackson` (cuidado con Jackson 2 vs 3).

## C.2 PasswordEncoder + SecurityFilterChain

`config/SecurityConfig.java`:

```java
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable()) // API stateless; documentar la decisión
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(
                    "/api/v1/auth/**",
                    "/api/v1/menu/**",
                    "/api/v1/pickup-slots/**",
                    "/api/v1/health"
                ).permitAll()
                .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated()
            );
        return http.build();
    }
}
```

Si usan JWT, agregar `.oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()))`.

> Importante: `hasRole("ADMIN")` busca la authority `ROLE_ADMIN`. Si el claim del JWT se llama `role`, configuren un `JwtAuthenticationConverter` que lo convierta a `ROLE_<valor>`. El secreto HMAC (`JWT_SECRET`) va por variable de entorno, no en el repo.

## C.3 Login admin

`POST /api/v1/auth/admin/login`

1. Buscar por email: `userRepository.findByEmailIgnoreCase(req.email())`.
2. Validar que `user.getRol() == Role.ADMIN`.
3. Verificar password: `passwordEncoder.matches(req.password(), user.getPasswordHash())`.
4. Si algo falla: `401 INVALID_CREDENTIALS` con mensaje genérico.
5. Generar token JWT con claims: `sub = public_id`, `role = ADMIN`.
6. Responder según contrato:

```json
{
  "token": "...",
  "user": {
    "public_id": "...",
    "email": "admin@caretto.com",
    "role": "ADMIN"
  }
}
```

## C.4 `/auth/me` y `/auth/logout`

- `GET /api/v1/auth/me`: leer el `JwtAuthenticationToken`, buscar por `public_id`, devolver `public_id`, `email`, `role`.
- `POST /api/v1/auth/logout`: como JWT es stateless, responder `204` y que el front borre el token.

## C.5 Tests mínimos

- Login admin válido → `200` + token.
- Password incorrecto → `401 INVALID_CREDENTIALS`.
- Usuario `CUSTOMER` intentando login admin → `401`.
- `GET /api/v1/admin/...` sin token → `401`.
- `GET /api/v1/admin/...` con token `CUSTOMER` → `403`.
- `GET /api/v1/admin/...` con token `ADMIN` → `200` (cuando exista el endpoint).

---

# Parte D — Ale y Lau

- **Ale (D2-A1):** probar login admin con casos ok/error cuando Vanya tenga el endpoint; registrar evidencia en Jira.
- **Lau (D2-L1/L2):** conectar `#login` al endpoint, guardar token, mostrar errores y manejar sesión expirada.

---

# Checklist de cierre del Día 2

- [ ] `V3__add_order_items_product_name.sql` aplicada.
- [ ] Entidades y repositorios compilan.
- [ ] La app arranca con `ddl-auto: validate` sin errores.
- [ ] `V4__seed_demo.sql` aplicada y visible en Neon.
- [ ] Login admin válido funciona (Vanya).
- [ ] Credenciales inválidas fallan con `INVALID_CREDENTIALS`.
- [ ] Rutas `/admin/**` protegidas.
- [ ] Evidencia de pruebas en Jira.
- [ ] Cambios commiteados y push a `develop`.

---

# Reglas para no romper el Día 1

- No editar `V1` ni `V2` (ya aplicadas).
- La siguiente migración es `V3`, luego `V4`.
- Antes de correr una migración nueva, avisar al equipo para que todos hagan `git pull`.
- `.env.local` no se sube al repo.
- El branch `production` de Neon no se toca para pruebas.
