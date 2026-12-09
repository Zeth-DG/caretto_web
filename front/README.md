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

- **`#login` es real:** llama a `POST /api/v1/auth/admin/login`, guarda el token y valida la sesión con `/auth/me`.
- **Menú, franjas y pedidos son reales:** `GET /menu/today`, `GET /pickup-slots` y `POST /orders`, contra el mock o contra Spring (`API_PROXY`). Si no hay menú publicado, el front muestra el estado vacío (`MOCK_NO_MENU=1` lo simula).
- El catálogo usa los mismos productos y precios que el seed V4 (`Croissant de chocolate`, `Nido de manzana con queso`, `Tarta de frambuesa`, `Tarta de uva`).
- El panel guarda los pedidos del día en `localStorage` (espejo local); la disponibilidad de cupos y stock viene de la API.
- Pendiente: verificación por OTP (`/auth/customer/request-code` y `/verify-code`) y `GET /health`, que aún no están implementados.

## Pantallas

| Ruta | Pantalla |
| --- | --- |
| `#inicio` | Inicio: hero full-bleed de temporada, menú del día, accesos a pedido y sección “Acerca de nosotros” |
| `#pedido` | Pedido normal: productos fijos y del día, carrito y hora de recogida |
| `#personalizado` | **Archivado, fuera del MVP (Capa 2).** El asistente ya no existe en `index.html` y la ruta no está en `ROUTES`, así que `#personalizado` cae en `#inicio` |
| `#confirmacion` | Resumen del pedido o solicitud y siguiente paso |
| `#login` | Acceso al panel interno (login real contra la API) |
| `#panel` | Panel de la responsable (requiere sesión válida) |

El acceso al panel está en el pie: **Acceso tienda**.

## Qué es funcional

- Carrito con cantidades, total y persistencia en `localStorage`.
- Home con hero a todo el ancho “Sabores de diciembre”: fondo de marca con el logo, tipografía y altura fluidas según la pantalla.
- Sección “Acerca de nosotros” con el enfoque de obrador familiar.
- Horas de recogida: las trae `GET /pickup-slots` (respaldo local de 12:00 a 19:30; la tienda cierra a las 20:00).
- Confirmación con resumen y mensaje de siguiente paso.
- Errores de pedido traducidos por `code` (`SLOT_FULL`, `INSUFFICIENT_STOCK`, `INVALID_DATE`…), ver `docs/api-design.md` §4.1.
- Asistente de encargo: **archivado**, fuera del MVP. El código sigue en `js/app.js` pero no es alcanzable.
- Panel con pedidos del día, cambio de estado, activación de productos y bloqueo de franjas.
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
