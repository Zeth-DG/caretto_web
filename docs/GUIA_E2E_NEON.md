# Guía E2E contra Neon (manual)

**Propósito:** comprobar que el backend real, contra la base de Neon, se comporta
igual que el mock y que el contrato (`docs/openapi.yaml`).

**Quién la corre:** cualquiera con las credenciales. **Nadie sube credenciales al
repo** — se usan como variables de entorno, igual que en `docs/GUIA_CORRER_BACKEND.md`.

**Duración estimada:** 25–40 min.

**Pre-requisito de lectura:** `docs/GUIA_CORRER_BACKEND.md` (cómo levantar la app).

---

## 0. Qué se valida hoy y qué no

| Flujo | ¿Se puede probar hoy? | Motivo |
|---|---|---|
| Menú público, franjas, creación de pedido, tabla de errores | **Sí** | Endpoints implementados |
| Login admin, OTP cliente, `/auth/me`, endpoints `admin/**` | **No** | Épico E2 pendiente (Vanya) |
| `GET /health` | **Sí** | Implementado en esta rama |

> El `POST /api/v1/orders` está en `permitAll` **temporal** hasta que llegue el OTP:
> el pedido se identifica con `customer_email` en el body. Eso es esperado, no un bug.

---

## 1. Preparación

### 1.1 Variables de entorno

En PowerShell (una sola sesión; se pierden al cerrar la terminal):

```powershell
$env:DB_URL="jdbc:postgresql://<host>.neon.tech:5432/neondb?sslmode=require"
$env:DB_USERNAME="neondb_owner"
$env:DB_PASSWORD="<password>"
```

> Si el host contiene `-pooler`, pídelo al equipo antes de usarlo para migraciones.

### 1.2 Fecha de hoy

La guía usa una variable para no escribir fechas a mano. **Úsala en todos los
bloques** para que no se desincronice:

```powershell
$HOY = (Get-Date).ToString("yyyy-MM-dd")
$MANANA = (Get-Date).AddDays(1).ToString("yyyy-MM-dd")
```

> **`$HOY` vive solo en esa sesión de PowerShell.** Si abres otra terminal
> (o cierras y reabres), la variable es `$null` y `"date=$HOY"` viaja vacío:
> el backend responde `400 INVALID_DATE — "Falta el parámetro requerido 'date'."`.
> Ese error **no** dice nada sobre los slots, solo que la variable no está definida.
>
> Comprueba siempre antes de usarla:
>
> ```powershell
> $HOY   # debe imprimir 2026-12-10, no una línea vacía
> ```
>
> Si está vacía, repite las dos asignaciones de arriba. Alternativa sin
> variables: escribe la fecha a mano (`?date=2026-12-10`).

### 1.3 Levantar el backend

```powershell
cd backend\app
.\gradlew.bat bootRun
```

**Esperado:**

```
Flyway ... Schema "public" is up to date. No migration necessary.   (o "Successfully applied 6 migrations")
Tomcat started on port 8080 (http)
Started AppApplication in X.XXX seconds
```

Si dice `Successfully applied N migrations`, revisa §6: esas migraciones **son nuevas** para esa base.

Déjalo corriendo en esa terminal. Todo lo demás va en **otra terminal**.

---

## 2. Secuencia mínima (la que hay que completar)

Usa `curl.exe` (Windows ya lo trae).

> **⚠️ Nunca pases JSON con `-d $VAR` en PowerShell 5.1.** El binario serializa
> los argumentos nativos en ANSI y escapa mal las comillas dobles: el body llega
> corrupto y el backend responde
> `400 VALIDATION_ERROR — "El cuerpo no es JSON válido."`.
> Le pasa tanto a los bodies con acentos como a los **ASCII puros**.
>
> **Siempre** escribe el JSON en un archivo UTF-8 y mándalo con
> `--data-binary "@archivo"`. Define esto una vez y úsalo en todo el §2:

