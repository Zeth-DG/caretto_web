# Guía E2E contra Neon (API + SQL)

**Propósito:** comprobar que el backend real, contra la base de Neon, cumple el contrato (`docs/openapi.yaml`) en menú, franjas, OTP, pedidos, JWT y `admin/**`.

**Quién la corre:** cualquiera con credenciales. **Nadie sube credenciales al repo**: se usan variables de entorno (ver `docs/GUIA_CORRER_BACKEND.md`).

**Duración estimada:** 30–45 min.

**Pre-requisito de lectura:** `docs/GUIA_CORRER_BACKEND.md`. Para las pruebas de UI sobre este backend, usa `docs/GUIA_PRUEBAS_MANUALES.md` (modo B).

---

## 0. Estado actual del backend

| Flujo | ¿Se prueba aquí? | Notas |
|---|---|---|
| `GET /health`, `GET /menu/today`, `GET /pickup-slots` | **Sí** | Públicos (`permitAll`) |
| OTP de cliente, `POST /orders`, `/auth/me`, `/auth/logout` | **Sí** | `POST /orders` exige **JWT de cliente** (`Authorization: Bearer`) |
| Login admin y `/admin/**` | **Sí** | Exige **JWT con rol `ADMIN`**; sin token → `401`, rol insuficiente → `403` |
| Migraciones | **V1–V7** | `V7` amplía el hash OTP y añade `attempts`/`created_at` |

> **Ya no existe el `permitAll` temporal de `POST /orders`.** Si llamas sin token obtienes `401 UNAUTHORIZED` en JSON; es lo esperado.
>
> El OTP en dev se imprime en la consola de Spring (`EMAIL_PROVIDER=mock`, `app.email.log-code=true`): busca `[email mock] Codigo OTP para <correo>: <6 dígitos>`. Con `EMAIL_PROVIDER=resend` llega al correo configurado.

---

## 1. Preparación

### 1.1 Variables de entorno

En PowerShell (una sola sesión; se pierden al cerrar la terminal):

```powershell
$env:DB_URL="jdbc:postgresql://<host>.neon.tech:5432/neondb?sslmode=require"
$env:DB_USERNAME="neondb_owner"
$env:DB_PASSWORD="<password>"
# Opcionales en dev (hay default local / mock de correo):
# $env:JWT_SECRET="<secreto-de-32-o-mas-caracteres>"
# $env:EMAIL_PROVIDER="mock"
# $env:EMAIL_LOG_CODE="true"
```

> Para migraciones en Neon usa el endpoint **directo** (sin `-pooler`) en `DB_URL` o define `FLYWAY_URL`.

### 1.2 Fecha de hoy

```powershell
$HOY  = (Get-Date).ToString("yyyy-MM-dd")
$MANANA = (Get-Date).AddDays(1).ToString("yyyy-MM-dd")
```

> **`$HOY` vive solo en esa sesión de PowerShell.** Si abres otra terminal queda `$null` y `?date=$HOY` viaja vacío → `400 INVALID_DATE`. Compruébalo antes de usarla.

### 1.3 Levantar el backend

```powershell
cd backend\app
.\gradlew.bat bootRun
```

**Esperado:**

```
Flyway ... Successfully applied 7 migrations   (o "Schema \"public\" is up to date")
Tomcat started on port 8080 (http)
Started AppApplication in X.XXX seconds
```

Déjalo corriendo en esa terminal. Todo lo demás va en **otra terminal**.

### 1.4 Helper para mandar JSON (evita el problema de comillas de PS 5.1)

> **Nunca pases JSON con `-d $VAR` en PowerShell 5.1.** Escribe siempre el JSON en UTF-8 sin BOM y mándalo con `--data-binary "@archivo"`.

```powershell
function Invoke-Caretto([string]$Method, [string]$Path, [string]$Json = "", [string]$Token = "") {
  $args = @('-s', '-i', '-X', $Method, "http://localhost:8080/api/v1$Path")
  if ($Token) { $args += @('-H', "Authorization: Bearer $Token") }
  if ($Json) {
    $f = Join-Path $env:TEMP "caretto-body.json"
    [System.IO.File]::WriteAllText($f, $Json, (New-Object System.Text.UTF8Encoding($false)))
    $args += @('-H', 'Content-Type: application/json', '--data-binary', "@$f")
  }
  & curl.exe @args
}
```

