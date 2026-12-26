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

Ese servidor sirve `front/` **y** simula la API en `/api/v1`, en el mismo origen: login admin, OTP de cliente, pedidos, menú y horarios administrables con estado en memoria. Así se puede probar todo el flujo sin levantar Spring.

Credenciales del mock:

| Caso | Email | Contraseña |
| --- | --- | --- |
| Login correcto | `admin@caretto.com` | `Admin123!` |
| Credenciales incorrectas | `admin@caretto.com` | cualquiera (salvo `ratelimit` / `boom`) |
| Rate limit (429) | `admin@caretto.com` | `ratelimit` |
| Error de servidor (500) | `admin@caretto.com` | `boom` |
| Rol no admin | `cliente@caretto.com` | `Admin123!` |

**OTP en el mock:** en el checkout escribe cualquier correo, pulsa **Enviar código de verificación** y mira la consola donde corre `dev-server.mjs`; ahí se imprime `[OTP mock] Código para tu@correo.com: 123456`. El código dura 10 minutos y es de un solo uso. El token del cliente se guarda aparte del token de admin (`caretto.customer.*`), así que ambas sesiones pueden convivir en el mismo navegador.

Para ver el estado de carga (`Entrando…`):

```powershell
$env:MOCK_DELAY_MS="1500"; node tools/dev-server.mjs
```

Para probar el cold start (E6-05) sin apagar nada:

```powershell
# /health falla 2 veces (503) y luego despierta; el banner aparece y el menú carga solo
$env:MOCK_HEALTH_FAIL_TIMES="2"; node tools/dev-server.mjs

# /health tarda 3 s
$env:MOCK_HEALTH_DELAY_MS="3000"; node tools/dev-server.mjs
```

Cuando el backend real ya tenga los endpoints:

```powershell
$env:API_PROXY="http://localhost:8080"; node tools/dev-server.mjs
```

Eso deja de simular y reenvía `/api/*` a Spring, sin tocar el front ni configurar CORS.

## Estado actual

- **`#login` es real:** llama a `POST /api/v1/auth/admin/login`, guarda el token y valida la sesión con `/auth/me`.
- **OTP de cliente real y obligatorio:** `POST /auth/customer/request-code` y `POST /auth/customer/verify-code` emiten un JWT de cliente; `POST /orders` exige ese token y ya no existe el fallback a "solo correo" cuando la API responde 404. Si el correo cambia, el token verificado se descarta; si la API responde 401, se limpia la sesión de cliente y se pide un código nuevo.
- **Menú, franjas y pedidos son reales:** `GET /menu/today`, `GET /pickup-slots` y `POST /orders`, contra el mock o contra Spring (`API_PROXY`). Si no hay menú publicado, el front muestra el estado vacío (`MOCK_NO_MENU=1` lo simula).
- **Panel admin contra `/admin/**`:** pedidos del día (`GET /admin/orders`, cambio de estado con `PATCH /admin/orders/{id}/status` y confirmación al cancelar), menú por fecha (`GET`/`PUT /admin/menu/{date}`, incluida la creación cuando la fecha aún no tiene menú) y horarios (`GET /admin/pickup-slots`, `PATCH /admin/pickup-slots/{id}` para capacidad y bloqueo). Ya no usa `localStorage` para pedidos, productos ni franjas.
- **Sesiones separadas:** `front/js/api/client.js` manda el token de admin a `/admin/**`, `/auth/me` y `/auth/logout`, y el de cliente a `/orders` y `/auth/customer/**`. Un 401 limpia la sesión correspondiente y dispara `caretto:session-expired` o `caretto:customer-session-expired`.
- El catálogo del panel se arma con los productos que devuelven `GET /menu/today` y `GET /admin/menu/{date}` (mismos nombres y precios que el seed V4). No hay endpoint público de productos en el contrato.
- **Cold start (E6-05):** al iniciar se consulta `GET /api/v1/health` (público, sin token) con 4 intentos y backoff 2 s / 4 s / 8 s. Mientras espera se muestra el banner “Despertando servidor, puede tardar unos segundos…” (aparece a los ~1.2 s si el primer ping tarda o al primer fallo); al agotar intentos pasa a error con botón **Reintentar**. Al quedar listo se cargan menú, franjas y, si aplica, el panel.
- **Formspree:** el modal de cotización valida que `action` sea `https://formspree.io/f/<ID>` y no `TU_ID_AQUI`. Sin ID real muestra un aviso en rojo y no hace el POST; con ID real envía e informa éxito/error.
- Pendiente: ID real de Formspree (`front/index.html`, modal de cotización). Guía de pruebas manuales en `docs/GUIA_PRUEBAS_MANUALES.md`.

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
- Horas de recogida: las trae `GET /pickup-slots?date=` (con `slot_id`, cupo y disponibilidad reales; los bloqueados no se ofrecen).
- Confirmación con resumen y mensaje de siguiente paso.
- Errores de pedido traducidos por `code` (`SLOT_FULL`, `INSUFFICIENT_STOCK`, `INVALID_DATE`, `INVALID_OTP`…), ver `docs/api-design.md` §4.1.
- Asistente de encargo: **archivado**, fuera del MVP. El código sigue en `js/app.js` pero no es alcanzable.
- Panel con fecha seleccionable: pedidos del día con estados en español y solo las transiciones permitidas (`PENDING → PREPARING | CANCELLED`, etc.), estadísticas (Pedidos, Pendientes, Listos, Entregados), editor completo del menú del día (incluir, `stock_limit`, `price_override`, publicado/borrador) y gestión de franjas (capacidad, bloquear/desbloquear, "Desbloquear todas").
- Los cambios del panel recargan los datos públicos: el menú/stock, las franjas y el estado agotado de los productos se reflejan en la tienda.

## Datos de la demo

- Catálogo y precios coinciden con el seed V4 de la base de datos.
- En el mock, los pedidos, menús y franjas viven en memoria: al reiniciar `dev-server.mjs` vuelve al estado inicial (menú de hoy publicado, slots de hoy y mañana, sin pedidos).
- Para limpiar la sesión del navegador, borra las claves `caretto.*` y `token` de `localStorage`/`sessionStorage` o abre una ventana privada.
- El mock acepta `MOCK_HEALTH_FAIL_TIMES` y `MOCK_HEALTH_DELAY_MS` para simular cold start; ver `tools/dev-server.mjs` y `docs/GUIA_PRUEBAS_MANUALES.md`.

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
