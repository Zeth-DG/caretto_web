# API Design - Pastelería P0

Este documento define el contrato de la API (Endpoints P0) para la aplicación de la pastelería.
Cualquier cambio en este documento debe ser notificado al equipo de Frontend y Backend.

- **Estado:** Borrador (P0)
- **Fuente de verdad de rutas:** este documento y `PLAN_SPRINT.md` (alineados)
- **Contrato legible por máquina:** [`openapi.yaml`](./openapi.yaml)

## Índice

- [Reglas generales](#reglas-generales)
- [Resumen de endpoints](#resumen-de-endpoints)
- [1. Autenticación (Auth)](#1-autenticación-auth)
  - [1.1 Solicitar código OTP](#11-solicitar-código-otp)
  - [1.2 Verificar OTP e iniciar sesión](#12-verificar-otp-e-iniciar-sesión)
  - [1.3 Iniciar sesión como administrador](#13-iniciar-sesión-como-administrador)
  - [1.4 Usuario actual](#14-usuario-actual)
  - [1.5 Cerrar sesión](#15-cerrar-sesión)
- [2. Menú público (Catálogo)](#2-menú-público-catálogo)
  - [2.1 Obtener menú de hoy](#21-obtener-menú-de-hoy)
- [3. Horarios de recolección (Slots)](#3-horarios-de-recolección-slots)
  - [3.1 Obtener slots disponibles](#31-obtener-slots-disponibles)
- [4. Pedidos (Customer)](#4-pedidos-customer)
  - [4.1 Crear un pedido](#41-crear-un-pedido)
  - [4.2 Mis pedidos](#42-mis-pedidos)
  - [4.3 Detalle de un pedido](#43-detalle-de-un-pedido)
- [Flujo de estados del pedido](#flujo-de-estados-del-pedido)
- [5. Panel de administración (Admin)](#5-panel-de-administración-admin)
  - [5.1 Obtener menú de una fecha](#51-obtener-menú-de-una-fecha)
  - [5.2 Crear o reemplazar menú del día](#52-crear-o-reemplazar-menú-del-día)
  - [5.3 Obtener todos los pedidos (para cocina)](#53-obtener-todos-los-pedidos-para-cocina)
  - [5.4 Actualizar estado del pedido](#54-actualizar-estado-del-pedido)
  - [5.5 Obtener slots de una fecha](#55-obtener-slots-de-una-fecha)
  - [5.6 Ajustar o bloquear un slot](#56-ajustar-o-bloquear-un-slot)
- [6. Estado del servicio (Health)](#6-estado-del-servicio-health)
- [Fuera de alcance (P0)](#fuera-de-alcance-p0)
- [Decisiones abiertas](#decisiones-abiertas)

## Reglas generales

- **Base URL:** `/api/v1`
- **Autenticación:** token JWT en el header `Authorization: Bearer <token>`.
- **Roles:** `CUSTOMER` (cliente) y `ADMIN` (panel). Las rutas `/admin/**` exigen `role = 'ADMIN'`.
- **Zona horaria:** `America/Mexico_City` (UTC-6 todo el año, sin horario de verano). Los campos `date` y `time` son hora local de CDMX; los timestamps usan ISO 8601 con offset (`2024-05-20T08:30:00-06:00`). En el backend, «hoy» se calcula siempre con el bean `Clock` de `AppConfig` (zona fija CDMX), nunca con `LocalDate.now()` sin zona: así la fecha no depende del huso horario de la JVM.
- **Moneda:** todos los montos están en **MXN** (peso mexicano) con dos decimales (`price`, `total`, `unit_price`, `subtotal`, `base_price`, `price_override`).
- **Paginación:** los listados aceptan `page` (base 1, default `1`) y `page_size` (default `20`, máximo `100`), y responden con `{ items, page, page_size, total_items, total_pages }`.
- **Formato de error estándar:** todos los errores (4xx y 5xx) devuelven el siguiente JSON:

```json
{
  "timestamp": "2024-05-20T08:30:00-06:00",
  "status": 400,
  "error": "Bad Request",
  "code": "SLOT_FULL",
  "message": "El slot de recolección seleccionado ya está lleno.",
  "path": "/api/v1/orders"
}
```

- **Códigos HTTP:** `400` validación de la petición, `401` no autenticado, `403` autenticado sin permisos, `404` recurso inexistente, `409` conflicto con el estado actual del servidor, `422` petición correcta que incumple una regla de negocio, `429` demasiadas solicitudes, `500` error interno, `503` servicio no disponible.
- **Códigos de error estables:** `code` es legible por máquina y no cambia; `message` es texto para humanos y puede ajustarse.

| `code`                    | HTTP | Significado                                        |
| ------------------------- | ---- | -------------------------------------------------- |
| `VALIDATION_ERROR`        | 400  | Datos faltantes o inválidos                        |
| `INVALID_DATE`            | 400 / 422 | 400: fecha ausente o mal formada · 422: fecha bien formada pero en el pasado |
| `SLOT_FULL`               | 409  | Slot sin cupo: el estado del servidor cambió (otro cliente se llevó el último cupo) |
| `INSUFFICIENT_STOCK`      | 409  | Stock insuficiente: el stock publicado cambió en el servidor |
| `PRODUCT_NOT_FOUND`       | 400  | Producto inexistente al armar menú o pedido        |
| `DUPLICATE_PRODUCT`       | 400  | Producto repetido en el menú del día               |
| `INVALID_STATUS_TRANSITION` | 409 | Transición de estado no permitida (conflicto con el estado actual del pedido) |
| `CAPACITY_BELOW_CURRENT`  | 409  | `max_capacity` menor que `current_orders` (conflicto con pedidos existentes) |
| `INVALID_OTP`             | 400  | Código OTP inválido o expirado                     |
| `INVALID_CREDENTIALS`     | 401  | Credenciales de administrador incorrectas          |
| `UNAUTHORIZED`            | 401  | Token ausente o expirado                           |
| `FORBIDDEN`               | 403  | Autenticado sin permisos para el recurso           |
| `MENU_NOT_FOUND`          | 404  | No hay menú para la fecha                          |
| `ORDER_NOT_FOUND`         | 404  | Pedido inexistente                                  |
| `SLOT_NOT_FOUND`          | 404  | Slot inexistente                                    |
| `NOT_FOUND`               | 404  | Ruta o recurso inexistente                          |
| `RATE_LIMITED`            | 429  | Demasiadas solicitudes o intentos                  |
| `INTERNAL_ERROR`          | 500  | Error interno del servidor                         |
| `SERVICE_UNAVAILABLE`     | 503  | Servicio no disponible (cold start o mantenimiento) |

> **Criterio de asignación (decisión del equipo, D4-Z2):** `400` cuando la petición está mal formada o se contradice a sí misma; `409` cuando el payload es válido pero **el estado del servidor cambió** (otro cliente tomó el cupo, el stock se agotó, el pedido ya no está en ese estado); `422` cuando la petición es válida pero **incumple una regla de negocio** (fecha pasada). El cliente ramifica siempre por `code`, nunca por el status HTTP. Backend, mock y este documento comparten la misma tabla.

## Resumen de endpoints

| #   | Método | Ruta                                | Auth          | Descripción                           |
| --- | ------ | ----------------------------------- | ------------- | ------------------------------------- |
| 1.1 | POST   | `/auth/customer/request-code`       | No requerida  | Solicitar código OTP por email        |
| 1.2 | POST   | `/auth/customer/verify-code`        | No requerida  | Verificar OTP e iniciar sesión        |
| 1.3 | POST   | `/auth/admin/login`                 | No requerida  | Iniciar sesión como administrador     |
| 1.4 | GET    | `/auth/me`                          | Requerida     | Datos del usuario autenticado         |
| 1.5 | POST   | `/auth/logout`                      | Requerida     | Cerrar sesión                         |
| 2.1 | GET    | `/menu/today`                       | No requerida  | Menú publicado de hoy                 |
| 3.1 | GET    | `/pickup-slots?date=YYYY-MM-DD`     | No requerida  | Slots de recolección de una fecha     |
| 4.1 | POST   | `/orders`                           | Cliente       | Crear un pedido                       |
| 4.2 | GET    | `/orders/mine?page=&page_size=`     | Cliente       | Listar pedidos del cliente (paginado) |
| 4.3 | GET    | `/orders/{public_id}`               | Cliente/Admin | Detalle de un pedido                  |
| 5.1 | GET    | `/admin/menu/{date}`                | Admin         | Consultar menú de una fecha           |
| 5.2 | PUT    | `/admin/menu/{date}`                | Admin         | Crear o reemplazar menú del día       |
| 5.3 | GET    | `/admin/orders?date=&status=&page=` | Admin         | Listar pedidos para cocina (paginado) |
| 5.4 | PATCH  | `/admin/orders/{public_id}/status`  | Admin         | Actualizar estado de un pedido        |
| 5.5 | GET    | `/admin/pickup-slots?date=`         | Admin         | Consultar slots y cupos               |
| 5.6 | PATCH  | `/admin/pickup-slots/{slot_id}`     | Admin         | Ajustar cupo o bloquear un slot       |
| 6.1 | GET    | `/health`                           | No requerida  | Estado del servicio (cold start)      |

---

## 1. Autenticación (Auth)

### 1.1 Solicitar código OTP

| Campo      | Valor                        |
| ---------- | ---------------------------- |
| **Método** | `POST`                       |
| **Ruta**   | `/auth/customer/request-code` |
| **Auth**   | No requerida                 |

**Body**

```json
{ "email": "cliente@ejemplo.com" }
```

**Respuesta OK (200)** — siempre la misma respuesta, exista o no la cuenta, para no revelar qué correos están registrados:

```json
{ "message": "Si el correo está registrado, recibirás un código." }
```

**Errores:** `429` `RATE_LIMITED` (Demasiadas solicitudes), `500` `INTERNAL_ERROR` (Error enviando correo).

### 1.2 Verificar OTP e iniciar sesión

| Campo      | Valor                        |
| ---------- | ---------------------------- |
| **Método** | `POST`                       |
| **Ruta**   | `/auth/customer/verify-code` |
| **Auth**   | No requerida                 |

**Body**

```json
{
  "email": "cliente@ejemplo.com",
  "code": "123456"
}
```

**Respuesta OK (200)**

```json
{
  "token": "eyJhbGciOiJIUz...",
  "user": {
    "public_id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "cliente@ejemplo.com",
    "role": "CUSTOMER"
  }
}
```

**Errores:** `400` `INVALID_OTP` (Código inválido, expirado o intentos excedidos), `401` `UNAUTHORIZED` (No autorizado).

### 1.3 Iniciar sesión como administrador

| Campo      | Valor                 |
| ---------- | --------------------- |
| **Método** | `POST`                |
| **Ruta**   | `/auth/admin/login`   |
| **Auth**   | No requerida          |

**Body**

```json
{
  "email": "admin@caretto.com",
  "password": "********"
}
```

**Respuesta OK (200)**

```json
{
  "token": "eyJhbGciOiJIUz...",
  "user": {
    "public_id": "550e8400-e29b-41d4-a716-446655440001",
    "email": "admin@caretto.com",
    "role": "ADMIN"
  }
}
```

**Errores:** `400` `VALIDATION_ERROR` (Datos inválidos), `401` `INVALID_CREDENTIALS` (Credenciales incorrectas), `429` `RATE_LIMITED` (Demasiados intentos).

### 1.4 Usuario actual

| Campo      | Valor          |
| ---------- | -------------- |
| **Método** | `GET`          |
| **Ruta**   | `/auth/me`     |
| **Auth**   | Requerida      |

**Respuesta OK (200)**

```json
{
  "public_id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "cliente@ejemplo.com",
  "role": "CUSTOMER"
}
```

**Errores:** `401` `UNAUTHORIZED` (Token ausente o expirado).

### 1.5 Cerrar sesión

| Campo      | Valor           |
| ---------- | --------------- |
| **Método** | `POST`          |
| **Ruta**   | `/auth/logout`  |
| **Auth**   | Requerida       |

**Respuesta OK (200)**

```json
{ "message": "Sesión cerrada" }
```

**Errores:** `401` `UNAUTHORIZED` (Token ausente o expirado).

---

## 2. Menú público (Catálogo)

### 2.1 Obtener menú de hoy

| Campo      | Valor             |
| ---------- | ----------------- |
| **Método** | `GET`             |
| **Ruta**   | `/menu/today`     |
| **Auth**   | No requerida      |

**Respuesta OK (200)**

```json
{
  "menu_day_id": 1,
  "date": "2024-05-20",
  "items": [
    {
      "product_id": 10,
      "name": "Pastel de Chocolate",
      "description": "Delicioso pastel...",
      "price": 250.0,
      "image_url": "https://...",
      "stock_available": 5
    }
  ]
}
```

**Errores:** `404` `MENU_NOT_FOUND` (No hay menú publicado para hoy).

---

## 3. Horarios de recolección (Slots)

### 3.1 Obtener slots disponibles

| Campo      | Valor                        |
| ---------- | ---------------------------- |
| **Método** | `GET`                        |
| **Ruta**   | `/pickup-slots?date=2024-05-20` |
| **Auth**   | No requerida                 |

**Respuesta OK (200)**

```json
[
  { "slot_id": 1, "time": "14:00:00", "is_available": true, "spots_left": 3 },
  { "slot_id": 2, "time": "15:00:00", "is_available": false, "spots_left": 0 }
]
```

**Errores:** `400` `INVALID_DATE` (Fecha ausente o mal formada), `422` `INVALID_DATE` (Fecha anterior a hoy). Retorna array vacío si no hay slots para la fecha.

Los slots con `is_blocked = true` se omiten de esta respuesta. Los slots llenos sí se incluyen con `is_available: false` y `spots_left: 0`.

**Cálculo de «hoy» y «ahora»:** el backend compara `date` y `time` contra el reloj de `AppConfig` (zona `America/Mexico_City`), no contra la zona de la JVM. Un slot de hoy cuya hora ya pasó se devuelve con `is_available: false`; una `date` anterior a hoy responde `422` `INVALID_DATE` sin consultar la base de datos (el `400` del mismo código es solo por formato ausente o inválido).

---

## 4. Pedidos (Customer)

### 4.1 Crear un pedido

| Campo      | Valor                                            |
| ---------- | ------------------------------------------------ |
| **Método** | `POST`                                           |
| **Ruta**   | `/orders`                                        |
| **Auth**   | Requerida (JWT de cliente). **Temporal:** mientras no exista login OTP se acepta sin sesión y el cliente se identifica con `customer_email`. |

**Body**

```json
{
  "slot_id": 1,
  "customer_name": "Mariana López",
  "customer_phone": "5512345678",
  "customer_email": "mariana@ejemplo.com",
  "note": "Sin azúcar extra, por favor",
  "items": [
    { "product_id": 10, "quantity": 1 },
    { "product_id": 12, "quantity": 2 }
  ]
}
```

| Campo | Tipo | Obligatorio | Límite / regla |
| --- | --- | --- | --- |
| `slot_id` | integer | sí | debe existir, no bloqueado y con cupo |
| `customer_email` | string (email) | sí* | 255 caracteres |
| `customer_name` | string | no | 120 caracteres |
| `customer_phone` | string | no | 20 caracteres |
| `note` | string | no | 500 caracteres |
| `items[].product_id` | integer | sí | debe estar en el menú publicado de la fecha del slot y activo |
| `items[].quantity` | integer | sí | ≥ 1; el mismo producto no puede repetirse |

\* obligatorio mientras no haya sesión de cliente; con sesión activa el backend ignora este campo.

**Reglas de negocio (siempre en el servidor):**

- El precio **no** se acepta del front: `unit_price` sale de `price_override` o `base_price` y el total se calcula en el backend.
- Stock disponible = `stock_limit` del día − lo ya vendido para esa fecha (los pedidos cancelados no consumen cupo). `stock_limit = 0` cuenta como agotado, igual que en `GET /menu/today`.
- El menú debe estar **publicado para la fecha del slot**; las fechas pasadas se rechazan.
- El cupo de la franja se toma con bloqueo de fila (`SELECT … FOR UPDATE`), así dos pedidos simultáneos no se llevan el último lugar.
- Los campos del cliente se guardan como *snapshot* en `orders` (igual que `order_items.product_name`).

**Respuesta OK (201 Created)**

```json
{
  "order_public_id": "123e4567-e89b-12d3-a456-426614174000",
  "status": "PENDING",
  "total": 450.0,
  "pickup_time": "14:00:00",
  "message": "¡Pedido confirmado!"
}
```

`pickup_time` y `message` son campos extra para la pantalla de confirmación; los tres obligatorios son `order_public_id`, `status` y `total`.

**Errores:**

| Status | Código | Cuándo |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Body inválido, `quantity < 1`, nota/nombre/teléfono fuera de límite |
| `400` | `PRODUCT_NOT_FOUND` | Producto inexistente, inactivo o fuera del menú de esa fecha |
| `400` | `DUPLICATE_PRODUCT` | El mismo `product_id` aparece dos veces en `items` |
| `401` | `UNAUTHORIZED` | Sin sesión y sin `customer_email` |
| `404` | `SLOT_NOT_FOUND` | `slot_id` inexistente |
| `404` | `MENU_NOT_FOUND` | No hay menú publicado para la fecha del slot |
| `409` | `SLOT_FULL` | Franja bloqueada o sin cupo (otro cliente se llevó el último lugar) |
| `409` | `INSUFFICIENT_STOCK` | No alcanza el `stock_limit` del día (el stock cambió en el servidor) |
| `422` | `INVALID_DATE` | Fecha de recolección pasada (regla de negocio) |

> **Decisión aplicada (D4-Z2):** la asignación `400/409/422` sigue el criterio de la tabla **Reglas generales** (arriba): `400` = petición mal formada, `409` = conflicto con el estado del servidor, `422` = regla de negocio incumplida. El mismo criterio se aplicó en `OrderService`, en el mock (`tools/dev-server.mjs`) y en `docs/openapi.yaml`.

### 4.2 Mis pedidos

| Campo      | Valor                      |
| ---------- | -------------------------- |
| **Método** | `GET`                      |
| **Ruta**   | `/orders/mine`             |
| **Auth**   | Requerida (JWT de cliente) |

**Query params**

| Parámetro   | Tipo    | Default | Descripción                        |
| ----------- | ------- | ------- | ---------------------------------- |
| `page`      | integer | `1`     | Página, base 1                     |
| `page_size` | integer | `20`    | Resultados por página (máx. `100`) |

**Respuesta OK (200)**

```json
{
  "items": [
    {
      "order_public_id": "123e4567-e89b-12d3-a456-426614174000",
      "status": "PREPARING",
      "total": 450.0,
      "created_at": "2024-05-20T08:30:00-06:00"
    }
  ],
  "page": 1,
  "page_size": 20,
  "total_items": 1,
  "total_pages": 1
}
```

Los pedidos se ordenan del más reciente al más antiguo.

**Errores:** `400` `VALIDATION_ERROR` (Página o tamaño inválido), `401` `UNAUTHORIZED` (No autenticado).

### 4.3 Detalle de un pedido

| Campo      | Valor                                |
| ---------- | ------------------------------------ |
| **Método** | `GET`                                |
| **Ruta**   | `/orders/{public_id}`                |
| **Auth**   | Requerida (dueño del pedido o admin) |

**Respuesta OK (200)**

```json
{
  "order_public_id": "123e4567-e89b-12d3-a456-426614174000",
  "status": "PREPARING",
  "total": 450.0,
  "created_at": "2024-05-20T08:30:00-06:00",
  "slot": { "slot_id": 1, "date": "2024-05-20", "time": "14:00:00" },
  "items": [
    {
      "product_id": 10,
      "name": "Pastel de Chocolate",
      "quantity": 1,
      "unit_price": 250.0,
      "subtotal": 250.0
    },
    {
      "product_id": 12,
      "name": "Galleta de mantequilla",
      "quantity": 2,
      "unit_price": 100.0,
      "subtotal": 200.0
    }
  ]
}
```

**Errores:** `401` `UNAUTHORIZED` (No autenticado), `403` `FORBIDDEN` (El pedido no pertenece al cliente), `404` `ORDER_NOT_FOUND` (Pedido no encontrado).

---

## Flujo de estados del pedido

El pago se realiza **al recoger** el pedido; no hay pasarela en P0. El pedido nace en `PENDING`.

| Estado actual | Estados permitidos       |
| ------------- | ------------------------ |
| `PENDING`     | `PREPARING`, `CANCELLED` |
| `PREPARING`   | `READY`, `CANCELLED`     |
| `READY`       | `PAID`, `CANCELLED`      |
| `PAID`        | `DELIVERED`              |
| `DELIVERED`   | — (estado final)         |
| `CANCELLED`   | — (estado final)         |

- `PAID` se registra en mostrador al recibir el pago; `DELIVERED` se marca al entregar.
- No se permite retroceder de estado ni cancelar después de `PAID`.

---

## 5. Panel de administración (Admin)

Todos estos endpoints requieren JWT con `role = 'ADMIN'`; en caso contrario responden `401`/`403`.

### 5.1 Obtener menú de una fecha

| Campo      | Valor                     |
| ---------- | ------------------------- |
| **Método** | `GET`                     |
| **Ruta**   | `/admin/menu/2024-05-21`  |
| **Auth**   | Admin (JWT)               |

**Respuesta OK (200)**

```json
{
  "menu_day_id": 2,
  "date": "2024-05-21",
  "is_published": true,
  "items": [
    {
      "product_id": 10,
      "name": "Pastel de Chocolate",
      "base_price": 250.0,
      "stock_limit": 10,
      "price_override": null
    }
  ]
}
```

**Errores:** `404` `MENU_NOT_FOUND` (No existe menú para esa fecha).

### 5.2 Crear o reemplazar menú del día

| Campo      | Valor                     |
| ---------- | ------------------------- |
| **Método** | `PUT`                     |
| **Ruta**   | `/admin/menu/2024-05-21`  |
| **Auth**   | Admin (JWT)               |

Reemplaza por completo el menú de la fecha indicada (operación idempotente): los ítems enviados sustituyen a los existentes.

**Body**

```json
{
  "is_published": true,
  "items": [
    { "product_id": 10, "stock_limit": 10, "price_override": null }
  ]
}
```

**Respuesta OK (200):** mismo formato que `GET /admin/menu/{date}`.

**Errores:** `400` `PRODUCT_NOT_FOUND` / `DUPLICATE_PRODUCT` (Producto inexistente o duplicado), `401` `UNAUTHORIZED` (No autenticado), `403` `FORBIDDEN` (No es admin).

### 5.3 Obtener todos los pedidos (para cocina)

| Campo      | Valor                                             |
| ---------- | ------------------------------------------------- |
| **Método** | `GET`                                             |
| **Ruta**   | `/admin/orders?date=2024-05-20&status=PENDING`    |
| **Auth**   | Admin (JWT)                                       |

**Query params**

| Parámetro   | Tipo    | Default | Descripción                                  |
| ----------- | ------- | ------- | -------------------------------------------- |
| `date`      | date    | —       | Fecha de recolección (`slot_date`)           |
| `status`    | enum    | —       | Estado del pedido                            |
| `page`      | integer | `1`     | Página, base 1                               |
| `page_size` | integer | `20`    | Resultados por página (máx. `100`)           |

**Respuesta OK (200)**

```json
{
  "items": [
    {
      "order_public_id": "123e4567-e89b-12d3-a456-426614174000",
      "status": "PENDING",
      "total": 450.0,
      "created_at": "2024-05-20T08:30:00-06:00",
      "customer": { "public_id": "550e8400-...", "email": "cliente@ejemplo.com" },
      "slot": { "slot_id": 1, "date": "2024-05-20", "time": "14:00:00" }
    }
  ],
  "page": 1,
  "page_size": 20,
  "total_items": 1,
  "total_pages": 1
}
```

**Errores:** `400` `INVALID_DATE` / `VALIDATION_ERROR` (Fecha o estado inválido), `401` `UNAUTHORIZED` (No autenticado), `403` `FORBIDDEN` (No es admin).

### 5.4 Actualizar estado del pedido

| Campo      | Valor                              |
| ---------- | ---------------------------------- |
| **Método** | `PATCH`                            |
| **Ruta**   | `/admin/orders/{public_id}/status` |
| **Auth**   | Admin (JWT)                        |

**Body**

```json
{ "status": "PREPARING" }
```

Valores permitidos: `PENDING`, `PREPARING`, `READY`, `PAID`, `DELIVERED`, `CANCELLED`. Solo se aceptan las transiciones de la sección [Flujo de estados del pedido](#flujo-de-estados-del-pedido).

**Respuesta OK (200)**

```json
{ "message": "Estado actualizado" }
```

**Errores:** `400` `INVALID_STATUS_TRANSITION` (Transición inválida), `401` `UNAUTHORIZED` (No autenticado), `403` `FORBIDDEN` (No es admin), `404` `ORDER_NOT_FOUND` (Pedido no encontrado).

### 5.5 Obtener slots de una fecha

| Campo      | Valor                            |
| ---------- | -------------------------------- |
| **Método** | `GET`                            |
| **Ruta**   | `/admin/pickup-slots?date=2024-05-20` |
| **Auth**   | Admin (JWT)                      |

**Respuesta OK (200)**

```json
[
  {
    "slot_id": 1,
    "time": "14:00:00",
    "max_capacity": 10,
    "current_orders": 3,
    "is_blocked": false
  }
]
```

**Errores:** `400` `INVALID_DATE` (Fecha inválida), `401` `UNAUTHORIZED` (No autenticado), `403` `FORBIDDEN` (No es admin).

### 5.6 Ajustar o bloquear un slot

| Campo      | Valor                        |
| ---------- | ---------------------------- |
| **Método** | `PATCH`                      |
| **Ruta**   | `/admin/pickup-slots/{slot_id}` |
| **Auth**   | Admin (JWT)                  |

**Body** (al menos un campo)

```json
{ "max_capacity": 8, "is_blocked": true }
```

**Respuesta OK (200):** el slot actualizado, con el mismo formato de `GET /admin/pickup-slots`.

**Errores:** `400` `CAPACITY_BELOW_CURRENT` (`max_capacity` menor que `current_orders`), `401` `UNAUTHORIZED` (No autenticado), `403` `FORBIDDEN` (No es admin), `404` `SLOT_NOT_FOUND` (Slot no encontrado).

---

## 6. Estado del servicio (Health)

| Campo      | Valor          |
| ---------- | -------------- |
| **Método** | `GET`          |
| **Ruta**   | `/health`      |
| **Auth**   | No requerida   |

**Respuesta OK (200)**

```json
{ "status": "ok" }
```

El front usa este endpoint con reintentos para mostrar el estado de "despertando servidor" tras un cold start. Si el servicio aún no está listo, responde `503`.

---

## Fuera de alcance (P0)

- **Encargos personalizados** (pasteles, muffins, galletas a medida con mínimo de 8 días): el front puede mostrar un CTA de contacto, pero no hay endpoints ni persistencia en P0.
- **Pasarela de pago en línea:** el pago se registra al recoger el pedido.

## Decisiones abiertas

Puntos detectados al revisar el contrato contra `PLAN_SPRINT.md` y el ERD. Los resueltos ya están aplicados arriba.

- [x] **Nombres de rutas:** alineados a `PLAN_SPRINT.md` (`/menu/today`, `/pickup-slots`, `/orders/mine`, `/auth/customer/*`).
- [x] **OTP y enumeración de usuarios:** `request-code` responde siempre `200` genérico.
- [x] **Pago y estados:** pago al recoger; flujo de estados definido.
- [x] **Encargos personalizados:** fuera de P0.
- [x] **`is_blocked` en slots:** agregado a `pickup_slots` en los scripts de `ERD/` y en la migración `V2__add_pickup_slots_is_blocked.sql`.
- [x] **`error.code` estable:** agregado al JSON de error junto con la tabla de códigos.
- [x] **Paginación:** `page` / `page_size` en `/orders/mine` y `/admin/orders`, con metadata `total_items`/`total_pages`.
- [x] **Moneda y zona horaria:** montos en MXN y fechas/horas de `America/Mexico_City` (UTC-6).
- [ ] **Diagrama ERD:** el `.mwb` y `ERD_caretto.png` no reflejan todavía `is_blocked`; regenerarlos desde MySQL Workbench.
- [ ] **Idempotencia:** `POST /orders` aún no acepta `Idempotency-Key`.
- [ ] **Límites:** falta definir TTL/intentos de OTP, expiración de JWT y rate limiting por IP/email.