---

## 2. Secuencia completa

### 2.1 `GET /health` → 200

```powershell
curl.exe -s -i http://localhost:8080/api/v1/health
```

**Esperado:** `200`, `content-type: application/json`, `{"status":"ok"}`.

> El front usa este endpoint al iniciar con reintentos/backoff para el cold start (E6-05).

### 2.2 `GET /menu/today` → 200

```powershell
curl.exe -s http://localhost:8080/api/v1/menu/today
```

**Esperado con el seed `V4`:** `200` con `menu_day_id`, `date` y `items` (4 productos: Croissant de chocolate 35.00, Nido de manzana con queso 48.00, Tarta de frambuesa 55.00, Tarta de uva 55.00; `stock_available` 20; `snake_case`; precios en MXN, no centavos).

**Guarda los `product_id`** para §2.4.

#### 2.2.1 Sin menú publicado → 404 `MENU_NOT_FOUND`

```sql
UPDATE menu_days SET is_published = FALSE
WHERE menu_date = (now() AT TIME ZONE 'America/Mexico_City')::date;
```

```powershell
curl.exe -s -i http://localhost:8080/api/v1/menu/today
```

**Esperado:** `404` con `{"code":"MENU_NOT_FOUND", ...}`. Restaura `is_published = TRUE` después.

### 2.3 `GET /pickup-slots?date=` → 200

```powershell
curl.exe -s "http://localhost:8080/api/v1/pickup-slots?date=$HOY"
```

**Esperado (seed):** franjas de hoy 12:00 y 14:00 con solo `slot_id`, `time`, `is_available`, `spots_left` (10). Las bloqueadas se omiten; las llenas aparecen con `is_available:false` y `spots_left:0`.

**Guarda un `slot_id`** para §2.4.

#### 2.3.1 Fecha pasada → 422 `INVALID_DATE`

```powershell
curl.exe -s -i "http://localhost:8080/api/v1/pickup-slots?date=2020-01-01"
```

#### 2.3.2 Fecha mal formada o ausente → 400 `INVALID_DATE`

```powershell
curl.exe -s -i "http://localhost:8080/api/v1/pickup-slots?date=ma%C3%B1ana"
curl.exe -s -i "http://localhost:8080/api/v1/pickup-slots"
```

> Mismo `code`, distinto status: `400` = no se pudo leer la fecha · `422` = está en el pasado. El front ramifica por `code`.

### 2.4 OTP de cliente y `POST /orders` → 201

#### 2.4.1 Solicitar código

```powershell
Invoke-Caretto POST "/auth/customer/request-code" '{"email":"mariana@ejemplo.com"}'
```

**Esperado:** `200` con `{"message":"Si el correo está registrado, recibirás un código de verificación."}` (mensaje genérico).

#### 2.4.2 Leer el código y verificar

En la terminal de `bootRun` busca:

```
[email mock] Codigo OTP para mariana@ejemplo.com: 123456
```

Sustituye `123456` por el código real:

```powershell
Invoke-Caretto POST "/auth/customer/verify-code" '{"email":"mariana@ejemplo.com","code":"123456"}'
```

**Esperado:** `200` con:

```json
{ "token": "<jwt>", "user": { "public_id": "<uuid>", "email": "mariana@ejemplo.com", "role": "CUSTOMER" } }
```

Guarda el token:

```powershell
$CLIENT_TOKEN = "<jwt-de-la-respuesta>"
```

Verifica `/auth/me` con ese token:

```powershell
Invoke-Caretto GET "/auth/me" "" $CLIENT_TOKEN
```

**Esperado:** `200` con `{ "public_id": ..., "email": "mariana@ejemplo.com", "role": "CUSTOMER" }`.

#### 2.4.3 Crear pedido (con Bearer de cliente)

```powershell
$pedido = @'
{
  "slot_id": 1,
  "customer_name": "Mariana López",
  "customer_email": "mariana@ejemplo.com",
  "items": [ { "product_id": 1, "quantity": 2 } ]
}
'@
Invoke-Caretto POST "/orders" $pedido $CLIENT_TOKEN
```

