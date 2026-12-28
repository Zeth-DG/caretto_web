# Caretto · Desglose de actividades por desarrolladora (Jira)

**Proyecto:** Caretto MVP demo  
**Periodo:** 4–10 dic 2026 (7 días)  
**Objetivo demo:** menú público + pedido normal pickup + panel admin (menú/horarios/pedidos)  
**Stack:** Front HTML/CSS/JS/Bootstrap · Back Java 21 + Spring Boot 4.2 + Gradle + Spring Security · BD PostgreSQL (Neon) + Flyway · Deploy Cloudflare Pages + Render Free

## 0. Estado actual (28 dic 2026) — demo desplegada y verificada

> Esta sección describe **lo que hay hoy**. El plan diario (§4) y las actualizaciones por bloque se conservan como histórico.

**Rama integrada:** `develop` (PR #2 y #3 mergeados desde `moscas`; último commit de código `654fe9f`) · **Suite:** 133 tests verdes en 18 clases · **Deploy:** front `https://caretto-web.pages.dev` (Cloudflare Pages + Pages Function) → API `https://caretto-atelier.onrender.com` (Render Free + Neon + Flyway `V1`–`V7`)

| Épica | Estado | Qué hay hoy | Qué falta / bloqueo | Owner |
|---|---|---|---|---|
| **E1** Setup y arquitectura | Completa | Backend Spring Boot 4.2 con controllers de health, menu, pickup-slots, orders, auth y admin; Flyway `V1`–`V7`; contrato `openapi.yaml` + `api-design.md`; perfiles `dev/prod` y Dockerfile | - | Zeth |
| **E2** Autenticación y seguridad | Completa | Login admin con BCrypt + rate limit; OTP cliente (hash, TTL, intentos, uso único, cooldown); `GET /auth/me`, `POST /auth/logout`; JWT HS256; `ROLE_ADMIN` en `/admin/**`; `EmailService` mock/Resend | Verificación de dominio Resend para correos externos (pendiente, no bloquea la demo) | Vanya |
| **E3** Menú y horarios | Completa | `GET /menu/today`, `GET /pickup-slots?date=`, gestión admin de menú y franjas, seed `V4`, bloqueos y capacidades | - | Zeth |
| **E4** Pedido normal pickup | Completa | `POST /orders` transaccional con JWT de cliente, total server-side, stock/cupo, errores 400/401/404/409/422 | - | Zeth |
| **E5** Panel admin | Completa | Listado y transiciones de pedidos, cancelación con liberación de cupo, edición/publicación de menú, capacidad/bloqueo de franjas | - | Vanya |
| **E6** Front integración y UX | Parcial | Menú, carrito, checkout con OTP, panel admin real, sesiones separadas, responsive/accesibilidad, cold start con 11 intentos y ~2 min de espera automática | ID real de **Formspree** (`front/index.html` conserva `TU_ID_AQUI`) | Lau / Zeth |
| **E7** Pruebas y calidad | Parcial | 133 tests JUnit/Mockito/MockMvc/H2; guía de pruebas manuales actualizada al deploy; smoke test de health/menu verificado | Ejecutar y evidenciar QA manual en deploy (recomendado: Ale); FM-02/FM-04/FM-05 en espera | Zeth / Ale |
| **E8** Deploy y cierre | Parcial | Render + Neon + Cloudflare Pages + Pages Function desplegados y verificados; menú de hoy publicado; cold start validado; guía de deploy con errores reales y checklist | Formspree; verificación de dominio Resend; QA manual final; cambiar contraseña demo del admin si la URL queda pública | Zeth |

### Pendientes externos / bloqueos actuales

1. **Formspree:** falta el ID real en `front/index.html` (`TU_ID_AQUI`). FM-02, FM-04 y FM-05 quedan en espera.
2. **Resend sin dominio verificado:** con `EMAIL_FROM=onboarding@resend.dev` solo se entrega al correo de la cuenta Resend; otros destinatarios pueden responder 403 → 500. Validar OTP con el correo autorizado o verificar dominio.
3. **QA manual en deploy:** `docs/GUIA_PRUEBAS_MANUALES.md` ya está orientada a `https://caretto-web.pages.dev` + Render/Neon; falta ejecutar la pasada y registrar evidencia (se recomienda asignarla a Ale).
4. **Seguridad demo:** cambiar `admin@caretto.com / Admin123!` si la URL queda pública.

### Actualización 22 dic 2026 — Bloque 1 (E7-05 + E2) implementado

- **E7-05 cerrado:** `./gradlew test` corre contra H2 en memoria (`application-test.yml` + copias H2 de V1--V7 en `src/test/resources/db/migration-h2`). **83 tests verdes**, sin credenciales de Neon.
- **E2 implementado (backend):**
  - `POST /api/v1/auth/admin/login` (BCrypt + rate limit 5 fallos/15 min -> 429)
  - `POST /api/v1/auth/customer/request-code` y `verify-code` (OTP 6 dígitos hasheado con BCrypt, TTL 10 min, uso único, máx. 5 intentos, cooldown 60 s, máx. 5 solicitudes/15 min, respuesta genérica)
  - `GET /api/v1/auth/me` y `POST /api/v1/auth/logout` (JWT HS256 stateless)
  - `EmailService`: `mock` en dev/test (log opcional) y `resend` en prod por env vars
  - `SecurityConfig`: JWT filter; `/api/v1/admin/**` exige `ROLE_ADMIN` (401 sin token / 403 rol insuficiente); `POST /orders` ya NO está en `permitAll`
  - Migración **V7** (`auth_otp_codes.code` a VARCHAR(255) para el hash, + `attempts` y `created_at`)
- **Siguiente:** Bloque 2 (endpoints `admin/**`), Bloque 3 (cablear panel admin y exigir OTP en checkout del front), Bloque 4 (deploy).

### Actualización 22 dic 2026 — Bloque 2 (E5/E3 admin) implementado

- **E5 implementado (backend):**
  - `GET /api/v1/admin/orders?date=&status=&page=&page_size=` (paginado 1-based, `page_size` 20 por defecto, máx. 100, orden `created_at DESC, id DESC`, filtros opcionales por fecha del slot y estado)
  - `PATCH /api/v1/admin/orders/{publicId}/status` con la tabla de transiciones (`PENDING→PREPARING|CANCELLED`, `PREPARING→READY|CANCELLED`, `READY→PAID|CANCELLED`, `PAID→DELIVERED`; `DELIVERED`/`CANCELLED` finales). Al cancelar se libera 1 cupo del slot (`current_orders` con piso 0, bloqueo pesimista compartido con `POST /orders`), análogo a que los cancelados no consumen stock.
  - `GET /api/v1/admin/menu/{date}` (404 `MENU_NOT_FOUND`) y `PUT /api/v1/admin/menu/{date}` (reemplazo completo idempotente; crea el `menu_day` si no existía; valida duplicados `DUPLICATE_PRODUCT`, inexistentes `PRODUCT_NOT_FOUND`, `stock_limit >= 0`, `price_override > 0` con máx. 2 decimales; items ordenados por nombre de producto; lista vacía permitida)
  - `GET /api/v1/admin/pickup-slots?date=` (incluye bloqueados, `date` obligatoria) y `PATCH /api/v1/admin/pickup-slots/{slotId}` (`max_capacity`/`is_blocked`, al menos uno, 404 `SLOT_NOT_FOUND`)
  - DTOs snake_case en `com.caretto.app.admin`, `created_at` con offset CDMX (-06:00)
- **Criterio 400 vs 409:** se siguió `api-design.md` §5.4/§5.6 y las respuestas declaradas en `openapi.yaml`: `INVALID_STATUS_TRANSITION` y `CAPACITY_BELOW_CURRENT` responden **400**. La tabla general de códigos y el schema `Conflict` mencionan 409; queda documentado como inconsistencia del contrato a unificar.
- **Tests:** **133 tests verdes** (50 nuevos: unitarios de los 3 services admin, contrato de serialización e integración MockMvc + H2 + JWT real cubriendo filtros, paginación, transiciones, cancelación, menú, slots y 401/403).
- **Siguiente:** Bloque 3 (cablear panel admin del front a la API real y exigir OTP en checkout), Bloque 4 (E2E/deploy).

### Actualización 22 dic 2026 — Bloque 3 (front admin + OTP) implementado

- **Checkout con OTP obligatorio:** `front/js/app.js` exige `isVerifiedEmail(email)` antes de llamar a `POST /orders`; se eliminó el fallback que degradaba a "solo correo" ante un 404. Cambiar el correo descarta el token de cliente (`clearCustomerToken`). Un 401 de `/orders` limpia la sesión de cliente (`caretto.customer.*`), dispara `caretto:customer-session-expired` y muestra "Tu verificación expiró. Solicita un nuevo código."
- **Sesiones separadas en `client.js`:** token de admin para `/admin/**`, `/auth/me` y `/auth/logout`; token de cliente para `/orders` y `/auth/customer/**`. Un 401 por rol limpia su sesión y emite el evento correspondiente (sin tocar el login ni el verify-code).
- **Panel admin real (sin `localStorage`):** fecha seleccionable (por defecto hoy en CDMX); pedidos con `GET /admin/orders?date=&page=1&page_size=100`, estados en español, selector solo con transiciones permitidas vía `PATCH /admin/orders/{id}/status`, confirmación al cancelar y estadísticas Pedidos/Pendientes/Listos/Entregados; menú con `GET`/`PUT /admin/menu/{date}` (incluir producto, `stock_limit`, `price_override`, publicado/borrador; 404 `MENU_NOT_FOUND` permite crear el menú con el catálogo conocido); franjas con `GET /admin/pickup-slots` y `PATCH /admin/pickup-slots/{id}` (capacidad, bloquear/desbloquear y "Desbloquear todas"). Tras guardar/cancelar/bloquear se recargan los datos públicos.
- **Pedido público sin restos de demo:** `stockOf` devuelve 0 si el menú ya cargó y el producto no está; se eliminaron `state.blocked`, `state.availability`, `LS.orders`, `seedOrders` y las franjas/estados simulados del panel.
- **Mock alineado (`tools/dev-server.mjs`):** OTP de cliente (código de 6 dígitos impreso en la consola del servidor), auth obligatoria en `POST /orders`, endpoints `/admin/**` con auth ADMIN y estado en memoria, shapes del contrato (`total_items`/`total_pages`, `base_price`/`stock_limit`/`price_override`, `is_published`, `is_blocked`/`max_capacity`/`current_orders`, `created_at` con offset `-06:00`) y validación de fechas reales.
- **Verificación:** backend sin cambios; **133 tests verdes**. Flujo del mock probado en API (66 comprobaciones: auth, OTP, pedidos, transiciones, cancelación con liberación de cupo/stock, menú, slots, errores y formas) y en Chrome headless contra el mock (40 comprobaciones: home, OTP y checkout, pedido visible en panel, transiciones y cancelación, edición/despublicado/republicado de menú, creación de menú en fecha sin menú, slots, desbloqueo masivo y sesiones expiradas de admin y cliente).
- **Siguiente:** Bloque 4 (E6-05 cold start con `GET /health` en el front, ID de Formspree, E2E/deploy). Todo lo anterior sigue **sin commitear** en la rama `moscas`.

### Actualización 22 dic 2026 — Bloque 4 (cold start, Formspree, deploy y guía manual) implementado

- **E6-05 cold start en el front:** `front/js/app.js` consulta `GET /api/v1/health` al iniciar con 4 intentos y backoff 2 s / 4 s / 8 s (timeout 8 s por intento). Banner global `#serverBanner` en `front/index.html` + estilos en `styles.css`: a los ~1.2 s de espera o al primer fallo muestra “Despertando servidor, puede tardar unos segundos…” con botón **Reintentar ahora**; si se agotan los intentos pasa a error con **Reintentar**, sin mostrar error definitivo mientras espera. Al quedar listo carga menú, franjas y (si aplica) el panel. `api.health()` en `client.js` va sin token (`tokenRole: 'public'`) y no limpia sesiones.
- **Mock cold start:** `tools/dev-server.mjs` añade `MOCK_HEALTH_FAIL_TIMES=N` (los N primeros `/health` devuelven 503) y `MOCK_HEALTH_DELAY_MS=ms` (retraso solo en `/health`).
- **Formspree:** `initCotizacion()` valida que el `action` sea `https://formspree.io/f/<ID>` y no `TU_ID_AQUI`; sin ID real muestra aviso en rojo y no hace ningún POST. Con ID real mantiene envío, éxito en verde y error de red. Solo falta que el cliente aporte el ID real.
- **Deploy (preparado, no ejecutado):** `backend/app/Dockerfile` (multi-stage Java 21, usuario no root) + `.dockerignore`; `application-prod.yml` con `server.port: ${PORT:8080}`; `docs/GUIA_DEPLOY.md` con variables de entorno, build local, Render/free tier, rewrite `/api/*` en Netlify/Vercel/Cloudflare y checklist. `README.md` raíz actualizado (inicio rápido mock/backend, tests, demo, Formspree, deploy, licencias).
- **Documentación de pruebas:** nueva `docs/GUIA_PRUEBAS_MANUALES.md` (modos mock/backend, cold start CS-01…CS-08, Formspree FM-01…FM-05, cliente CL-01…CL-20, panel AD-01…AD-24, móvil/accesibilidad UX-01…UX-06). `docs/GUIA_E2E_NEON.md` actualizada al estado real: OTP + JWT de cliente en `POST /orders`, login admin y `admin/**` con 401/403, V1–V7, sin `permitAll` temporal.
- **Documentación existente:** `docs/GUIA_CORRER_BACKEND.md` actualizada (rama `moscas`, V1–V7, variables JWT/email opcionales en dev, tests H2); los archivos de `docs/qa/KAN-*.md` quedaron marcados como históricos apuntando a `docs/GUIA_PRUEBAS_MANUALES.md`.
- **Verificación:** backend sin cambios de código (133 tests siguen siendo la referencia); `node --check` OK; Chrome headless contra mock: **19 checks nuevos** (cold start con fallo y recuperación, error + Reintentar, Formspree placeholder/válido/red) + **40 checks de regresión** + **66 checks de API mock**, todo en verde.
- **Pendientes externos:** ID real de Formspree; deploy real y E2E contra Neon con credenciales; commit de los Bloques 1–4 en la rama `moscas`.

### Actualización 26 dic 2026 — Guía de deploy alineada a Cloudflare Pages + Render + Neon + Flyway

- `docs/GUIA_DEPLOY.md` reescrita para el stack acordado: **front** estático en Cloudflare Pages (CDN global, sin build, output `front`), **API** en Render Free Web Service (Docker `backend/app/Dockerfile`, 512 MB / 750 h/mes, se suspende a los 15 min y despierta en ~1 min), **PostgreSQL** en Neon (pooled para la app, directo para Flyway) y **migraciones** con Flyway (`V1`–`V7` al arrancar, `ddl-auto: validate`, `clean-disabled`).
- Nueva Pages Function `functions/api/[[path]].js`: proxy `/api/*` → `${API_ORIGIN}` por HTTPS para mantener el mismo origen sin CORS. La guía documenta que `_redirects` de Cloudflare Pages no permite proxy a dominios externos (corrige la indicación anterior de rewrite).
- Notas de cold start con Render (~1 min): comportamiento del front (banner + 4 intentos con backoff 2/4/8 s + botón Reintentar), variable recomendada `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0` para 512 MB, checklist y problemas comunes actualizados.
- `README.md` actualizado para reflejar el stack y la Function.

### Actualización 28 dic 2026 — Deploy real, Neon, Cloudflare Pages, cold start y PR a develop

- **Backend desplegado en Render Free:** `https://caretto-atelier.onrender.com` con Docker (`backend/app/Dockerfile`), `SPRING_PROFILES_ACTIVE=prod`, `DB_URL` pooled, `FLYWAY_URL` directo y `JWT_SECRET` solo en Render. `GET /api/v1/health` → `200 {"status":"ok"}`; `GET /api/v1/menu/today` → `200` con el menú de hoy publicado.
- **Neon + Flyway:** corregida la conversión de URI de Neon a JDBC (`jdbc:postgresql://...?sslmode=require`, sin usuario/contraseña dentro de la URL); resueltos los errores reales `'url' must start with "jdbc"` e `Invalid sslmode value:`. Flyway aplicó `V1`–`V7`. El seed `V4` solo publica la fecha de migración; se publicó el menú del día y se documentó el procedimiento en `docs/GUIA_DEPLOY.md` §5.4.
- **Warnings de arranque eliminados:** `spring.jpa.open-in-view=false` y exclusión de `UserDetailsServiceAutoConfiguration` en `AppApplication` (commit `5c934eb`). 133 tests verdes.
- **Cloudflare Pages:** proyecto **Pages** (no Worker) en `https://caretto-web.pages.dev`, conectado a Git con output `front` y root raíz del repo. `functions/api/[[path]].js` actúa como proxy `/api/*` → `API_ORIGIN=https://caretto-atelier.onrender.com` configurado en Production y Preview. Verificado `200` en el front y en `/api/v1/health` vía `pages.dev`. Documentado el error `Variables cannot be added to a Worker that only has static assets.` y el enlace directo a Pages en `docs/GUIA_DEPLOY.md` §6.1/§8.
- **Cold start corregido y validado:** Render Free tarda ~60–90 s en despertar; el front pasó de 4 intentos (~14–46 s) a **11 intentos** con timeout de 10 s y backoff 2/4/8/10/15 s (~2 min), manteniendo banner y botón **Reintentar** (commit `654fe9f`). Probado en deploy: el menú carga solo sin `curl` previo. `README.md`, `docs/GUIA_DEPLOY.md` y `docs/GUIA_PRUEBAS_MANUALES.md` actualizados.
- **Guía de deploy:** documentados errores reales de Render/Neon/Flyway/Cloudflare, publicación del menú diario, URLs reales de verificación y checklist actualizado.
- **Pruebas manuales:** `docs/GUIA_PRUEBAS_MANUALES.md` reorientada al entorno desplegado (`https://caretto-web.pages.dev` + Render/Neon) en lugar del mock; el mock y el backend local quedan como anexo opcional de desarrollo.
- **PRs:** #2 (`069068f`, guía/deploy y warnings) y #3 (`654fe9f`, cold start) mergeados de `moscas` a `develop`; Cloudflare despliega desde `develop`.
- **Pendientes externos:** ID real de Formspree; Resend sin dominio verificado (solo correo de la cuenta Resend); QA manual en deploy pendiente (asignar a Ale); cambiar contraseña demo del admin si aplica.

### Próximos pasos (28 dic 2026)

- **QA manual en deploy (prioridad):** asignar a Ale la ejecución de `docs/GUIA_PRUEBAS_MANUALES.md` contra `https://caretto-web.pages.dev`; priorizar cold start, menú/franjas, flujo OTP + pedido, panel admin y revisión móvil. Dejar FM-02/FM-04/FM-05 y OTP a correos externos para cuando se desbloqueen Formspree/Resend.
- **Formspree:** conseguir el ID real, sustituir `TU_ID_AQUI` en `front/index.html` y redeploy.
- **Resend:** verificar dominio propio o mantener la demo limitada al correo de la cuenta Resend.
- **Cierre de demo:** cambiar `admin@caretto.com / Admin123!` si la URL será pública y registrar evidencia de QA.

---

## 1. Equipo y capacidad

| Dev | Nombre | Disponibilidad | Rol principal | Enfoque |
|---|---|---:|---|---|
| Dev 1 | **Vanya** | 3–4 h/día | Backend / Seguridad | Auth, Security, pedidos, validaciones, tests backend |
| Dev 2 | **Zeth** | 3–4 h/día | Backend / Datos / Deploy | Neon/Flyway, modelo de datos, menú/franjas, deploy, soporte backend |
| Dev 3 | **Ale** | 1–2 h/día | QA / Front apoyo | Pruebas manuales, accesibilidad/mobile, copy/estados, tareas pequeñas |
| Dev 4 | **Lau** | **sin confirmar** (asignada a front) | Frontend | Integración UI/API, estados carga/error, responsive/mobile-first, UX |

**Capacidad estimada:** Vanya 24–28 h, Zeth 24–28 h, Ale 7–14 h, Lau TBD.  
**Regla Jira:** si una persona termina su tarea, mueve la siguiente de la **Bolsa de tareas** (`TODO`) a `In Progress` y comenta en la tarjeta.

## 2. Convenciones para Jira

### Estados sugeridos
- `To Do` → `In Progress` → `Blocked` → `In Review` (opcional) → `Done`

### Campos sugeridos
- **Assignee:** Vanya / Zeth / Ale / Lau
- **Priority:** P0 (demo), P1 (stretch), P2 (mejora)
- **Estimate:** horas
- **Labels:** `backend`, `frontend`, `auth`, `menu`, `orders`, `admin`, `deploy`, `tests`, `a11y`, `security`, `db`
- **Sprint:** Sprint 1 (4–10 dic)

### Definition of Done (todas las tarjetas)
- [ ] Código/subida en rama o commit.
- [ ] Funciona localmente (o en deploy si aplica).
- [ ] Tiene prueba (unit/integración) o verificación manual documentada.
- [ ] No rompe `/api/v1/health` ni el flujo principal.
- [ ] Si es UI: revisada en móvil y con labels/estados de error básicos.

## 3. Épicas (Jira Epics)

| Epic ID | Épica | Objetivo | Prioridad |
|---|---|---|---|
| E1 | Setup y arquitectura | Proyecto Spring Boot, Neon/Flyway, estructura y contrato API | P0 |
| E2 | Autenticación y seguridad | Login admin, OTP cliente, roles, validaciones | P0 |
| E3 | Menú y horarios | Menú público, publicación admin, franjas/bloqueos | P0 |
| E4 | Pedido normal pickup | Carrito/checkout, creación de pedido, total server-side | P0 |
| E5 | Panel admin | Gestión de pedidos/estado, menú y horarios | P0 |
| E6 | Front integración y UX | Conectar front con API, mobile-first, accesibilidad, cold start | P0 |
| E7 | Pruebas y calidad | JUnit/Mockito/MockMvc, integración, E2E manual | P0 |
| E8 | Deploy y cierre | Deploy free, env vars, README/demo | P0/P1 |

## 4. Desglose diario por persona

> Estimaciones: Vanya/Zeth 3–4 h por día; Ale 1–2 h por día; Lau TBD (asignar bloques de 1–2 h si confirma).

### Día 1 — Vie 4 dic (Setup + contrato)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D1-V1 | Story | Crear proyecto Spring Boot 3 (Java 21, Gradle), estructura de paquetes y configuración base | Vanya | 2.5 h | P0 | E1 | - | App arranca con `./gradlew bootRun` |
| D1-V2 | Task | Exponer `GET /api/v1/health` y manejo base de errores | Vanya | 1 h | P0 | E1 | D1-V1 | Health responde 200; errores con formato JSON |
| D1-Z1 | Story | Configurar PostgreSQL Neon + datasource + perfiles `dev/prod` | Zeth | 2 h | P0 | E1 | D1-V1 | App conecta a Neon en dev |
| D1-Z2 | Task | Configurar Flyway y migración inicial V1 (tablas base) | Zeth | 2 h | P0 | E1 | D1-Z1 | Migración corre en arranque/gradle |
| D1-A1 | Task | Crear checklist de accesibilidad/mobile y guion E2E manual base | Ale | 1 h | P0 | E7/E6 | - | Checklist en docs o comentario Jira |
| D1-A2 | Task | Revisar `front/` e identificar campos/formularios sin labels/errores | Ale | 1 h | P0 | E6 | - | Lista de ajustes UI priorizados |
| D1-L1 | Story | Definir contrato API mínimo (auth, menú, slots, orders, admin) | Lau | 2 h | P0 | E1 | - | Documento/lista de endpoints y JSON |
| D1-L2 | Task | Mapear integración front: qué pantallas llaman a qué endpoints | Lau | 1.5 h | P0 | E6 | D1-L1 | Mapa pantalla→endpoint listo |

**Bolsa Día 1 (si terminan):** README local, seed admin/productos, ajustar labels HTML en front, crear colección Postman básica.

### Día 2 — Sáb 5 dic (Auth + modelo)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D2-V1 | Story | Login admin email+password con BCrypt + Spring Security | Vanya | 2 h | P0 | E2 | D1-V1,D1-Z2 | Admin válido inicia sesión; inválido falla |
| D2-V2 | Task | Endpoints `GET /auth/me` y `POST /auth/logout`; proteger `/admin/**` | Vanya | 1.5 h | P0 | E2 | D2-V1 | No admin recibe 401/403 en rutas admin |
| D2-Z1 | Story | Migraciones/modelos: users, products, menu_days, daily_menu_items, pickup_slots, orders, order_items, auth_otp_codes | Zeth | 2.5 h | P0 | E1/E3/E4 | D1-Z2 | Tablas creadas en Neon |
| D2-Z2 | Task | Seed demo (admin, productos, menú publicado hoy, franjas) | Zeth | 1 h | P0 | E3 | D2-Z1 | Datos demo cargan sin error |
| D2-A1 | Task | Prueba manual login admin (casos ok/error) y reporte | Ale | 1 h | P0 | E7 | D2-V1 | Evidencia en Jira (pasó/falló) |
| D2-A2 | Task | Mejorar mensajes/labels de acceso admin en front | Ale | 1 h | P0 | E6 | D1-A2 | Inputs con label, error visible |
| D2-L1 | Story | Integrar login admin en front (`#login`) contra API | Lau | 2 h | P0 | E6 | D2-V1 | Panel abre solo con login válido |
| D2-L2 | Task | Manejar estados de carga/error/sesión expirada en login admin | Lau | 1 h | P0 | E6 | D2-L1 | UI muestra feedback claro |

**Bolsa Día 2:** tests MockMvc login admin, seed adicional, helper JS `apiClient`, formato de errores en front.

### Día 3 — Dom 6 dic (Menú y franjas)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D3-V1 | Story | Endpoints admin para editar/publicar menú del día | Vanya | 2 h | P0 | E3/E5 | D2-Z1 | Admin puede guardar/publicar menú |
| D3-V2 | Story | Endpoints admin para bloquear/ajustar franjas pickup | Vanya | 1.5 h | P0 | E3/E5 | D2-Z1 | Franja bloqueada queda no disponible |
| D3-Z1 | Story | Endpoint público `GET /menu/today` (solo publicado) | Zeth | 1.5 h | P0 | E3 | D2-Z2 | Home recibe menú publicado |
| D3-Z2 | Story | Endpoint público `GET /pickup-slots?date=` | Zeth | 1.5 h | P0 | E3 | D2-Z2 | Devuelve franjas disponibles/bloqueadas |
| D3-A1 | Task | Prueba manual: publicar menú y bloquear franja | Ale | 1 h | P0 | E7 | D3-V1,D3-V2 | Casos registrados en Jira |
| D3-A2 | Task | Revisión mobile de secciones menú/panel admin | Ale | 1 h | P0 | E6 | D3-L1 | Sin overflow grave en móvil |
| D3-L1 | Story | Conectar home pública a `menu/today` y slots | Lau | 2 h | P0 | E6 | D3-Z1,D3-Z2 | Home muestra datos reales/API |
| D3-L2 | Story | Conectar panel admin para editar/publicar menú y horarios | Lau | 2 h | P0 | E5/E6 | D3-V1,D3-V2 | Admin gestiona menú/franjas desde UI |

**Bolsa Día 3:** validación de fecha/horario negocio, estados vacíos, test authZ admin menú/slots.

### Día 4 — Lun 7 dic (Pedido + OTP cliente)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D4-V1 | Story | OTP cliente request/verify (hash, TTL, intentos, uso único) | Vanya | 2.5 h | P0 | E2 | D2-Z1 | Código válido crea sesión; inválido/expirado falla |
| D4-V2 | Task | `EmailService` híbrida (mock dev + interfaz real prod) | Vanya | 1 h | P0 | E2/E8 | D4-V1 | En dev se genera/envía por mock; prod configurable |
| D4-Z1 | Story | `POST /orders` transaccional: validar items/slot, calcular total server-side, guardar pedido | Zeth | 3 h | P0 | E4 | D3-Z1,D3-Z2 | Pedido se crea con total correcto en BD |
| D4-Z2 | Task | Reglas de validación pedido (qty, slot bloqueado, menú no publicado, pedido vacío) | Zeth | 1 h | P0 | E4/E2 | D4-Z1 | Errores 400/409/422 claros |
| D4-A1 | Task | E2E manual flujo pedido (ok + errores) | Ale | 1.5 h | P0 | E7 | D4-L2 | Guion ejecutado con resultados |
| D4-L1 | Story | Integrar flujo OTP cliente en checkout | Lau | 2 h | P0 | E6/E2 | D4-V1 | Cliente solicita/verifica código desde UI |
| D4-L2 | Story | Integrar creación de pedido y pantalla de confirmación | Lau | 2 h | P0 | E6/E4 | D4-Z1,D4-L1 | Pedido confirmado y visible en UI |

**Bolsa Día 4:** idempotencia básica, test total manipulado, test OTP intentos, mejorar mensajes de carrito vacío.

### Día 5 — Mar 8 dic (Panel pedidos + hardening)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D5-V1 | Story | Admin: listar pedidos y cambiar estado básico | Vanya | 2 h | P0 | E5 | D4-Z1 | Admin ve pedidos y cambia estado permitido |
| D5-V2 | Task | Hardening: validaciones, errores seguros, no exponer datos sensibles | Vanya | 1.5 h | P0 | E2 | D4-V1,D4-Z1 | Respuestas sin stacktrace/secretos |
| D5-Z1 | Story | Tests integración críticos (auth, total, authZ admin, validaciones) | Zeth | 3 h | P0 | E7 | D5-V1 | `./gradlew test` cubre flujos acordados |
| D5-A1 | Task | E2E manual completo (admin + cliente) y bug report | Ale | 1.5 h | P0 | E7 | D5-L1 | Bugs P0 registrados con pasos |
| D5-L1 | Story | Integrar panel de pedidos/estado en front admin | Lau | 2 h | P0 | E5/E6 | D5-V1 | Panel muestra y actualiza estados |
| D5-L2 | Task | Responsive/mobile del panel y checkout (tablas/cards) | Lau | 1.5 h | P0 | E6 | D5-L1 | Usable en móvil |

**Bolsa Día 5:** accesibilidad teclado/foco, loading states, refactor JS fetch, tests faltantes.

### Día 6 — Mié 9 dic (Deploy + estabilización)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D6-V1 | Task | Config producción: CORS/cookies/secretos/health para deploy | Vanya | 2 h | P0 | E8/E2 | D5-V2 | Config prod lista por env vars |
| D6-V2 | Task | Cerrar tests mínimos faltantes y corregir regresiones | Vanya | 1.5 h | P0 | E7 | D5-Z1 | Suite crítica en verde |
| D6-Z1 | Story | Deploy sencillo (Neon + API + front) en plataforma free | Zeth | 3 h | P0 | E8 | D6-V1 | URL funcional o deploy local+guía completa |
| D6-A1 | Task | Smoke test local/deploy + checklist accesibilidad final | Ale | 1.5 h | P0 | E7/E6 | D6-Z1,D6-L1 | Checklist completado |
| D6-L1 | Story | Mitigar cold start en front (ping health, “despertando servidor”, retry) | Lau | 2 h | P0 | E6/E8 | D1-V2 | Usuario ve estado de espera y retry |
| D6-L2 | Task | Pulido UX (errores, vacíos, confirmación, mobile) | Lau | 1.5 h | P0 | E6 | D5-L2 | Flujo demo sin bloqueos UI |

**Bolsa Día 6:** README deploy, captura de variables env, fix bugs P0, fallback email documentado.

### Día 7 — Jue 10 dic (Cierre/demo)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D7-V1 | Task | Bugfix P0 backend y verificación seguridad básica | Vanya | 2 h | P0 | E2/E4/E5 | D6-A1 | Sin bugs críticos backend |
| D7-Z1 | Task | Verificar seed demo, env vars y estabilidad deploy/local | Zeth | 2 h | P0 | E8 | D6-Z1 | Demo reproducible |
| D7-A1 | Task | Guion E2E manual final + evidencia de pruebas | Ale | 1.5 h | P0 | E7 | D6-A1 | Documento/issue con pasos y resultado |
| D7-L1 | Task | Pulido visual final mobile y flujo demo | Lau | 1.5 h | P0 | E6 | D6-L2 | Demo fluida en móvil/desktop |
| D7-ALL | Task | Ensayo demo (15–20 min) y congelación | Vanya/Zeth/Ale/Lau | 1 h | P0 | E8 | todas P0 | Demo completa ejecutada |

**Bolsa Día 7 (solo si P0 cerrado):** historial cliente, duplicar menú de ayer, confirmación por email.

## 5. Bolsa de tareas (tomar si terminas antes)

### P0 — Prioridad para desbloquear/demo
| ID | Tarea | Owner sugerido | Est. | Labels |
|---|---|---|---:|---|
| B-P0-01 | Agregar tests de cálculo de total manipulado | Vanya/Zeth | 1 h | `tests,orders,security` |
| B-P0-02 | Agregar tests de authZ admin (`/admin/**`) | Vanya | 1 h | `tests,auth,security` |
| B-P0-03 | Agregar tests OTP expirado/intentos | Vanya/Zeth | 1 h | `tests,auth` |
| B-P0-04 | Agregar tests de validaciones (qty/slot vacío) | Zeth | 1 h | `tests,orders` |
| B-P0-05 | Mejorar mensajes de error accesibles en forms | Lau/Ale | 1 h | `frontend,a11y` |
| B-P0-06 | Añadir loading/empty states en home/checkout/panel | Lau | 1–2 h | `frontend` |
| B-P0-07 | Revisar navegación por teclado y foco visible | Ale/Lau | 1 h | `a11y,frontend` |
| B-P0-08 | README local (setup, env vars, seed, comandos) | Zeth/Ale | 1 h | `docs,deploy` |
| B-P0-09 | Guion E2E manual en `docs/` | Ale | 1 h | `tests,docs` |
| B-P0-10 | Verificar que no se loguean OTP/passwords/tokens | Vanya/Zeth | 0.5 h | `security` |

### P1 — Stretch (solo si P0 está estable)
| ID | Tarea | Owner sugerido | Est. | Labels |
|---|---|---|---:|---|
| B-P1-01 | Historial cliente (`/orders/mine`) | Zeth/Vanya | 2–3 h | `orders,frontend` |
| B-P1-02 | Duplicar menú de ayer | Zeth | 1–2 h | `menu,admin` |
| B-P1-03 | Cambio de estado avanzado/reglas completas | Vanya | 1–2 h | `orders,admin` |
| B-P1-04 | Deploy completo con mismo origen | Zeth/Lau | 2–3 h | `deploy` |
| B-P1-05 | Confirmación de pedido por email real | Vanya/Zeth | 1–2 h | `email` |

## 6. Dependencias críticas (para Jira)

- **D1-V1/D1-Z1** bloquea casi todo backend.
- **D2-V1** bloquea panel admin real.
- **D3-Z1/D3-Z2** bloquean integración pública de menú/slots.
- **D4-V1 + D4-Z1** bloquean checkout funcional.
- **D5-V1** bloquea gestión de pedidos en panel.
- **D6-V1** bloquea deploy.

## 7. Riesgos y mitigación

| Riesgo | Impacto | Mitigación | Owner |
|---|---|---|---|
| Dev 4 no confirma disponibilidad | Retraso en front | Lau tiene tareas front preasignadas; Vanya/Zeth/Ale pueden tomar bolsa | Todos |
| Capacidad baja (1–2 h Ale) | Menos margen | Tareas pequeñas y QA/accesibilidad; evitar bloquearla | Ale/PM |
| Cold start en deploy free | Demo lenta | Ping health + mensaje “despertando servidor” | Lau/Zeth |
| Email sandbox sin dominio | OTP no llega a cualquier correo | Opción híbrida; probar con correos verificados | Vanya |
| Tiempo insuficiente | No llega P0 | Aplicar recorte 4A-1 (deploy completo → historial → estado avanzado) | Todos |

## 8. Checklist de cierre para Jira

- [ ] P0 completo o recorte 4A-1 aplicado.
- [x] Tests mínimos críticos en verde (133 tests en 18 clases, H2).
- [ ] Guion E2E manual ejecutado en deploy (guía actualizada; pendiente pasada de QA/Ale).
- [x] Credenciales demo/admin listas (`admin@caretto.com / Admin123!`; cambiar si la URL queda pública).
- [x] URL deploy documentada (`https://caretto-web.pages.dev` + `https://caretto-atelier.onrender.com`).
- [ ] Bugs críticos cerrados.

