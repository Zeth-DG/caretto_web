# Caretto · Guía detallada de tareas

**Propósito:** explicar a profundidad qué hacer en cada tarea del MVP (referencia para Jira).  
**Base:** `docs/PLAN_SPRINT.md`, `docs/DESGLOSE_EPICAS_JIRA.md`.  
**Stack:** Spring Boot 3, Java 21, Gradle, Spring Security, Spring Data JPA, Flyway, PostgreSQL (Neon), HTML/CSS/JS/Bootstrap.

---

## Estado global (última actualización: 22 dic 2026)

> **Bloques 1–4 implementados:** backend de auth/OTP y `admin/**` completo (133 tests verdes, H2), checkout del front con OTP obligatorio, panel admin real contra `/admin/**`, cold start E6-05 con `GET /health` + banner + reintentos/backoff, validación de Formspree y configuración de deploy (Dockerfile, `PORT`, guías). El detalle está en las notas "Actualización 22 dic 2026" de `docs/DESGLOSE_ACTIVIDADES_JIRA.md`. Quedan bloqueos externos: ID real de Formspree y deploy/E2E real con credenciales. La tabla de abajo se conserva como histórico del 8 dic.

### Hecho y verificado

| Tarea | Qué quedó |
|---|---|
| **E1-02** | `ApiException`, `ErrorResponse`, `GlobalExceptionHandler` + `401` JSON de `SecurityConfig` + **`GET /api/v1/health`** (`HealthController`) |
| **E1-07 / E1-08** | Migraciones `V1`–`V6`, entidades y repos de todos los dominios P0 (incluye `auth_otp_codes`) |
| **E3-01 / E3-02** | `GET /menu/today` y `GET /pickup-slots` alineados al contrato (`snake_case`, `price` MXN, `stock_available`) |
| **E3-05 / E4-01 / E4-03** | `OrderService` transaccional (lock de slot, menú de la fecha, stock real) y tabla de errores **400 / 409 / 422 / 404** |
| **E4-02 / E7-03** | Total siempre server-side (`price_override` → `base_price`); el body ni siquiera acepta precios, y **`PriceServerSideTest`** lo fija |
| **E4-04** | Checkout del front integrado: payload `{slot_id, customer_name, customer_email, items}`, estados de UI y mapa de errores por `code` |
| **E5-01** *(front)* | `views/loginAdmin.js` conectado a `/auth/admin/login`, con spinner y manejo de `401` |
| **E6-02 / E6-04** | Home con datos reales y estados `IDLE / LOADING / SUCCESS / EMPTY / ERROR` (skeleton, error con reintento, vacío) |
| **E7-04** | Validaciones cubiertas: `quantity < 1`, items vacío, fecha mal formada/ausente, más las que ya estaban |
| **Tests** | **43 verdes** en `menu`, `orders`, `slots`, `common` |
| **E2E** | Guía lista en **`docs/GUIA_E2E_NEON.md`** (pendiente de ejecutar con credenciales) |

### Pendiente (bloquea otras tareas)

- **E2-01 … E2-07 (Vanya):** no existe **ningún controlador** `auth` ni `admin` en el backend. Sin OTP no se puede cerrar E4-04 ni E5-01.
- **E3-03 / E3-04 / E5-04:** sin controladores `admin/**` todavía.
- **E2E real contra Neon:** la guía está lista (`docs/GUIA_E2E_NEON.md`), pero **falta ejecutarla** con `DB_URL` / `DB_USERNAME` / `DB_PASSWORD` — la corre quien tenga las credenciales.
- **E6-05:** HECHO — cold start con `GET /health` en el front, banner, backoff y botón Reintentar (Bloque 4).

### Fuera de esta fase

- **`front/js/views/home.js`:** archivo en `front/archive/` — estaba sin cargar y su `window.reintentarMenu` chocaba con el de `app.js`.

### Decisiones aplicadas en esta fase

1. **El contrato manda (Opción A):** DTOs `snake_case`, `price` en MXN, `stock_available = stock_limit − vendido` (mín. 0), sin `id` en `MenuItemDto`.
2. **Tabla de errores D4-Z2:** `400` petición mal formada · `409` el estado del servidor cambió (`SLOT_FULL`, `INSUFFICIENT_STOCK`, `INVALID_STATUS_TRANSITION`, `CAPACITY_BELOW_CURRENT`) · `422` regla de negocio (`INVALID_DATE` con fecha pasada) · `404` recurso. El front ramifica **siempre por `code`**, nunca por status. Detalle en `docs/api-design.md` → Reglas generales.
3. **Auth interino:** `customer_email` en el body resuelve/crea el usuario CUSTOMER y `POST /orders` está en `permitAll` de forma **temporal** — borrar ese permiso de `SecurityConfig` cuando llegue el OTP.
4. **`GET /menu/today` sin menú → `404 MENU_NOT_FOUND`** (el front lo trata como EMPTY).
5. **Fuera del MVP:** se quitó el toggle de envío del checkout y el wizard de pedido personalizado quedó **archivado** (código intacto en `app.js`, ruta fuera de `ROUTES`).

---

## Convenciones generales (aplican a todas las tareas)