> Cambia `slot_id` y `product_id` por los reales. El backend asocia el pedido al correo del JWT; no se envía precio (el total se calcula en el servidor).

**Esperado:** `201`:

```json
{
  "order_public_id": "<uuid>",
  "status": "PENDING",
  "total": 70.00,
  "pickup_time": "12:00:00",
  "message": "..."
}
```

**Verifica en SQL:**

```sql
SELECT o.public_id, o.total, o.status, o.customer_email,
       oi.product_name, oi.quantity, oi.unit_price, oi.subtotal
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
ORDER BY o.id DESC
LIMIT 5;
```

| Qué | Esperado |
|---|---|
| `o.total` | Igual al `total` de la respuesta (70.00 para 2 × 35.00) |
| `oi.unit_price` | Precio publicado en BD, no uno enviado por el cliente |
| `o.status` | `PENDING` |
| `o.customer_email` | `mariana@ejemplo.com` |

Comprueba también que `current_orders` del slot subió en 1 y que `stock_available` del producto bajó en 2 (vuelve a pedir `GET /menu/today`).

#### 2.4.4 `POST /orders` sin token → 401

```powershell
Invoke-Caretto POST "/orders" $pedido
```

**Esperado:** `401` JSON del contrato (`{"status":401,"code":"UNAUTHORIZED",...}`), **no** `201` ni 500.

### 2.5 Matriz de errores de `POST /orders` (con `$CLIENT_TOKEN`)

Ejecuta cada caso y anota **status + `code`**. Todos llevan `Authorization: Bearer $CLIENT_TOKEN`.

| # | Caso | Body / preparación | Esperado |
|---|---|---|---|
| 1 | Pedido sin items | `"items": []` | **400** `VALIDATION_ERROR` |
| 2 | Cantidad 0 | `"quantity": 0` | **400** `VALIDATION_ERROR` |
| 3 | Sin `slot_id` | quita el campo | **400** `VALIDATION_ERROR` |
| 4 | Producto inexistente | `"product_id": 999999` | **400** `PRODUCT_NOT_FOUND` |
| 5 | Producto repetido | dos items con el mismo `product_id` | **400** `DUPLICATE_PRODUCT` |
| 6 | Slot inexistente | `"slot_id": 999999` | **404** `SLOT_NOT_FOUND` |
| 7 | Sin menú publicado (§2.2.1) | cualquier pedido | **404** `MENU_NOT_FOUND` |
| 8 | Slot lleno | ver §2.5.1 | **409** `SLOT_FULL` |
| 9 | Stock insuficiente | `"quantity": 21` | **409** `INSUFFICIENT_STOCK` |
| 10 | Fecha pasada | ver §2.5.3 | **422** `INVALID_DATE` |

**Toda respuesta de error** debe tener el shape del contrato y **sin stacktrace**:

```json
{ "timestamp": "...", "status": 409, "error": "Conflict",
  "code": "SLOT_FULL", "message": "...", "path": "/api/v1/orders" }
```

#### 2.5.1 `409 SLOT_FULL`

```sql
UPDATE pickup_slots
SET current_orders = max_capacity
WHERE slot_date = (now() AT TIME ZONE 'America/Mexico_City')::date
  AND slot_time = '14:00';
```

Haz el pedido contra ese `slot_id` → `409 SLOT_FULL`. Restaura después con `current_orders = 0` para esa fecha/slot.

#### 2.5.3 `422 INVALID_DATE`

```sql
INSERT INTO pickup_slots (slot_date, slot_time, max_capacity, current_orders, is_blocked)
VALUES ((now() AT TIME ZONE 'America/Mexico_City')::date - 1, '12:00', 10, 0, FALSE)
ON CONFLICT (slot_date, slot_time) DO NOTHING;

SELECT id FROM pickup_slots
WHERE slot_date = (now() AT TIME ZONE 'America/Mexico_City')::date - 1;
```

Usa ese `id` en el body → `422 INVALID_DATE`. Limpia después el slot insertado.

### 2.6 Login admin y `admin/**`

#### 2.6.1 Login