```powershell
function Invoke-OrderPost([string]$Json) {
  $f = Join-Path $env:TEMP "caretto-order.json"
  # UTF-8 sin BOM: Set-Content -Encoding UTF8 en PS5.1 anade BOM y tambien molesta.
  [System.IO.File]::WriteAllText($f, $Json, (New-Object System.Text.UTF8Encoding($false)))
  curl.exe -s -i -X POST http://localhost:8080/api/v1/orders `
    -H "Content-Type: application/json" `
    --data-binary "@$f"
}
```

### 2.1 `GET /health` → 200

```powershell
curl.exe -s -i http://localhost:8080/api/v1/health
```

**Esperado:**
- `HTTP/1.1 200 OK`
- `content-type: application/json`
- `{"status":"ok"}`

> Este es el endpoint que el front usa para detectar cold start (E6-05).

---

### 2.2 `GET /menu/today` → 200

```powershell
curl.exe -s http://localhost:8080/api/v1/menu/today
```

**Esperado (con el seed `V4`):**

```json
{
  "menu_day_id": 1,
  "date": "<hoy>",
  "items": [
    { "product_id": ..., "name": "Croissant de chocolate", "price": 35.00, "stock_available": 20, ... },
    ... 4 productos en total
  ]
}
```

**Verifica punto por punto:**

| Qué | Esperado |
|---|---|
| Nombres de campo | `snake_case`: `product_id`, `image_url`, `stock_available` |
| **No** aparece | `priceCents`, `price_cents`, `available`, `capacity`, `id` dentro de `items` |
| `price` | En **MXN** (35.00, no 3500) |
| `stock_available` | `20` (= `stock_limit` − vendido) |
| Cantidad de items | 4 |

**Guarda los `product_id`**: los necesitas en §2.4.

#### 2.2.1 Sin menú publicado → 404 `MENU_NOT_FOUND`

Si quieres probar el caso vacío, despublica el menú desde el SQL Editor de Neon:

```sql
UPDATE menu_days SET is_published = FALSE
WHERE menu_date = (now() AT TIME ZONE 'America/Mexico_City')::date;
```

```powershell
curl.exe -s -i http://localhost:8080/api/v1/menu/today
```

**Esperado:** `404` con `{"code":"MENU_NOT_FOUND", ...}`

**Restaura:**

```sql
UPDATE menu_days SET is_published = TRUE
WHERE menu_date = (now() AT TIME ZONE 'America/Mexico_City')::date;
```

> El front traduce ese `404` a su estado **EMPTY** (no a ERROR).

---

### 2.3 `GET /pickup-slots` → 200

```powershell
curl.exe -s "http://localhost:8080/api/v1/pickup-slots?date=2026-12-10"
```

**Esperado:**

```json
[
  { "slot_id": 1, "time": "12:00:00", "is_available": true,  "spots_left": 10 },
  { "slot_id": 2, "time": "14:00:00", "is_available": true,  "spots_left": 10 }
]
```

| Qué | Esperado |
|---|---|
| Campos | Solo `slot_id`, `time`, `is_available`, `spots_left` |
| **No** aparece | `capacity`, `bookedCount`, `isBlocked`, `"id"` |
| Slots bloqueados | **Omitidos** de la lista |
| Slots llenos | **Sí** aparecen, con `is_available: false` y `spots_left: 0` |

**Guarda el `slot_id`** que vas a usar (§2.4).

#### 2.3.1 Fecha pasada → 422 `INVALID_DATE`

```powershell
curl.exe -s -i "http://localhost:8080/api/v1/pickup-slots?date=2020-01-01"
```

**Esperado:** `422` con `"code":"INVALID_DATE"` y mensaje de fecha pasada.

#### 2.3.2 Fecha mal formada → 400 `INVALID_DATE`

```powershell
curl.exe -s -i "http://localhost:8080/api/v1/pickup-slots?date=ma%C3%B1ana"
curl.exe -s -i "http://localhost:8080/api/v1/pickup-slots"
```

**Esperado:** `400` con `"code":"INVALID_DATE"` en ambos.

