# Caretto · Plan de sprint de 1 semana (ajustado)

**Objetivo:** demo funcional para 1 semana (ideal **10 dic 2026 o antes**) con foco en **funcionalidad, seguridad, accesibilidad/mobile-first y tests robustos mínimos**.  
**Base:** este documento ajusta el plan original (`docs/PLAN_SPRINT.md`) a las restricciones reales del equipo y al stack confirmado.

---

## 0. Resumen ejecutivo (acordado)

- **Demo P0**: menú público del día, pedidos normales para **recoger en tienda**, y panel admin para **modificar/publicar menú y horarios/franjas** (y ver pedidos con cambio de estado básico).
- **Fuera de esta demo (Capa 2)**: pedido personalizado y envíos.
- **Stack**: Front **HTML/CSS/JS/Bootstrap** (evolucionar `front/` existente). Back **Java 21 + Spring Boot 3 + Gradle + Spring Security**. BD **PostgreSQL en Neon** (0 MXN).
- **Deploy**: **sí, prioritario** (0 MXN). Priorizar deploy sencillo; ideal deploy completo (front + API + Neon). Si falta tiempo, aplicar recorte 4A-1.
- **Auth**: admin con email + contraseña hasheada. Cliente por **código enviado por email (sin password)** con enfoque **híbrido** (`EmailService` mock en dev + proveedor real en prod/configurable); en demo desplegada el código debe llegar a **email real** (sin dominio, asumir sandbox/tier free).
- **Pruebas**: mínimo robusto con **JUnit 5 + Mockito + Spring Boot Test/MockMvc + BD de test** (H2 modo PostgreSQL recomendado). E2E manual. Sin E2E automatizado por ahora.

---

## 1. Alcance

### 1.1 P0 (obligatorio para demo)
- **Home pública**: ver menú del día publicado (`/menu/today`) y horarios/franjas disponibles.
- **Pedido normal (pickup)**:
  - seleccionar productos del menú publicado,
  - carrito,
  - elegir franja de recogida,
  - identificar cliente por email + código (OTP),
  - crear pedido,
  - ver confirmación.
- **Cálculo de totales en servidor**: el API calcula precios/totales desde BD; el cliente no puede manipular precios.
- **Panel admin** (protegido):
  - login admin (email + contraseña),
  - ver pedidos,
  - cambiar estado básico (`pending`, `confirmed`, `ready`, `delivered`, `cancelled` con reglas mínimas),
  - editar/publicar menú del día,
  - gestionar horarios/franjas (bloquear/desbloquear/ajustar capacidad básica).
- **Datos demo/seed**: admin, productos, menú del día, franjas, pedidos de ejemplo.
- **Seguridad base**: validación server-side, authN/authZ, no IDOR, no SQL injection, manejo seguro de errores, secretos por env vars.
- **Accesibilidad/mobile-first**: buenas prácticas (labels, foco visible, teclado básico, mensajes de error claros, responsive).

### 1.2 P1 / stretch (solo si hay tiempo)
- Historial cliente (mis pedidos).
- Duplicar menú de ayer.
- Deploy completo más pulido (dominio/UX cold start mejorada).
- Email transaccional extra (confirmación de pedido).

### 1.3 Fuera de alcance (esta semana)
- Pedido personalizado.
- Envío a domicilio.
- Pagos/pasarela.
- E2E automatizado (Playwright/Cypress).
- Notificaciones SMS/WhatsApp/push.
- Multi-sucursal/inventario avanzado.

### 1.4 Orden de recorte (4A-1)
Si falta tiempo, recortar en este orden:
1. **Deploy completo** (entregar local impecable + guía de deploy).
2. **Historial cliente**.
3. **Cambio de estado avanzado** (dejar cambio de estado básico o vista de pedidos).

**Nunca recortar:** authZ server-side, validación, cálculo de total en servidor, límites de OTP/rate limit básico, tests mínimos de flujos críticos, manejo seguro de secretos/errores.

---