```powershell
$login = @'
{ "email": "admin@caretto.com", "password": "Admin123!" }
'@
Invoke-Caretto POST "/auth/admin/login" $login
```

**Esperado:** `200` con `token` y `user.role === "ADMIN"`. Guarda `$ADMIN_TOKEN`.

Si la contraseña es incorrecta → `401 INVALID_CREDENTIALS`; tras 5 fallos en 15 min → `429 RATE_LIMITED`.

#### 2.6.2 Autorización

```powershell
# Sin token -> 401 JSON del contrato
curl.exe -s -i http://localhost:8080/api/v1/admin/orders

# Con token de cliente (CUSTOMER) -> 403 FORBIDDEN
Invoke-Caretto GET "/admin/orders" "" $CLIENT_TOKEN

# Con token de admin -> 200 paginado
Invoke-Caretto GET "/admin/orders?date=$HOY&page=1&page_size=20" "" $ADMIN_TOKEN
```

#### 2.6.3 Endpoints admin clave

```powershell
# Cambiar estado de un pedido (usa el UUID de §2.4)
Invoke-Caretto PATCH "/admin/orders/<order_public_id>/status" '{"status":"PREPARING"}' $ADMIN_TOKEN

# Menú por fecha: GET y reemplazo completo con PUT
Invoke-Caretto GET "/admin/menu/$HOY" "" $ADMIN_TOKEN
Invoke-Caretto PUT "/admin/menu/$MANANA" '{"is_published":false,"items":[{"product_id":1,"stock_limit":5,"price_override":null}]}' $ADMIN_TOKEN

# Franjas admin (incluye bloqueadas) y PATCH de capacidad/bloqueo
Invoke-Caretto GET "/admin/pickup-slots?date=$HOY" "" $ADMIN_TOKEN
Invoke-Caretto PATCH "/admin/pickup-slots/<slot_id>" '{"is_blocked":true}' $ADMIN_TOKEN
```

Comprueba también:

- `PATCH .../status` con una transición inválida (ej. `PENDING → DELIVERED`) → `400 INVALID_STATUS_TRANSITION`.
- Cancelar un pedido (`CANCELLED`) libera 1 cupo del slot.
- `PATCH /admin/pickup-slots/{id}` con `max_capacity` menor que `current_orders` → `400 CAPACITY_BELOW_CURRENT`.
- `DELETE`/otra ruta inexistente bajo `/admin/**` sin token → `401` (no HTML).

### 2.7 `/auth/me` y `/auth/logout`

```powershell
# Sin token -> 401
curl.exe -s -i http://localhost:8080/api/v1/auth/me

# Con token -> 200
Invoke-Caretto GET "/auth/me" "" $ADMIN_TOKEN

# Logout -> 200 {"message":"Sesión cerrada"}
Invoke-Caretto POST "/auth/logout" "" $ADMIN_TOKEN
```

> El JWT es stateless: el logout no revoca el token en servidor. El front lo limpia de su almacenamiento; un token robado sigue siendo válido hasta su expiración (`JWT_TTL_MINUTES`, 480 min por defecto).

---

## 3. El front contra el backend real (recomendado)

```powershell
# terminal nueva, en la raíz del repo
$env:API_PROXY="http://localhost:8080"
node tools/dev-server.mjs --port 5500
```

Abre `http://localhost:5500` y recorre el flujo completo (detalle paso a paso en `docs/GUIA_PRUEBAS_MANUALES.md`, modo B):

- [ ] El menú de hoy carga con los 4 productos reales de Neon.
- [ ] Las franjas listadas coinciden con `GET /pickup-slots?date=$HOY`.
- [ ] Checkout: correo → **Enviar código** → código en la consola de Spring → **Verificar** → “Correo verificado ✓” → **Continuar** crea el pedido (`201`) y muestra confirmación.
- [ ] Sin verificar OTP el front bloquea el pedido (ya no hay fallback a solo correo).
- [ ] Login admin (`admin@caretto.com / Admin123!`) entra al panel y lista el pedido recién creado.
- [ ] Cambiar estado, cancelar (libera cupo), editar/publicar menú y bloquear/desbloquear franjas funcionan contra `admin/**`.
- [ ] Si no hay menú publicado se muestra el estado vacío (no error).
- [ ] Si el backend está caído al cargar, se ve el banner de cold start “Despertando servidor…” y luego el error con **Reintentar** (E6-05).
- [ ] Formspree: con `TU_ID_AQUI` muestra aviso y no envía; con ID real envía.