> **Fíjate en la diferencia:** mismo `code`, status distinto. `400` = no se pudo
> leer la fecha · `422` = la fecha se leyó pero está en el pasado. El front
> ramifica por `code`, nunca por el status.

---

### 2.4 `POST /orders` → 201 (caso feliz)

Cambia `slot_id` y `product_id` por los de los pasos anteriores. El body va por
el helper del preámbulo del §2 (nunca con `-d`):

```powershell
Invoke-OrderPost @'
{
  "slot_id": 5,
  "customer_name": "Mariana López",
  "customer_phone": "5512345678",
  "customer_email": "mariana@ejemplo.com",
  "note": "Sin azúcar extra",
  "items": [ { "product_id": 1, "quantity": 2 } ]
}
'@
```

> Antes de pegar, reemplaza `slot_id` y `product_id` con los números reales.

**Esperado:**

- `HTTP/1.1 201 Created`
- `content-type: application/json`

```json
{
  "order_public_id": "<uuid>",
  "status": "PENDING",
  "total": 70.00,
  "pickup_time": "14:00:00",
  "message": "¡Pedido confirmado!"
}
```

**Verifica el total:** si pediste 2 croissants a 35.00, `total` debe ser **70.00**.

**Verifica en el SQL Editor de Neon:**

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
| `o.total` | **Igual** al `total` de la respuesta (no recalculado distinto) |
| `oi.unit_price` | El precio publicado en `daily_menu_items`/`products`, **no** lo que mandó el cliente |
| `o.status` | `PENDING` |
| `o.customer_email` | `mariana@ejemplo.com` |

**Verifica que se consumió el cupo:**

```sql
SELECT slot_id, slot_time, current_orders, max_capacity
FROM pickup_slots ORDER BY id;
```

`current_orders` debe haber aumentado en 1 respecto a antes de la petición.

**Verifica que se descontó el stock.**

Opción A — la más fácil, por la propia API (vuelve a pedir el menú):

```powershell
curl.exe -s http://localhost:8080/api/v1/menu/today
```

`stock_available` del producto pedido debe haber bajado en **2** (de 20 a 18).

Opción B — directo en SQL. Ojo: `daily_menu_items` **no** tiene columna
`sold_qty`; lo vendido se calcula sumando `order_items` de los pedidos que
recolectan en esa fecha:

```sql
SELECT p.name,
       dmi.stock_limit,
       COALESCE(SUM(oi.quantity), 0) AS vendido,
       dmi.stock_limit - COALESCE(SUM(oi.quantity), 0) AS stock_available
FROM daily_menu_items dmi
JOIN menu_days md    ON md.id = dmi.menu_day_id
JOIN products p      ON p.id = dmi.product_id
LEFT JOIN pickup_slots s ON s.slot_date = md.menu_date
LEFT JOIN orders o        ON o.slot_id = s.id AND o.status <> 'CANCELLED'
LEFT JOIN order_items oi  ON oi.order_id = o.id AND oi.product_id = dmi.product_id
WHERE md.menu_date = (now() AT TIME ZONE 'America/Mexico_City')::date
GROUP BY p.name, dmi.stock_limit
ORDER BY p.name;
```

| Qué | Esperado |
|---|---|
| `vendido` del producto pedido | `2` (la cantidad de tu pedido) |
| `stock_available` | `18` (20 − 2) |
| Resto de productos | `vendido = 0`, `stock_available = 20` |

---

### 2.5 Matriz de errores de `POST /orders`

Ejecuta cada caso y anota **status + `code`**. Deben coincidir exactamente con la tabla.