## 2. Stack y arquitectura

### 2.1 Stack confirmado
- **Backend**: Java 21, Spring Boot 3, Gradle, Spring Security, Spring Web, Validation, Spring Data JPA, Flyway, PostgreSQL Driver.
- **BD**: PostgreSQL (Neon, plan free). 
- **Frontend**: HTML/CSS/JS/Bootstrap existente en `front/` (sin migrar framework).
- **Tests**: JUnit 5, Mockito, Spring Boot Test, MockMvc, H2 (PostgreSQL mode) para integración rápida; E2E manual.
- **Deploy**: plataforma Java free (definir Día 1: Render/Koyeb/Fly.io/Cloud Run según facilidad y 0 MXN) + Neon. Aceptado cold start.

### 2.2 Arquitectura (simple, mantenible)
```text
[Front estático HTML/CSS/JS/Bootstrap]
        |  HTTPS (fetch JSON, cookies/sesión)
        v
[Spring Boot API /api/v1]
  |- Auth (admin login, customer OTP request/verify, me/logout)
  |- Menu (público)
  |- Orders (cliente)
  |- Admin (menú, franjas, pedidos)
  |- EmailService (mock/dev | real/prod)
        |
        v
[PostgreSQL Neon]  (Flyway migrations + seed)
```

### 2.3 Estructura sugerida del repo
```text
caretto/
├── front/                         # existente (evolucionar)
│   ├── index.html
│   ├── css/
│   ├── js/
│   └── vendor/
├── backend/                       # nuevo
│   ├── build.gradle
│   ├── settings.gradle
│   ├── src/main/java/com/caretto/
│   │   ├── config/
│   │   ├── security/
│   │   ├── auth/
│   │   ├── menu/
│   │   ├── orders/
│   │   ├── admin/
│   │   ├── common/                # errores, utilidades, validación
│   │   └── integration/email/     # EmailService + implementaciones
│   ├── src/main/resources/
│   │   ├── application.yml
│   │   ├── application-dev.yml
│   │   ├── application-prod.yml
│   │   └── db/migration/          # Flyway (V1__init.sql, V2__seed.sql...)
│   └── src/test/java/com/caretto/
├── docs/
│   └── PLAN_SPRINT.md
└── README.md
```

### 2.4 Decisiones técnicas clave
- **Moneda**: enteros en centavos (`total_cents`) para evitar floats.
- **Fuente de verdad de precios**: BD/menú del día en servidor.
- **IDs públicos**: UUID/ULID string para exponer en API; IDs internos numéricos en BD.
- **Timezone de negocio**: `America/Mexico_City` para cálculo de “menú de hoy” y franjas.
- **CORS/CSRF**: configurar según despliegue. Si front y API quedan en mismo origen, simplificar CORS. Si están separados, CORS allowlist explícita + estrategia de sesión/CSRF adecuada.
- **Cold start (deploy free)**: front muestra estado “Despertando servidor…” y hace ping a `GET /api/v1/health` con reintentos/backoff antes de fallar.
- **Errores API**: formato consistente `{ "error": { "code", "message", "details", "requestId" } }` sin stacktrace al cliente.

---

## 3. Modelo de datos (PostgreSQL / Neon)

> Ajustar el DDL original (MySQL) a PostgreSQL. Usar Flyway.