- **Ramas:** `feat/<epica>-<id-corto>` (ej. `feat/e2-login-admin`).
- **Commits:** pequeños y claros (`feat: add admin login endpoint`).
- **No hardcodear secretos:** usar variables de entorno / `application-*.yml`.
- **Errores API:** responder JSON consistente, sin stacktrace.
- **Validación:** validar en DTO (Bean Validation) y reglas de negocio en service.
- **Seguridad:** no confiar en datos del front; roles/precios/usuario se resuelven en servidor.
- **Pruebas:** cada flujo crítico debe tener test o evidencia manual.
- **Front:** mantener mobile-first y accesibilidad (labels, foco, mensajes, contraste, teclado).

---

## E1 · Setup y arquitectura

### E1-01 Crear proyecto Spring Boot 3 (Java 21, Gradle) - HECHO
- **Owner:** Zeth | **Día:** 1 (Vie 4) | **P0**
- **Objetivo:** tener base backend ejecutable.
- **Pasos:**
  1. Crear carpeta `backend/` con Spring Initializr/Gradle.
  2. Dependencias: Spring Web, Spring Security, Spring Data JPA, Validation, PostgreSQL Driver, Flyway, Lombok (opcional), Spring Boot Test.
  3. Configurar Java 21 y Gradle wrapper.
  4. Crear paquetes base: `config`, `security`, `auth`, `menu`, `orders`, `admin`, `common`, `integration/email`.
  5. Verificar `./gradlew bootRun`.
- **Archivos:** `backend/build.gradle`, `settings.gradle`, `src/main/java/.../CarettoApplication.java`, `application.yml`.
- **Criterio de aceptación:** proyecto arranca sin errores.
- **Verificación:** `./gradlew bootRun`.

### E1-02 Health endpoint y formato de errores - HECHO
- **Owner:** Zeth (health) / equipo | **Día:** 1
- **Objetivo:** endpoint de salud para local/deploy y errores consistentes.
- **Estado:** **HECHO.** `GET /api/v1/health` (`common/HealthController.java`) responde `200 {"status":"ok"}` con el shape del schema `Health` de `docs/openapi.yaml`, y `SecurityConfig` ya lo tenía en `permitAll`. Los errores ya estaban: `ApiException`, `ErrorResponse`, `GlobalExceptionHandler` y el `401` JSON de `SecurityConfig`, cubriendo 400/401/403/404/409/422/429/500 según la tabla de `docs/api-design.md`. Fijado por `HealthControllerTest` y `GlobalExceptionHandlerTest`.
- **Nota:** tomado por Zeth para desbloquear **E6-05**; el resto del épico E2 (auth) sigue siendo de Vanya.
- **Pasos:**
  1. Crear `GET /api/v1/health` que retorne `{ "status": "ok" }`.
  2. Crear `ApiException`, `ErrorResponse`, `GlobalExceptionHandler` (`@ControllerAdvice`).
  3. Mapear errores: validación (400/422), no auth (401), forbidden (403), not found (404), conflicto (409), genérico (500).
  4. Incluir `requestId` (MDC/filter) si es simple.
- **Criterio:** health 200; error JSON sin stacktrace.
- **Verificación:** curl al health y a endpoint inválido.