Para volver al mock puro:

```powershell
Remove-Item Env:API_PROXY
node tools/dev-server.mjs
```

---

## 4. Checklist de resultados

```
Fecha: ____   Rama: moscas   Commit: ________

[ ] 2.1  GET /health                -> 200 {"status":"ok"}
[ ] 2.2  GET /menu/today            -> 200, 4 items, snake_case, price MXN
[ ] 2.2.1 sin menú                  -> 404 MENU_NOT_FOUND
[ ] 2.3  GET /pickup-slots          -> 200, solo 4 campos
[ ] 2.3.1 fecha pasada              -> 422 INVALID_DATE
[ ] 2.3.2 fecha mal formada         -> 400 INVALID_DATE
[ ] 2.4.1 request-code              -> 200 mensaje genérico
[ ] 2.4.2 verify-code               -> 200 token + user CUSTOMER
[ ] 2.4.3 POST /orders con Bearer   -> 201, total correcto, stock/cupo descontados
[ ] 2.4.4 POST /orders sin token    -> 401 UNAUTHORIZED JSON
[ ] 2.5  matriz de 10 errores       -> status + code correctos
[ ] 2.6.1 login admin               -> 200 token rol ADMIN
[ ] 2.6.2 /admin/orders sin token   -> 401 JSON; con cliente -> 403; con admin -> 200
[ ] 2.6.3 transición/cancelar/menú/franjas -> OK (incluye 400 de transición y capacidad)
[ ] 2.7  /auth/me y /auth/logout    -> 401 sin token, 200 con token
[ ] 3    front en modo proxy        -> flujo completo cliente + admin + cold start
[ ] 3    Formspree con ID real      -> envío OK (si ya hay ID)

Desviaciones / bugs encontrados:
________________________________________________
```

---

## 5. Problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Connection refused` en 8080 | El backend no arrancó | Mira la terminal de `bootRun`; casi siempre `DB_URL` mal formada |
| `${DB_URL}` sin resolver | Faltan variables de entorno | Repite §1.1 en la misma terminal |
| `Flyway checksum mismatch` | Se editó una migración ya aplicada | **No** edites migraciones; avisa al equipo |
| `401` al crear pedido | Falta `Authorization: Bearer $CLIENT_TOKEN` o el token expiró | Repite §2.4.1–§2.4.2 |
| `400 VALIDATION_ERROR` con JSON correcto | PowerShell 5.1 corrompió las comillas | Usa `Invoke-Caretto` / archivo UTF-8 con `--data-binary` |
| `404` en `/menu/today` | Menú despublicado | §2.2.1, restaura `is_published = TRUE` |
| `500 INTERNAL_ERROR` | Error real del backend | Copia el log de `bootRun` (ahí sí está el stacktrace; la respuesta no) |
| `Port 8080 already in use` | Otro proceso vivo | Ciérralo o usa `-Dserver.port=8081` y actualiza `API_PROXY` |

---

## 6. Migraciones

Al arrancar sobre un branch nuevo de Neon se aplican `V1`–`V7` (`Successfully applied 7 migrations`). Verifica:

```sql
SELECT installed_rank, version, description, success
FROM flyway_schema_history
ORDER BY installed_rank;
```

Debe mostrar `V1`…`V7` con `success = true`. Si alguna está en `false`, **no sigas**: manda el log al equipo. No edites migraciones ya aplicadas; los cambios nuevos van en una migración nueva (`V8`, …).

---

## 7. Reglas

- **Nunca** subas `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET` ni `EMAIL_API_KEY` al repo ni a un chat grupal.
- **No** corras `flyway clean` ni borres tablas: es un branch compartido.
- **No** edites migraciones ya aplicadas (`V1`–`V7`).
- Restaura los datos que alteres en §2.2.1, §2.5.1 y §2.5.3.
- Si algo falla, guarda el status + `code` + el log de `bootRun` antes de tocar nada.