### 3.1 Tablas mínimas
> **Estado real:** lo implementado en `backend/.../db/migration/V1__init.sql` (más V2–V6) es la fuente de verdad; se lista aquí el esquema real, no el DDL original.
- `users` (id, public_id, email unique, rol `CUSTOMER|ADMIN`, password_hash nullable, preferences jsonb, created_at, updated_at).
- `auth_otp_codes` (id, user_id FK, code, expires_at, is_used).
- `auth_sessions` o tokens de refresh (si se usa refresh); alternativo MVP: sesión server-side/JWT corto con revocación simple. *(pendiente)*
- `products` (id, name, description, **base_price NUMERIC(10,2)**, image_url, attributes jsonb, is_active). *Sin `price_cents`: los precios van en MXN, igual que en la API.*
- `menu_days` (id, menu_date unique, is_published, created_at).
- `daily_menu_items` (id, menu_day_id FK, product_id FK, **stock_limit INTEGER**, **price_override NUMERIC(10,2) nullable**, unique(menu_day_id, product_id)). *No hay `sold_qty`: lo vendido se calcula con `SUM(order_items.quantity)`.*
- `pickup_slots` (id, slot_date, slot_time, **max_capacity**, **current_orders**, is_blocked (V2), unique(slot_date, slot_time)).
- `orders` (id, public_id, user_id FK, slot_id FK, status, total NUMERIC(10,2), note (V5), customer_name/phone/email (V6), created_at, updated_at).
- `order_items` (id, order_id FK, product_id FK, product_name snapshot (V3), quantity, unit_price NUMERIC(10,2), subtotal NUMERIC(10,2)).
- `audit_log` (opcional P1, recomendado) para acciones admin/auth sensibles. *(pendiente)*

### 3.2 Reglas de datos
- `order_items` guarda **snapshot** de nombre/precio.
- No borrar pedidos; cancelar por estado.
- Stock/cupo se valida en transacción al crear pedido.
- Códigos OTP se guardan **hasheados** (nunca texto plano).

---

## 4. API mínima (v1)

Base: `/api/v1`

### 4.1 Auth
- `POST /auth/customer/request-code` `{ email }` → siempre respuesta genérica (no enumerar cuentas).
- `POST /auth/customer/verify-code` `{ email, code }` → crea sesión cliente.
- `POST /auth/admin/login` `{ email, password }` → sesión admin.
- `POST /auth/logout`
- `GET /auth/me`

### 4.2 Público
- `GET /menu/today`
- `GET /pickup-slots?date=YYYY-MM-DD`

### 4.3 Cliente (autenticado)
- `POST /orders` (crea pedido pickup; total calculado server-side).
- `GET /orders/mine` (P1/historial; puede recortarse).
- `GET /orders/{publicId}` (solo dueño o admin).

### 4.4 Admin (ROLE_ADMIN)
- `GET /admin/orders?date=YYYY-MM-DD`
- `PATCH /admin/orders/{publicId}/status`
- `GET /admin/menu/{date}`
- `PUT /admin/menu/{date}` (editar/publicar)
- `PUT /admin/pickup-slots/{date}` o `PATCH /admin/pickup-slots/{id}` (bloquear/ajustar)

### 4.5 Validaciones mínimas
- Email válido.
- OTP 6 dígitos, TTL, máximo intentos, cooldown/rate limit básico.
- `qty` entero >=1 y límite razonable (ej. 20).
- fecha/franja válida, no pasada, no bloqueada, con cupo.
- pedido con al menos 1 item.
- transición de estado permitida.

---

## 5. Flujos de autenticación

### 5.1 Cliente (código por email, sin password) — Opción C híbrida
1. Cliente ingresa email.
2. API genera código 6 dígitos, guarda hash + expiración + intentos.
3. `EmailService`:
   - **dev**: mock/log (y opcionalmente consola de dev) para pruebas.
   - **prod**: proveedor real (Resend/Brevo SMTP/API free tier; sin dominio, sandbox). Si no hay config, fallback controlado (no exponer código públicamente).
4. Cliente ingresa código; API valida y crea sesión.
5. Front continúa checkout.

**Reglas**: no enumerar usuarios, mismo mensaje “si el correo es válido…”, límite de intentos/reenvío, OTP de un solo uso, expira (ej. 10 min).

### 5.2 Admin
- Login email+password (BCrypt).
- Spring Security con rol `ADMIN`.
- Endpoints `/api/v1/admin/**` requieren admin.
- Seed admin inicial por variables de entorno.

