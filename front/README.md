# Caretto · tienda en línea

Tienda de una sola página para Caretto, con la paleta y la tipografía entregadas por el cliente.

## Identidad visual

- Colores en `css/styles.css` a partir de `archivos_compartidos_cliente/Paleta_Colores`:
  - Azul Caretto `#2B6CB0`, Azul Bistró profundo `#1A365D`, Chocolate `#2D241E`
  - Trigo `#D4A373`, Crema `#FAF6F0`, Arena `#F5EFE6`
  - Estados: éxito `#2E7D5B`, error `#C0392B`, aviso `#C99700`
- Tipografía: **Fraunces** para títulos y **Plus Jakarta Sans** para textos, botones y precios. Ambas se sirven localmente desde `assets/fonts/`.
- Logo del cliente en `assets/caretto-logo.png`.
- Los mensajes de error (login, formularios) se muestran siempre en rojo.

## Cómo correrla

Ya no se abre con doble clic: ahora usa módulos ES y llamadas a `/api`, así que necesita un servidor.

```powershell
node tools/dev-server.mjs
```

Luego abre:

```
http://localhost:5500
```

Ese servidor sirve `front/` **y** simula la API en `/api/v1`, en el mismo origen. Así puedes trabajar en el login sin esperar a que el backend de Spring tenga los endpoints.

Credenciales del mock:

| Caso | Email | Contraseña |
| --- | --- | --- |
| Login correcto | `admin@caretto.com` | `Admin123!` |
| Credenciales incorrectas | `admin@caretto.com` | cualquiera |
| Rate limit (429) | `admin@caretto.com` | `ratelimit` |
| Error de servidor (500) | `admin@caretto.com` | `boom` |
| Rol no admin | `cliente@caretto.com` | `Admin123!` |

Para ver el estado de carga (`Entrando…`):

```powershell
$env:MOCK_DELAY_MS="1500"; node tools/dev-server.mjs
```

Cuando el backend real ya tenga los endpoints:

```powershell
$env:API_PROXY="http://localhost:8080"; node tools/dev-server.mjs
```

Eso deja de simular y reenvía `/api/*` a Spring, sin tocar el front ni configurar CORS.

## Estado actual

- **`#login` ya es real:** llama a `POST /api/v1/auth/admin/login`, guarda el token y valida la sesión con `/auth/me`.
- El catálogo usa los mismos productos y precios que el seed V4 (`Croissant de chocolate`, `Nido de manzana con queso`, `Tarta de frambuesa`, `Tarta de uva`).
- Los pedidos y la disponibilidad viven en `localStorage`.
- El siguiente paso es mover menú, pedidos y disponibilidad a la API (`/menu/today`, `/pickup-slots`, `/orders`).

## Pantallas

| Ruta | Pantalla |
| --- | --- |
| `#inicio` | Inicio: hero full-bleed de temporada, menú del día, accesos a pedido y sección “Acerca de nosotros” |
| `#pedido` | Pedido normal: productos fijos y del día, carrito y hora de recogida |
| `#personalizado` | Pedido personalizado: asistente de 4 pasos, mínimo 8 días |
| `#confirmacion` | Resumen del pedido o solicitud y siguiente paso |
| `#login` | Acceso al panel interno (login real contra la API) |
| `#panel` | Panel de la responsable (requiere sesión válida) |

El acceso al panel está en el pie: **Acceso tienda**.

## Qué es funcional

- Carrito con cantidades, total y persistencia en `localStorage`.
- Home con hero a todo el ancho “Sabores de diciembre”: fondo de marca con el logo, tipografía y altura fluidas según la pantalla.
- Sección “Acerca de nosotros” con el enfoque de obrador familiar y acceso a encargos.
- Horas de recogida de 12:00 a 19:30 (tienda abierta hasta las 20:00).
- Envío como excepción, solo con franjas de 14:00–16:00 y 18:00–20:00.
- Asistente de encargo con tipo de producto, detalles dinámicos y validación de 8 días.
- Confirmación con resumen y mensaje de siguiente paso.
- Panel con pedidos del día agrupados por hora, cambio de estado, activación de productos y bloqueo de franjas.
- Los cambios del panel se reflejan en la tienda (productos agotados y horas bloqueadas).

## Datos de la demo

- Catálogo y precios coinciden con el seed V4 de la base de datos.
- Los pedidos de ejemplo se generan una vez al día. Los pedidos nuevos se añaden al panel.
- Para reiniciar la demo, borra las claves `caretto.*` de `localStorage` o abre una ventana privada.

## Estructura

```text
index.html
css/styles.css
js/app.js
js/api/
js/views/
assets/            logo y fuentes
vendor/bootstrap/
```