| # | Caso | Body | Esperado |
|---|---|---|---|
| 1 | Pedido sin items | `"items": []` | **400** `VALIDATION_ERROR` |
| 2 | Cantidad 0 | `"quantity": 0` | **400** `VALIDATION_ERROR` |
| 3 | Sin `slot_id` | quita el campo | **400** `VALIDATION_ERROR` |
| 4 | Producto inexistente | `"product_id": 999999` | **400** `PRODUCT_NOT_FOUND` |
| 5 | Producto repetido | dos items con el mismo `product_id` | **400** `DUPLICATE_PRODUCT` |
| 6 | Slot inexistente | `"slot_id": 999999` | **404** `SLOT_NOT_FOUND` |
| 7 | Sin menú publicado (§2.2.1) | cualquier pedido | **404** `MENU_NOT_FOUND` |
| 8 | Slot lleno | ver §2.5.1 | **409** `SLOT_FULL` |
| 9 | Stock insuficiente | ver §2.5.2 | **409** `INSUFFICIENT_STOCK` |
| 10 | Fecha pasada | ver §2.5.3 | **422** `INVALID_DATE` |

Plantilla base (cambia lo que necesites):

```powershell
Invoke-OrderPost @'
{ "slot_id": SLOT_ID, "customer_email": "prueba@ejemplo.com",
  "items": [ { "product_id": PRODUCT_ID, "quantity": 1 } ] }
'@
```

**Toda respuesta de error** debe tener este shape (sin stacktrace):

```json
{ "timestamp": "...", "status": 409, "error": "Conflict",
  "code": "SLOT_FULL", "message": "...", "path": "/api/v1/orders" }
```

#### 2.5.1 `409 SLOT_FULL` — slot sin cupo

```sql
-- Llena el slot de las 14:00 de hoy
UPDATE pickup_slots
SET current_orders = max_capacity
WHERE slot_date = (now() AT TIME ZONE 'America/Mexico_City')::date
  AND slot_time = '14:00';
```

Luego haz el pedido contra ese `slot_id` → **409** `SLOT_FULL`.

**Restaura:**

```sql
UPDATE pickup_slots
SET current_orders = 0
WHERE slot_date = (now() AT TIME ZONE 'America/Mexico_City')::date;
```

#### 2.5.2 `409 INSUFFICIENT_STOCK` — stock agotado

El seed pone `stock_limit = 20`. Pide **21** de un mismo producto:

```json
"items": [ { "product_id": PRODUCT_ID, "quantity": 21 } ]
```

→ **409** `INSUFFICIENT_STOCK`

#### 2.5.3 `422 INVALID_DATE` — fecha de recolección pasada

Necesitas un slot en el pasado (el seed solo crea hoy y mañana):

```sql
INSERT INTO pickup_slots (slot_date, slot_time, max_capacity, current_orders, is_blocked)
VALUES ((now() AT TIME ZONE 'America/Mexico_City')::date - 1, '12:00', 10, 0, FALSE)
ON CONFLICT (slot_date, slot_time) DO NOTHING;
```

Haz el pedido con ese `slot_id` → **422** `INVALID_DATE`.

**Limpieza:**

```sql
DELETE FROM pickup_slots
WHERE slot_date = (now() AT TIME ZONE 'America/Mexico_City')::date - 1
  AND current_orders = 0;
```

---

### 2.6 La sesión nunca debe romperse con `POST /orders`

Como está en `permitAll`, comprueba que **no** pide token:

```powershell
Invoke-OrderPost @'
{ "slot_id": 5, "customer_email": "prueba@ejemplo.com",
  "items": [ { "product_id": 1, "quantity": 1 } ] }
'@
```

**Esperado:** llega a las validaciones de negocio (400/404/409/422…), **nunca** `401`.

Y comprueba que el resto de rutas sí están protegidas:

```powershell
curl.exe -s -i http://localhost:8080/api/v1/admin/orders
```

**Esperado:** `401` en formato JSON del contrato (`{"code":"UNAUTHORIZED", ...}`), no una página HTML ni un 404.

---

## 3. El front contra el backend real (opcional pero recomendado)

Levanta el mock **en modo proxy**: sirve el front pero manda la API al backend real.

```powershell
# terminal nueva, en la raíz del repo
$env:API_PROXY="http://localhost:8080"
node tools/dev-server.mjs --port 5500
```

Debes ver `Modo: proxy -> http://localhost:8080`.

Abre `http://localhost:5500` y recorre:

- [ ] El menú de hoy carga con imagen, nombre y precio real
- [ ] Las franjas se listan y se puede elegir una
- [ ] Armar un pedido y confirmarlo → pantalla de confirmación con `total` y hora
- [ ] Si no hay menú publicado (§2.2.1) se muestra el estado **vacío**, no un error
- [ ] Si la API está caída, se muestra el estado de **error con botón de reintento**
- [ ] El bloque de OTP muestra su mensaje de degradación (endpoint aún no existe → esperado)

> **Atención:** en modo proxy el login admin **fallará** porque `/auth/admin/login`
> no existe todavía (épico E2). No lo marques como bug.

Para detener: `Ctrl + C`. **No olvides quitar la variable** si vas a volver al mock:

```powershell
Remove-Item Env:API_PROXY
```

---

## 4. Checklist de resultados

Copia esto a tu reporte (E7-07):

```
Fecha: ____   Rama: moscas   Commit: ________

[ ] 2.1  GET /health            -> 200 {"status":"ok"}
[ ] 2.2  GET /menu/today        -> 200, 4 items, snake_case, price MXN
[ ] 2.2.1 sin menú              -> 404 MENU_NOT_FOUND
[ ] 2.3  GET /pickup-slots      -> 200, solo 4 campos, sin capacity
[ ] 2.3.1 fecha pasada          -> 422 INVALID_DATE
[ ] 2.3.2 fecha mal formada     -> 400 INVALID_DATE
[ ] 2.4  POST /orders           -> 201, total correcto
[ ] 2.4  total en BD == total de la respuesta
[ ] 2.4  current_orders subio en 1 y stock_available bajo en 2
[ ] 2.5  matriz de 10 errores   -> status + code correctos
[ ] 2.6  POST /orders sin token -> no devuelve 401
[ ] 2.6  /admin/orders sin rol  -> 401 JSON
[ ] 3    front en modo proxy    -> flujo completo

Desviaciones / bugs encontrados:
________________________________________________
```

---

## 5. Problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Connection refused` en 8080 | El backend no arrancó | Mira la terminal de `bootRun`; casi siempre es `DB_URL` mal formada |
| `${DB_URL}` sin resolver | Faltan las variables de entorno | Repite §1.1 **en la misma terminal** antes de `bootRun` |
| `password authentication failed` | `DB_PASSWORD` mal copiado | Cópialo completo, sin comillas ni espacios |
| `Port 8080 already in use` | Proceso anterior vivo | Ciérralo o usa `-Dserver.port=8081` |
| `Flyway checksum mismatch` | Alguien editó una migración ya aplicada | **No** edites migraciones; avisa al equipo |
| `404` en `/menu/today` con seed aplicado | Menú despublicado | §2.2.1, restaura con `is_published = TRUE` |
| `500 INTERNAL_ERROR` | Error real del backend | Copia el log de `bootRun` (ahí sí está el stacktrace; la respuesta no lo lleva) |
| El total no coincide | Estás comparando contra un pedido viejo | Usa el `order_public_id` de la respuesta en la consulta de §2.4 |

---

## 6. Si Flyway aplica migraciones nuevas

Si al arrancar ves `Successfully applied 6 migrations`, esas migraciones **no
existían en esa base**. Es normal en un branch nuevo. Verifica:

```sql
SELECT installed_rank, version, description, success
FROM flyway_schema_history
ORDER BY installed_rank;
```

Debe mostrar `V1` … `V6` con `success = true`. Si alguna sale en `false`,
**no** sigas: manda el log al equipo.

---

## 7. Reglas

- **Nunca** subas `DB_URL`, `DB_USERNAME` o `DB_PASSWORD` al repo ni a un chat grupal.
- **No** corras `flyway clean` ni borres tablas: es un branch compartido.
- **No** edites migraciones ya aplicadas (`V1`–`V6`); si hay que cambiar el esquema, se crea una `V7`.
- Restaura los datos que alteres en §2.5.1 y §2.5.3.
- Si algo falla, guarda el status + `code` + el log de `bootRun` antes de tocar nada.