### 5.3 Decisión pendiente de implementación (Día 1)
- **Sesión**: cookie HttpOnly + sesión/JWT según conveniencia del equipo; mantener simple y seguro.
- Si front/API en dominios distintos, definir CORS + cookie SameSite/Secure/CSRF explícitamente.

---

## 6. Deploy (0 MXN)

### 6.1 Objetivo
- **Ideal**: front + API desplegados + Neon.
- **Mínimo aceptable**: local impecable + deploy sencillo en progreso.

### 6.2 Plan de despliegue
- **DB**: Neon PostgreSQL (free).
- **API Java**: plataforma free (evaluar Día 1: Koyeb/Render/Fly.io/Cloud Run). Criterios: 0 MXN, soporte Java/Gradle/Docker, fácil config de env vars.
- **Front**: puede servirse como estático (GitHub Pages/Netlify) o desde Spring Boot; elegir la opción más simple para mismo origen.
- **Cold start**: aceptado. Mitigar en front con banner/loader y ping a `/api/v1/health`.

### 6.3 Variables de entorno (mínimas)
- `SPRING_PROFILES_ACTIVE`
- `DATABASE_URL` / `SPRING_DATASOURCE_*`
- `APP_TIMEZONE=America/Mexico_City`
- `ADMIN_EMAIL` / `ADMIN_PASSWORD`
- `JWT_SECRET` o secreto de sesión
- `EMAIL_PROVIDER` (`mock|resend|brevo|smtp`)
- `EMAIL_API_KEY` / `SMTP_*` (si aplica)
- `APP_BASE_URL` / `CORS_ALLOWED_ORIGINS`

---

## 7. Pruebas y calidad (mínimo robusto)

### 7.1 Obligatorio (P0)
- **JUnit 5 + Mockito**: servicios de auth, cálculo de total, validaciones, transición de estado.
- **MockMvc / Spring Boot Test**: endpoints críticos.
- **Integración con BD de test**: H2 PostgreSQL mode (o Testcontainers si ya está fácil).
- **E2E manual**: guion paso a paso (cliente compra, admin gestiona).

### 7.2 Flujos que deben tener tests (acordado)
1. **Auth**: login admin correcto/incorrecto; OTP request/verify; OTP expirado o intentos excedidos.
2. **Cálculo de total server-side**: el total se calcula con precios de BD/menú; payload manipulado no altera total.
3. **Autorización admin**: usuario no admin/no autenticado no accede a `/admin/**`.
4. **Validaciones**: qty inválida, campos faltantes, fecha/franja inválida, pedido vacío.

### 7.3 Criterios de calidad
- Tests verdes en CI/local (`./gradlew test`).
- Sin secretos en repo.
- Errores claros y accesibles en UI.
- Mobile-first en vistas principales.
- Revisar checklist de seguridad antes de demo.

---

## 8. Seguridad (no negociable)

1. **AuthZ server-side**: Spring Security en rutas admin; nunca confiar en rol del front.
2. **Validación**: Bean Validation + reglas de negocio en servicio.
3. **No IDOR**: pedidos de cliente filtrados por identidad autenticada.
4. **Totales en servidor**: recalcular desde BD.
5. **OTP seguro**: hash, TTL, intentos, cooldown/rate limit, respuesta genérica.
6. **Passwords admin**: BCrypt (o Argon2 si se configura), nunca texto plano.
7. **Errores**: sin stacktraces/datos sensibles al cliente.
8. **SQLi**: JPA parametrizado / queries seguras.
9. **Sesión/cookies**: HttpOnly, Secure en prod, SameSite apropiado.
10. **Logs**: no registrar OTPs, passwords, tokens ni secretos.

---

## 9. Plan de trabajo (7 días) — capacidad real