### E1-03 Configurar PostgreSQL Neon + perfiles - HECHO
- **Owner:** Zeth | **Día:** 1
- **Objetivo:** conectar app a Neon con configuración por entorno.
- **Pasos:**
  1. Crear proyecto/DB en Neon.
  2. Configurar `application-dev.yml` y `application-prod.yml`.
  3. Usar env vars: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`.
  4. Configurar pool básico y timezone.
  5. Probar conexión local.
- **Criterio:** app conecta y arranca con perfil dev.
- **Nota:** no subir credenciales al repo.

### E1-04 Flyway y migración inicial - HECHO
- **Owner:** Zeth | **Día:** 1
- **Objetivo:** versionar esquema de BD.
- **Pasos:**
  1. Activar Flyway.
  2. Crear `V1__init.sql` con tablas mínimas.
  3. Usar tipos Postgres (`timestamptz`, `varchar`, `integer`, `boolean`, `jsonb` donde aplique).
  4. Agregar constraints/FK/índices/unique.
  5. Ejecutar app y validar migración.
- **Criterio:** Flyway crea esquema en BD limpia.

### E1-05 Contrato API mínimo - HECHO
- **Owner:** Zeth | **Día:** 1
- **Objetivo:** alinear front/back antes de codificar todo.
- **Pasos:**
  1. Definir endpoints P0 (auth, menu, slots, orders, admin).
  2. Para cada uno: método, ruta, body, respuesta ok, errores.
  3. Definir formato de error y auth requerida.
  4. Guardarlo en `docs/` (puede ser markdown o OpenAPI simple).
- **Criterio:** Vanya/Zeth/Lau saben qué consumir/implementar.

### E1-06 Mapa de integración front - HECHO
- **Owner:** Zeth | **Día:** 1
- **Objetivo:** saber dónde conectar API en `front/`.
- **Pasos:**
  1. Identificar vistas: inicio, pedido, confirmación, login admin, panel.
  2. Mapear acciones: cargar menú, cargar slots, solicitar código, verificar código, crear pedido, login admin, CRUD menú/franjas, listar/cambiar estado.
  3. Definir módulo JS para fetch (`js/api/client.js`).
  4. Definir estrategia de estados UI (loading/error/empty).
- **Criterio:** lista pantalla → endpoint → función JS.

### E1-07 Migraciones/modelos de dominio - HECHO
- **Owner:** Zeth | **Día:** 2
- **Objetivo:** tener entidades/tablas completas para P0.
- **Pasos:**
  1. Crear/ajustar migraciones para: `users`, `auth_otp_codes`, `products`, `menu_days`, `daily_menu_items`, `pickup_slots`, `orders`, `order_items`.
  2. Crear entidades JPA y repositorios.
  3. Definir enums/constantes de estado.
  4. Asegurar unique keys: email, public_id, menu_date+product_id, slot_date+slot_time.
- **Criterio:** modelo soporta flujo P0.
- **Nota:** `order_items` debe guardar snapshot de nombre/precio.

### E1-08 Seed demo - HECHO
- **Owner:** Zeth | **Día:** 2
- **Objetivo:** datos para demo rápida.
- **Pasos:**
  1. Crear seed idempotente solo dev (quedó en `V4__seed_demo.sql`; `V2__add_pickup_slots_is_blocked.sql` es otra migración).
  2. Insertar admin (password hash), productos, menú de hoy publicado, franjas, pedidos ejemplo.
  3. Hacer seed idempotente si es posible.
- **Criterio:** se puede probar demo sin captura manual.

---

## E2 · Autenticación y seguridad

> **⚠️ Este épico está íntegramente pendiente (Vanya).** Hoy el backend solo tiene `MenuController`, `PickupSlotController` y `OrderController`: **no existe ningún controlador `auth`, ni `PasswordEncoder`, ni CORS configurado**. `SecurityConfig` ya está listo con las rutas públicas y el `401` JSON, y espera esos endpoints.

### E2-01 Login admin con BCrypt + Spring Security
- **Owner:** Vanya | **Día:** 2
- **Objetivo:** acceso admin seguro.
- **Pasos:**
  1. Configurar `PasswordEncoder` BCrypt.
  2. Crear endpoint `POST /api/v1/auth/admin/login`.
  3. Buscar usuario por email y rol ADMIN.
  4. Verificar password con BCrypt.
  5. Crear sesión/JWT (según decisión) y devolver usuario autenticado.
  6. Manejar credenciales inválidas con mensaje genérico.
- **Criterio:** admin entra; password mala falla.
- **Verificación:** test MockMvc + prueba manual.

### E2-02 `/auth/me`, logout y protección admin
- **Owner:** Vanya | **Día:** 2
- **Objetivo:** controlar sesión y autorización.
- **Pasos:**
  1. Endpoint `GET /api/v1/auth/me` para usuario actual.
  2. Endpoint `POST /api/v1/auth/logout`.
  3. Configurar SecurityFilterChain: público (`health`, menú, slots, auth cliente), admin (`/admin/**`), cliente autenticado (`/orders/**` según caso).
  4. Deshabilitar/ajustar CSRF según estrategia (documentar decisión).
- **Criterio:** rutas admin exigen rol ADMIN.
- **Estado parcial:** `SecurityFilterChain` ya existe en `config/SecurityConfig.java` (rutas públicas, `401` JSON, **CSRF deshabilitado** porque no hay cookies — decisión documentada en `docs/api-design.md`) y `POST /orders` está en `permitAll` de forma temporal. **Faltan** `/auth/me`, `/auth/logout` y el bloqueo real de `/admin/**`.

### E2-03 OTP cliente request/verify
- **Owner:** Vanya | **Día:** 4
- **Objetivo:** login cliente sin password por código email.
- **Pasos:**
  1. `POST /auth/customer/request-code`: recibe email, normaliza, genera código 6 dígitos.
  2. Guardar hash del código (no texto plano), expiración (10 min), intentos, ip/metadata mínima.
  3. Invalidar códigos previos activos del mismo email/propósito.
  4. Enviar por `EmailService`.
  5. Responder siempre mensaje genérico.
  6. `POST /auth/customer/verify-code`: validar código, expiración, intentos; marcar consumido; crear sesión cliente.
- **Reglas:** máximo intentos (ej. 5), cooldown/reenvío (ej. 60s), rate limit básico.
- **Criterio:** flujo completo funciona y no filtra cuentas.

### E2-04 EmailService híbrida
- **Owner:** Vanya | **Día:** 4
- **Objetivo:** permitir demo local y despliegue real.
- **Pasos:**
  1. Crear interfaz `EmailService.sendOtp(email, code)`.
  2. Implementación `MockEmailService` (loggea destino y código solo en dev).
  3. Implementación real (Resend/Brevo/SMTP) activada por profile/env var.
  4. Selector por configuración (`EMAIL_PROVIDER`).
  5. Fallback seguro: no exponer código en respuesta pública.
- **Criterio:** en dev funciona sin proveedor; en prod puede usar proveedor real.

### E2-05 Hardening
- **Owner:** Vanya | **Día:** 5
- **Objetivo:** cerrar errores comunes de seguridad.
- **Pasos:**
  1. Revisar DTOs con `@NotNull`, `@Email`, `@Size`, `@Min/@Max`.
  2. Limitar payloads y tamaños de lista.
  3. Asegurar mensajes de error sin detalles internos.
  4. No loguear passwords/tokens/OTP.
  5. Revisar endpoints públicos vs protegidos.
- **Criterio:** validaciones y auth fallan de forma segura.

### E2-06 Config producción de seguridad
- **Owner:** Vanya | **Día:** 6
- **Objetivo:** preparar deploy.
- **Pasos:**
  1. Configurar CORS allowed origins por env var.
  2. Configurar cookies seguras (`Secure`, `HttpOnly`, `SameSite`) según entorno.
  3. Revisar secretos por env vars.
  4. Activar perfil prod.
- **Criterio:** login funciona en entorno desplegado.

### E2-07 Verificación final seguridad básica
- **Owner:** Vanya | **Día:** 7
- **Objetivo:** confirmar no hay huecos P0.
- **Pasos:**
  1. Probar acceso admin sin login.
  2. Probar usuario no admin en `/admin/**`.
  3. Probar pedido con precio manipulado.
  4. Probar payload inválido.
  5. Revisar logs.
- **Criterio:** checklist P0 aprobada.

---

## E3 · Menú y horarios

### E3-01 `GET /menu/today` - HECHO
- **Owner:** Zeth | **Día:** 3
- **Objetivo:** mostrar menú público del día.
- **Pasos:**
  1. Calcular fecha actual en `America/Mexico_City`.
  2. Buscar `menu_day` publicado para esa fecha.
  3. Traer `daily_menu_items` listados/disponibles con datos de producto.
  4. Retornar DTO público (sin campos internos sensibles): `name`, `group`, `price` (MXN), `stock_available`, `image_url`.
  5. Si no hay menú publicado, responder **`404` `MENU_NOT_FOUND`** (no un 200 vacío); el front lo traduce a su estado EMPTY.
- **Criterio:** home obtiene menú publicado.
- **Estado:** HECHO en `MenuService`/`MenuController`, con `Clock` de `America/Mexico_City` y tests (`MenuServiceTest`, `ContractResponseTest`).

### E3-02 `GET /pickup-slots` - HECHO
- **Owner:** Zeth | **Día:** 3
- **Objetivo:** mostrar franjas disponibles.
- **Pasos:**
  1. Recibir `date` (o usar hoy).
  2. Validar formato fecha.
  3. Consultar slots por fecha.
  4. Indicar `is_available` considerando `is_blocked`, la capacidad restante (`spots_left`) y la hora ya pasada.
  5. (Opcional) generar slots por defecto si no existen.
- **Criterio:** front puede renderizar horarios.
- **Estado:** HECHO en `PickupSlotService`. Los slots **bloqueados se omiten**; los **llenos sí se incluyen** con `is_available: false` y `spots_left: 0`. Fecha mal formada → `400 INVALID_DATE`; fecha pasada → `422 INVALID_DATE`.

### E3-03 Admin editar/publicar menú - PENDIENTE (sin `admin/**`)
- **Owner:** Vanya | **Día:** 3
- **Objetivo:** que admin controle menú.
- **Estado:** no existe controlador admin; `docs/openapi.yaml` ya documenta `GET/PUT /admin/menu/{date}`.
- **Pasos:**
  1. Crear `GET /api/v1/admin/menu/{date}`.
  2. Crear `PUT /api/v1/admin/menu/{date}` con items y flag `publish`.
  3. Validar productos existentes/precios/cantidades.
  4. Upsert de `menu_day` y `daily_menu_items`.
  5. Proteger con rol ADMIN.
- **Criterio:** menú se publica y persiste.

### E3-04 Admin bloquear/ajustar franjas - PENDIENTE (sin `admin/**`)
- **Owner:** Vanya | **Día:** 3
- **Objetivo:** controlar capacidad operativa.
- **Estado:** no existe controlador admin; `docs/openapi.yaml` ya documenta `GET/POST/PATCH /admin/pickup-slots`.
- **Pasos:**
  1. Endpoint admin para listar slots por fecha.
  2. Endpoint para actualizar `is_blocked`/`capacity`.
  3. Validar capacidad >= booked_count.
  4. Proteger con ADMIN.
- **Criterio:** bloqueo se refleja en endpoint público.

### E3-05 Validaciones de negocio menú/slots - HECHO
- **Owner:** Zeth | **Día:** 4
- **Objetivo:** evitar datos inválidos.
- **Pasos:**
  1. Rechazar fechas inválidas/pasadas según regla (`400` por formato, `422` por fecha pasada).
  2. Rechazar slot inexistente (`404 SLOT_NOT_FOUND`) o bloqueado (`409 SLOT_FULL`).
  3. Rechazar menú no publicado para compra (`404 MENU_NOT_FOUND`).
- **Criterio:** casos inválidos no crean pedidos.
- **Estado:** HECHO en `OrderService` y `PickupSlotService`; fijado por `OrderServiceTest` (7 tests) y `PickupSlotServiceTest` (7 tests).

### E3-06 Prueba manual menú/franjas
- **Owner:** Ale | **Día:** 3
- **Objetivo:** validar flujo admin.
- **Pasos:**
  1. Login admin.
  2. Publicar menú.
  3. Ver menú en home.
  4. Bloquear franja.
  5. Confirmar que no está disponible.
- **Criterio:** evidencia registrada.

---

## E4 · Pedido normal

### E4-01 `POST /orders` transaccional - HECHO
- **Owner:** Zeth | **Día:** 4
- **Objetivo:** crear pedido confiable.
- **Pasos:**
  1. Recibir DTO con items, slot/date, datos cliente, nota (snake_case, **sin precios**).
  2. Validar usuario autenticado (cliente).
  3. Cargar menú publicado del día y slot seleccionado.
  4. Verificar disponibilidad de productos/stock/cupo.
  5. Calcular precios/totales server-side.
  6. Crear `order` y `order_items` snapshot en transacción.
  7. Actualizar booked_count/sold_qty.
  8. Retornar confirmación.
- **Criterio:** pedido persiste correctamente.
- **Nota:** usar `@Transactional`.
- **Estado:** HECHO en `OrderService.createOrder`: lock `FOR UPDATE` del slot, menú de la fecha del slot, stock real (`stock_limit − vendido`, excluye `CANCELLED`) y total recalculado siempre en el servidor.
- **Pendiente:** el paso 2 hoy se resuelve con `customer_email` en el body (auth interino). Cambiar a sesión real y quitar el `permitAll` de `SecurityConfig` cuando exista OTP (Vanya, E2-03).

### E4-02 Total server-side - HECHO
- **Owner:** Zeth | **Día:** 4
- **Objetivo:** evitar manipulación de precio.
- **Pasos:**
  1. Ignorar cualquier precio enviado por front.
  2. Tomar el precio en MXN desde `daily_menu_items.price_override` (si existe) o `products.base_price`. *No existe `price_cents`: la API y la BD usan `NUMERIC(10,2)` en pesos.*
  3. Calcular `subtotal = unit_price * qty` por ítem.
  4. Calcular `total` en backend.
- **Criterio:** test de payload manipulado pasa.
- **Estado:** hecho en `OrderService.createOrder` (el total siempre se recalcula en el servidor).

### E4-03 Validaciones de pedido - HECHO
- **Owner:** Zeth | **Día:** 4
- **Objetivo:** evitar pedidos inválidos.
- **Pasos:**
  1. Rechazar pedido sin items (`400 VALIDATION_ERROR`).
  2. `qty` entero > 0 y <= límite (`400 VALIDATION_ERROR` / `409 INSUFFICIENT_STOCK`).
  3. Producto debe estar en menú publicado y disponible (`400 PRODUCT_NOT_FOUND`, `400 DUPLICATE_PRODUCT`).
  4. Slot debe existir, no bloqueado, con cupo (`404 SLOT_NOT_FOUND`, `409 SLOT_FULL`).
  5. Fecha/hora coherentes (`400` formato, `422` fecha pasada).
- **Criterio:** respuestas de error claras.
- **Estado:** HECHO. Asignación de status fijada por el criterio **D4-Z2**:

  | Status | Cuándo | `code` |
  |---|---|---|
  | `400` | Petición mal formada o que se contradice | `VALIDATION_ERROR`, `PRODUCT_NOT_FOUND`, `DUPLICATE_PRODUCT`, `INVALID_DATE` (formato) |
  | `409` | El estado del servidor cambió respecto a lo que vio el cliente | `SLOT_FULL`, `INSUFFICIENT_STOCK`, `INVALID_STATUS_TRANSITION`, `CAPACITY_BELOW_CURRENT` |
  | `422` | Payload válido que incumple una regla de negocio | `INVALID_DATE` (fecha pasada) |
  | `404` | Recurso inexistente | `MENU_NOT_FOUND`, `SLOT_NOT_FOUND`, `ORDER_NOT_FOUND` |

  El front ramifica **por `code`**, nunca por status. La misma tabla está en `docs/api-design.md`, en `docs/openapi.yaml` y en `tools/dev-server.mjs`.

### E4-04 Integrar checkout front - HECHO
- **Owner:** Zeth | **Día:** 4
- **Objetivo:** completar flujo de compra.
- **Pasos:**
  1. Conectar formulario de email/código.
  2. Guardar estado de sesión cliente.
  3. Construir payload de pedido desde carrito.
  4. Llamar `POST /orders`.
  5. Mostrar confirmación (id, total, hora pickup).
  6. Manejar errores (OTP inválido, slot no disponible, servidor lento).
- **Criterio:** flujo E2E manual funciona.
- **Estado (Bloque 3, 22 dic 2026):** HECHO. `front/js/app.js` exige correo verificado por OTP antes de armar `{slot_id, customer_name, customer_email, items:[{product_id, quantity}]}`; sin token de cliente no llama a `POST /orders`. Muestra `Enviando…`, traduce errores con `ORDER_ERRORS` por `code` (incluye 401 como verificación expirada) y recarga menú/franjas tras un fallo. La sesión de cliente vive en `front/js/api/customerSession.js` (`caretto.customer.*`), separada del token de admin. Cambiar el correo descarta el token (`clearCustomerToken`); un 401 de `/orders` emite `caretto:customer-session-expired` y pide un código nuevo. Se eliminó el fallback a solo correo cuando la API devolvía 404.

### E4-05 E2E manual pedido
- **Owner:** Ale | **Día:** 4
- **Objetivo:** validar experiencia real.
- **Pasos:** ejecutar casos ok/error en desktop y móvil.
- **Criterio:** reporte con resultado y bugs.

---

## E5 · Panel admin

### E5-01 Login admin en front - HECHO
- **Owner:** Lau | **Día:** 2
- **Objetivo:** acceso real al panel.
- **Pasos:**
  1. Conectar formulario login a `/auth/admin/login`.
  2. Guardar estado de sesión (según estrategia).
  3. Redirigir a panel al éxito.
- **Criterio:** login real funciona.
- **Estado (Bloque 3, 22 dic 2026):** HECHO extremo a extremo. `front/js/views/loginAdmin.js` llama a `POST /api/v1/auth/admin/login`, valida `user.role === 'ADMIN'`, guarda el token y redirige a `#panel`; `showRoute()` carga el panel real y `loginAdmin.js` confirma la sesión con `GET /auth/me`. Un 401 limpia la sesión y muestra "Tu sesión expiró. Inicia sesión de nuevo." en `#login`.

### E5-02 Estados de carga/error/sesión - HECHO
- **Owner:** Lau | **Día:** 2
- **Objetivo:** UX clara.
- **Pasos:** agregar spinner/disabled, mensajes de error, manejo 401.
- **Criterio:** usuario entiende qué pasó.
- **Estado:** HECHO para login (`Entrando…`), checkout (`Enviando…` + `#checkoutError`), menú y franjas (`IDLE/LOADING/SUCCESS/EMPTY/ERROR` con skeleton, error con reintento y estado vacío). El `401` distingue token de admin de token de cliente en `front/js/api/client.js`.

### E5-03 Panel admin menú/horarios - HECHO (Bloque 3)
- **Owner:** Lau | **Día:** 3
- **Objetivo:** operación de menú/franjas.
- **Pasos:**
  1. Cargar menú por fecha.
  2. Editar disponibilidad/precio/cupo básico.
  3. Publicar/guardar.
  4. Bloquear/desbloquear slots.
- **Criterio:** cambios visibles en público.
- **Estado (22 dic 2026):** HECHO. El panel carga `GET /admin/menu/{date}` y guarda con `PUT /admin/menu/{date}` (reemplazo completo: incluir producto, `stock_limit`, `price_override`, `is_published`); si la fecha no tiene menú (404 `MENU_NOT_FOUND`) muestra el catálogo conocido para crearlo. Las franjas se cargan con `GET /admin/pickup-slots?date=` y se editan con `PATCH /admin/pickup-slots/{slotId}` (capacidad, bloquear/desbloquear y "Desbloquear todas"). Los cambios recargan menú/slots públicos.

### E5-04 Admin listar pedidos y cambiar estado - HECHO
- **Owner:** Vanya | **Día:** 5
- **Objetivo:** gestión operativa.
- **Estado (22 dic 2026):** backend implementado en el Bloque 2 (`com.caretto.app.admin.AdminOrderController/Service`): `GET /api/v1/admin/orders?date=&status=&page=&page_size=` (paginado 1-based, máx. 100) y `PATCH /api/v1/admin/orders/{publicId}/status` con transiciones `PENDING→PREPARING|CANCELLED`, `PREPARING→READY|CANCELLED`, `READY→PAID|CANCELLED`, `PAID→DELIVERED`; `DELIVERED`/`CANCELLED` finales. Cancelar libera 1 cupo del slot y el stock asociado. `INVALID_STATUS_TRANSITION` y `CAPACITY_BELOW_CURRENT` responden **400** según `openapi.yaml` (la tabla general menciona 409; inconsistencia documentada).
- **Pasos:**
  1. `GET /api/v1/admin/orders?date=`.
  2. `PATCH /api/v1/admin/orders/{publicId}/status`.
  3. Validar transiciones mínimas.
  4. Registrar fecha/actor si hay auditoría simple. *(No hay auditoría en el MVP.)*
- **Criterio:** admin cambia estado permitido.

### E5-05 Panel pedidos/estado en front - HECHO (Bloque 3)
- **Owner:** Lau | **Día:** 5
- **Objetivo:** UI operativa.
- **Pasos:** listar pedidos, selector/botón de estado, refrescar tras cambio.
- **Criterio:** flujo usable.
- **Estado (22 dic 2026):** HECHO. El panel lista los pedidos de la fecha seleccionada (`GET /admin/orders?date=&page=1&page_size=100`), muestra estados en español, selector solo con transiciones permitidas que llama a `PATCH`, confirmación al cancelar y estadísticas Pedidos/Pendientes/Listos/Entregados. Tras cancelar se refrescan franjas y datos públicos. Sin `localStorage` para pedidos.

### E5-06 Responsive/mobile panel y checkout
- **Owner:** Lau | **Día:** 5
- **Objetivo:** demo usable en móvil.
- **Pasos:** ajustar tablas a cards/scroll, botones táctiles, spacing.
- **Criterio:** sin overflow crítico.

### E5-07 Prueba manual admin/cliente
- **Owner:** Ale | **Día:** 5
- **Objetivo:** detectar bugs P0.
- **Pasos:** ejecutar guion completo y abrir bugs con prioridad.

---

## E6 · Front integración y UX

### E6-01 Checklist accesibilidad/mobile
- **Owner:** Ale | **Día:** 1
- **Objetivo:** definir estándar mínimo.
- **Checklist:** labels, `alt`, foco visible, orden tab, mensajes de error, botones 44px aprox, contraste, zoom móvil.

### E6-02 Conectar home a datos reales - HECHO
- **Owner:** Lau | **Día:** 3
- **Objetivo:** menú público desde API.
- **Pasos:** fetch menú/slots, render, manejar vacío/error.
- **Estado:** HECHO con `loadMenu()` / `loadSlots()` en `front/js/app.js` (módulo ES). El menú de la API se fusiona con el catálogo local por nombre para mostrar imagen y descripción; `#pickupTime` usa el `slot_id` real. `404 MENU_NOT_FOUND` → estado EMPTY.

### E6-03 Mejorar labels/errores
- **Owner:** Ale/Lau | **Días:** 2–5
- **Objetivo:** formularios accesibles.
- **Pasos:** asociar `label for`, `aria-describedby`, mensajes claros.

### E6-04 Estados carga/vacío/error - HECHO
- **Owner:** Lau | **Días:** 5–6
- **Objetivo:** UX robusta.
- **Pasos:** componentes/funciones para loading, empty, retry.
- **Estado:** HECHO — `UIState` (`IDLE/LOADING/SUCCESS/EMPTY/ERROR`) en `front/js/ui/states.js`, helpers `renderLoading()` / `renderError()` / `renderEmpty()` en `front/js/ui/components.js`, estilos skeleton/error/empty en `styles.css` y `front/assets/empty-box.svg` para el estado vacío.

### E6-05 Mitigar cold start - HECHO
- **Owner:** Lau | **Día:** 6
- **Objetivo:** tolerar free tier.
- **Pasos:**
  1. Al iniciar, ping a `/api/v1/health`.
  2. Si tarda, mostrar “Despertando servidor, puede tardar unos segundos”.
  3. Reintentar con backoff (ej. 2s, 4s, 8s, máx N intentos).
  4. Mostrar botón “Reintentar”.
- **Criterio:** usuario no ve pantalla rota sin explicación.
- **Estado:** HECHO en Bloque 4 — `waitForServer()`/`pingHealth()` en `front/js/app.js` (4 intentos, backoff 2s/4s/8s, timeout 8s por intento, banner global `#serverBanner` con botón Reintentar, sin error definitivo mientras espera). `api.health()` en `client.js` va sin token y no toca sesiones. El mock simula cold start con `MOCK_HEALTH_FAIL_TIMES` y `MOCK_HEALTH_DELAY_MS`. Verificado en Chrome headless (19 checks) y en `docs/GUIA_PRUEBAS_MANUALES.md` §2.

### E6-06 Pulido visual final
- **Owner:** Lau | **Día:** 7
- **Objetivo:** demo presentable.

### E6-07 Smoke test accesibilidad/mobile final
- **Owner:** Ale | **Día:** 6
- **Objetivo:** validar checklist.

---

## E7 · Pruebas y calidad

### E7-01 Tests auth admin y authZ
- **Owner:** Vanya
- **Casos:** login ok; password incorrecta; sin token/sesión a `/admin/**`; rol no admin.
- **Herramienta:** MockMvc.

### E7-02 Tests OTP
- **Owner:** Vanya/Zeth
- **Casos:** solicita código; verifica correcto; expirado; intentos excedidos; código reutilizado.

### E7-03 Test total server-side - HECHO
- **Owner:** Zeth
- **Casos:** payload con precio alterado no cambia total; total coincide con BD.
- **Estado:** HECHO — `orders/PriceServerSideTest.java` (6 tests). Fija tres garantías: (1) `CreateOrderRequest` **no tiene campos de precio** (ni en los componentes del record ni en el JSON serializado), (2) el total sale de `price_override` → `base_price` de la BD — con un `"price": 1, "total": 9999` en el body el total sigue siendo el correcto — y (3) `response.total()` es idéntico al `orders.total` guardado, con `status=PENDING` y `pickup_time` del slot.

### E7-04 Tests validaciones - HECHO
- **Owner:** Zeth
- **Casos:** qty 0/-1/decimal grande, pedido vacío, slot bloqueado, fecha inválida.
- **Estado (43 tests verdes):** todos los casos cubiertos.
  - **Slot bloqueado / sin cupo, fecha pasada, stock insuficiente, menú no publicado, producto fuera del menú, producto repetido, fecha mal formada** → `OrderServiceTest` (7) y `PickupSlotServiceTest` (7).
  - **`quantity` 0 / -1, pedido sin items, item sin producto ni cantidad, sin `slot_id`, nota de 501 caracteres** → `CreateOrderRequestTest` (8), con Bean Validation real (`Validation.buildDefaultValidatorFactory()`), incluido un caso de control que **sí** pasa sin violaciones.
  - **Fecha ausente y fecha con formato inválido** → `GlobalExceptionHandlerTest` (4): `400 INVALID_DATE` para ambas, más `400 VALIDATION_ERROR` cuando el parámetro que falla no es `date`, y verificación de que la respuesta es el JSON del contrato **sin stacktrace**.
- **Nota:** el caso "decimal grande" queda cubierto por `@Min(1)` sobre `Integer` — un decimal ni siquiera deserializa (`400 VALIDATION_ERROR` por `HttpMessageNotReadableException`, cubierto en `GlobalExceptionHandler.handleUnreadable`).

### E7-05 Integración flujos críticos
- **Owner:** Zeth
- **Pasos:** configurar perfil test con H2 PostgreSQL mode, cargar Flyway, ejecutar pruebas.

### E7-06 Guion E2E manual
- **Owner:** Ale
- **Contenido:** precondiciones, pasos, resultado esperado, resultado real, evidencia.

### E7-07 Ejecución E2E manual y bugs
- **Owner:** Ale
- **Casos mínimos:** login admin, publicar menú, bloquear franja, pedido cliente, cambio estado, acceso no autorizado, mobile.

### E7-08 Regresiones P0
- **Owner:** Vanya/Zeth
- **Objetivo:** cerrar bugs críticos antes de demo.

---

## E8 · Deploy y cierre

### E8-01 Definir plataforma free - DECIDIDO
- **Owner:** Zeth
- **Criterios:** 0 MXN, soporta Java 21/Gradle/Docker, env vars, fácil redeploy.
- **Decidido (26 dic 2026):** Cloudflare Pages (front estático) + Render Free Web Service (API Docker) + Neon (PostgreSQL) + Flyway (migraciones).

### E8-02 Deploy sencillo
- **Owner:** Zeth
- **Pasos:**
  1. Configurar env vars.
  2. Conectar a Neon (`DB_URL` pooled, `FLYWAY_URL` directo).
  3. Desplegar API en Render (`backend/app/Dockerfile`, health check `/api/v1/health`).
  4. Desplegar front en Cloudflare Pages (`front/`, Pages Function `functions/api/[[path]].js` con `API_ORIGIN`).
  5. Probar health y flujo.
- **Fallback:** local impecable + guía.
- **Estado:** configuración y guía listas en `docs/GUIA_DEPLOY.md`; falta ejecutar el deploy real con cuentas/credenciales.

### E8-03 Configurar env vars y health
- **Owner:** Zeth/Vanya
- **Variables:** DB, profile, secretos, email provider, CORS/origin.

### E8-04 README demo - HECHO (sin URL real aún)
- **Owner:** Zeth/Ale
- **Debe incluir:** requisitos, comandos local, migraciones/seed, usuarios demo, URL deploy, troubleshooting cold start.
- **Estado:** `README.md` raíz actualizado con inicio rápido (mock y backend), tests, usuarios demo, Formspree, cold start, licencias y enlace a `docs/GUIA_DEPLOY.md` (Cloudflare Pages + Render + Neon + Flyway, Dockerfile, env vars y Pages Function proxy) y `docs/GUIA_PRUEBAS_MANUALES.md`. Falta la URL del deploy real (bloqueado por credenciales/cuenta).

### E8-05 Ensayo final demo
- **Owner:** Todos
- **Guion:** home → login cliente OTP → pedido → login admin → ver pedido → cambiar estado → publicar menú/bloquear franja.

### E8-06 Deploy completo pulido (P1)
- **Owner:** Zeth/Lau
- **Solo si P0 está estable.**

---

## Matriz rápida de responsabilidad

| Área | Principal | Apoyo |
|---|---|---|
| Seguridad/Auth | Vanya | Zeth |
| BD/Flyway/Seed | Zeth | Vanya |
| Pedidos/total server-side | Zeth | Vanya |
| Front integración | Lau | Ale |
| Accesibilidad/mobile | Ale | Lau |
| Tests backend | Vanya/Zeth | - |
| E2E manual | Ale | Lau |
| Deploy | Zeth | Vanya/Lau |

## Checklist final
- [x] Menú público visible. *(contra el mock y backend local; falta E2E con credenciales de Neon)*
- [x] Pedido pickup creado con total correcto. *(contra el mock y backend local; falta E2E con credenciales de Neon)*
- [x] OTP cliente funcional. *(backend Bloque 1 + checkout Bloque 3; probado contra el mock)*
- [x] Admin protegido y operativo. *(backend Bloque 2 + panel real Bloque 3: E3-03, E3-04, E5-04, E5-05)*
- [x] Tests críticos verdes. *(**133 tests en 18 clases**, incluido H2 + MockMvc: Bloques 1 y 2)*
- [ ] Mobile/accesibilidad básica revisada. *(checklist para correr en `docs/GUIA_PRUEBAS_MANUALES.md` §6; E6-01 / E6-07)*
- [ ] Demo local/deploy lista. *(Bloque 4: cold start E6-05, Formspree validado, Dockerfile/PORT y guías listas; faltan ID real de Formspree y deploy real con credenciales)*
- [ ] E2E real contra Neon ejecutado. *(guía actualizada en `docs/GUIA_E2E_NEON.md`; falta correrla con credenciales)*
- [x] Guía de pruebas manuales consolidada. *(`docs/GUIA_PRUEBAS_MANUALES.md`: mock, backend real, cold start, Formspree, panel, sesiones y móvil)*
- [x] Cold start E6-05 implementado y verificado contra el mock. *(banner, backoff 2/4/8 s, Reintentar; 19 checks Chrome headless + 40 regresión + 66 mock API)*
