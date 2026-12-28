# Caretto · tienda en línea (MVP demo)

Aplicación web de Caretto: menú público, pedido con recogida en tienda (verificación OTP por correo) y panel interno para administrar pedidos, menú del día y franjas de recogida.

- **Front:** HTML + CSS + JavaScript (módulos ES) + Bootstrap 5, en `front/`.
- **API:** Java 21 + Spring Boot 4.2 + Gradle + Spring Security (JWT) + JPA + Flyway + PostgreSQL (Neon), en `backend/app/`.
- **Contrato:** `docs/api-design.md` y `docs/openapi.yaml`.
- **Mock de desarrollo:** `tools/dev-server.mjs` (sirve `front/` y simula `/api/v1` en el mismo origen).

## Inicio rápido (mock, sin credenciales)

Requisitos: Node.js 20+.

```powershell
node tools/dev-server.mjs
```

Abre **http://localhost:5500**.

- Login admin: `admin@caretto.com / Admin123!`
- OTP de cliente: escribe cualquier correo en `#pedido`, pulsa **Enviar código de verificación** y toma el código de 6 dígitos que aparece en la terminal (`[OTP mock] Código para …: NNNNNN`).
- Más casos del mock (rate limit, error 500, rol CUSTOMER, cold start simulado, sin menú) en `docs/GUIA_PRUEBAS_MANUALES.md`.

## Backend real (local + Neon)

Requisitos: Java 21 y acceso a Neon. Detalle paso a paso en `docs/GUIA_CORRER_BACKEND.md`.

```powershell
cd backend\app
$env:DB_URL="jdbc:postgresql://<host>.neon.tech:5432/neondb?sslmode=require"
$env:DB_USERNAME="neondb_owner"
$env:DB_PASSWORD="<password>"
.\gradlew.bat bootRun
```

En otra terminal, sirve el front con proxy a Spring (evita CORS):

```powershell
$env:API_PROXY="http://localhost:8080"
node tools/dev-server.mjs
```

Credenciales demo del seed `V4`: `admin@caretto.com / Admin123!`. En dev, el OTP se imprime en la consola de Spring (`[email mock] Codigo OTP para …`).

## Pruebas

```powershell
# Backend: JUnit 5 + Mockito + MockMvc + H2 (modo PostgreSQL), sin credenciales
cd backend\app
.\gradlew.bat test --console=plain
```

- Suite backend actual: **133 tests en 18 clases** (0 fallos).
- Pruebas manuales guiadas (mock, backend real, cold start, Formspree, admin, sesiones, móvil): **`docs/GUIA_PRUEBAS_MANUALES.md`**.
- Pruebas E2E de API contra Neon (curl + SQL): **`docs/GUIA_E2E_NEON.md`**.

## Funcionalidad

- **Público:** home con menú del día real, carrito persistente, franjas de recogida reales (`slot_id`, cupo y bloqueos) y estado vacío cuando no hay menú publicado.
- **Checkout:** OTP obligatorio por correo antes de confirmar (`request-code` / `verify-code`); `POST /orders` exige JWT de cliente; errores traducidos por `code` (`SLOT_FULL`, `INSUFFICIENT_STOCK`, `INVALID_OTP`…).
- **Panel admin:** login real con JWT `ADMIN`; pedidos del día con transiciones permitidas (`PENDING → PREPARING → READY → PAID → DELIVERED`, con cancelación que libera cupo), editor de menú por fecha (stock, precio del día, publicado/borrador) y gestión de franjas (capacidad, bloqueo, desbloquear todas).
- **Sesiones separadas:** el token de admin (`localStorage.token`) y el de cliente (`caretto.customer.token`) conviven sin pisarse; un 401 limpia solo la sesión correspondiente.
- **Cold start (E6-05):** al iniciar se consulta `GET /api/v1/health` con reintentos/backoff creciente (2 s, 4 s, 8 s, 10 s, 15 s…; hasta ~2 min) y banner "Despertando servidor, puede tardar unos segundos.", con botón **Reintentar** si se agotan los intentos.
- **Cotización (Formspree):** modal del pie; si `front/index.html` aún tiene `TU_ID_AQUI`, muestra un aviso y no envía nada. Sustituye `TU_ID_AQUI` por el ID real de Formspree para activarlo.

## Formspree

En `front/index.html`, dentro de `<form id="formCotizacion" action="https://formspree.io/f/TU_ID_AQUI">`, reemplaza `TU_ID_AQUI` por el ID de tu formulario (`https://formspree.io/f/<ID>`). No cambies los `name` de los campos. El front valida el `action` antes de enviar.

## Deploy

Guía completa en **`docs/GUIA_DEPLOY.md`** (stack: **Cloudflare Pages + Render + Neon + Flyway**):

- **Frontend:** `front/` estático en Cloudflare Pages (CDN global, sin build, output directory `front`). La Pages Function `functions/api/[[path]].js` reenvía `/api/*` por HTTPS a Render en el mismo origen, sin CORS (configura `API_ORIGIN` en Pages).
- **Backend:** Render Free Web Service desde `backend/app/Dockerfile` (multi-stage Java 21): 512 MB RAM, 750 h/mes, se suspende a los 15 min de inactividad y despierta en ~1 min; health check `/api/v1/health`; `application-prod.yml` con `server.port: ${PORT:8080}` y `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0` recomendado.
- **Base de datos:** Neon PostgreSQL con `DB_URL` (pooled) para la app y `FLYWAY_URL` (directo) para migraciones; **Flyway** aplica `V1`–`V7` al arrancar Spring Boot.
- Variables de producción: `DB_URL`, `FLYWAY_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET` (≥32 caracteres), `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY`, `EMAIL_FROM`.
- No se ha ejecutado un deploy real todavía: requiere cuentas y credenciales.

## Estructura

```text
front/                  HTML, CSS, JS, assets (tienda + panel + login)
functions/api/[[path]].js  Pages Function de Cloudflare: proxy /api/* → Render
backend/app/            API Spring Boot, migraciones Flyway V1–V7, tests, Dockerfile
tools/dev-server.mjs    Servidor de desarrollo: front + mock API (o proxy al backend)
docs/                   Contrato, guías de backend/E2E/pruebas manuales/deploy y QA histórico
archivos_compartidos_cliente/  Paleta, logo y fuentes del cliente
```

## Licencias de fuentes

- **Fraunces** y **Plus Jakarta Sans**: SIL Open Font License 1.1 (subconjuntos latin servidos localmente).
- **Dacherry** (Khurasan Studio): gratuita para uso personal y comercial según su licencia; detalle y enlaces en `front/assets/fonts/README.md`.

## Pendientes conocidos

- **ID real de Formspree** (lo aporta el cliente).
- **Deploy real y E2E contra Neon con credenciales** (configuración y guías listas).
- El cambio de estado `INVALID_STATUS_TRANSITION` y `CAPACITY_BELOW_CURRENT` responde `400` según `api-design.md` §5.4/§5.6 y `openapi.yaml`; la tabla general menciona `409` (inconsistencia documentada del contrato).
- La rama `moscas` tiene los cambios de los Bloques 1–4 sin commitear al momento de escribir esta guía.