### 9.1 Disponibilidad (confirmada/parcial)
| Dev | Disponibilidad | Asignación inicial |
|---|---:|---|
| Dev 1 | 3–4 h/día | **Backend/Seguridad** (auth, pedidos, validaciones) |
| Dev 2 | 3–4 h/día | **Backend/Datos/Deploy** (Neon, Flyway, menú/franjas, deploy) |
| Dev 3 | 1–2 h/día | **QA/Front apoyo** (tests manuales, accesibilidad, copy/estados, tareas pequeñas) |
| Dev 4 | **no respondió** | **Front (actividades asignadas por defecto)**: integración UI/API, estados carga/error, mobile-first/accesibilidad |

**Total confirmado:** 7.5–10 h/día (sin Dev 4) = 52–70 h/semana.  
**Si Dev 4 aparece (1–2 h):** +7–14 h. **Si Dev 4 aparece (3–4 h):** +21–28 h.

### 9.2 Regla de operación (importante)
- Trabajo por **lista compartida** (WA/checklist) con estado: `TODO`, `DOING`, `BLOCKED`, `DONE`.
- Cada tarea diaria tiene **dueño principal**.
- **Si terminas antes**, toma la siguiente tarea en este orden:
  1. Desbloquear una tarea `BLOCKED`.
  2. Tarea P0 del día sin dueño.
  3. Tests faltantes de flujos obligatorios.
  4. Accesibilidad/mobile polish.
  5. Deploy/README.
- Avisar por WA: “tomo tarea X”.
- No dejar trabajo sin nota de cómo probarlo.

### 9.3 Cronograma (Día 1 = Vie 4 dic, objetivo demo Jue 10 dic)

#### Día 1 (Vie 4 dic) — Setup + contrato
- **Dev 1 (Back/Seguridad)**: iniciar proyecto Spring Boot/Gradle/Java 21, config perfiles, health endpoint, estructura paquetes.
- **Dev 2 (Back/Datos/Deploy)**: crear Neon Postgres, configurar datasource/Flyway, migración inicial.
- **Dev 3 (QA/Front apoyo)**: checklist accesibilidad/mobile y guion E2E manual base; revisar `front/` para puntos de integración.
- **Dev 4 (Front, por defecto)**: definir contrato API mínimo (endpoints/JSON) y mapa de integración en `front/js` (qué llamadas se harán).
- **Si terminas**: README local, seed inicial, etiquetas/ids HTML para accesibilidad.

**Hito:** app arranca local, conecta a BD, `/api/v1/health` OK.

#### Día 2 (Sáb 5 dic) — Auth + modelo
- **Dev 1**: login admin + BCrypt + Spring Security + `/auth/me` + reglas de rol.
- **Dev 2**: migraciones/tablas users/products/menu/slots/orders/otp + seed demo.
- **Dev 3**: pruebas manuales de auth admin; revisar mensajes de error y labels en login.
- **Dev 4 (Front)**: integrar login admin en panel; estados de carga/error.
- **Si terminas**: tests MockMvc de auth admin y acceso no autorizado.

**Hito:** admin entra al panel; rutas admin protegidas.

#### Día 3 (Dom 6 dic) — Menú y franjas
- **Dev 1**: endpoints admin menú/franjas (editar/publicar/bloquear) + validaciones.
- **Dev 2**: endpoints públicos menú del día y slots; seed de menú publicado.
- **Dev 3**: test manual de publicación de menú y bloqueo de franja; checklist mobile.
- **Dev 4 (Front)**: conectar home pública y panel admin a menú/franjas reales.
- **Si terminas**: test de authZ admin para endpoints de menú/franjas.

**Hito:** admin publica menú y bloquea franja; home lo refleja.

#### Día 4 (Lun 7 dic) — Pedido normal + OTP cliente
- **Dev 1**: OTP cliente (request/verify), hash/TTL/intentos, servicio de sesión cliente; tests auth OTP.
- **Dev 2**: `POST /orders` transaccional con total server-side, validación de slot/stock/cupo.
- **Dev 3**: pruebas manuales de flujo pedido (happy path + errores); validar accesibilidad del checkout.
- **Dev 4 (Front)**: integrar checkout: solicitar código, verificar, crear pedido, confirmación; estado “cargando”.
- **Si terminas**: tests de cálculo total y payload manipulado.

**Hito:** cliente hace pedido pickup y ve confirmación.

#### Día 5 (Mar 8 dic) — Panel pedidos + estados + hardening
- **Dev 1**: listado admin de pedidos + cambio de estado básico + reglas mínimas.
- **Dev 2**: refuerzo transaccional/validaciones, logs seguros, manejo de errores API.
- **Dev 3**: E2E manual completo; reporte de bugs P0.
- **Dev 4 (Front)**: panel de pedidos/estados; mejoras mobile-first (tablas/cards responsive).
- **Si terminas**: tests de autorización admin y validaciones faltantes.

**Hito:** flujo principal demo completo en local.

#### Día 6 (Mié 9 dic) — Tests + deploy
- **Dev 1**: cerrar tests críticos (auth, total, authZ, validaciones).
- **Dev 2**: deploy sencillo (Neon + API + front), variables de entorno, healthcheck.
- **Dev 3**: smoke test en deploy/local, accesibilidad final, guía demo.
- **Dev 4 (Front)**: manejo cold start (ping health + “despertando servidor…” + retry/backoff), pulido UX.
- **Si terminas**: fix bugs P0, README de ejecución.

**Hito:** deploy sencillo funcionando o local impecable con pasos de deploy.

#### Día 7 (Jue 10 dic) — Cierre/demo
- **Todos**: bugfix P0, congelar demo, datos seed limpios.
- **Dev 3/Dev 4**: guion E2E manual final y checklist visual mobile.
- **Dev 1/Dev 2**: verificar seguridad básica y configuración.
- **Entrega**: demo + credenciales admin demo + pasos de ejecución.

---

## 10. E2E manual (mínimo)

1. **Admin login**: credencial válida entra; inválida muestra error.
2. **Publicar menú**: admin publica menú y home lo muestra.
3. **Bloquear franja**: franja bloqueada no disponible para pedido.
4. **Pedido cliente**: solicita código, verifica, agrega productos, elige franja, confirma; total correcto.
5. **Panel admin**: ve pedido nuevo y cambia estado.
6. **No autorizado**: usuario sin sesión/admin no accede a `/admin/**`.
7. **Mobile**: flujo completo usable en pantalla pequeña.

---

## 11. Backlog visible (para tomar tareas)

### Bolsa P0 (si alguien termina antes)
- [ ] Endpoint/servicio de health + ping front.
- [ ] Mensajes de error accesibles en formularios.
- [ ] Loading/skeleton en home, checkout y panel.
- [ ] Tests: total manipulado.
- [ ] Tests: admin sin auth.
- [ ] Tests: OTP inválido/expirado.
- [ ] Seed demo reproducible.
- [ ] README local (levantar backend, front, env vars).

### Bolsa P1 (solo si P0 estable)
- [ ] Historial cliente.
- [ ] Duplicar menú de ayer.
- [ ] Confirmación email pedido.
- [ ] Deploy completo con mismo origen.

---

## 12. Definición de “listo para demo”

La demo se considera lista cuando:
- Se puede levantar localmente (y/o URL deploy sencilla) sin pasos ocultos.
- Un evaluador puede ver menú público, hacer pedido pickup, y admin puede gestionar menú/franjas/pedidos.
- Los tests mínimos pasan.
- No hay fallas críticas de authZ/validación/total.
- La UI es usable en móvil y cumple buenas prácticas básicas de accesibilidad.
- Existe guion manual de demo y credenciales de prueba.

---

## 13. Pendientes por confirmar

- Disponibilidad de **Dev 4** (horas y fortaleza front/back). Mientras tanto: asignada a front.
- Plataforma final de deploy free (Día 1).
- Proveedor email real para prod (Resend/Brevo/SMTP) y si habrá correos verificados en sandbox.
- Estrategia de sesión final (cookie/JWT) según despliegue same-origin/cross-origin.
- Capacidad por franja y política final de cancelación (si se muestra en UI).
