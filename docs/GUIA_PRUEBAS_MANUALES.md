# Guía de pruebas manuales - Caretto MVP (deploy)

**Qué cubre:** menú público, pedido pickup con OTP, panel admin real, cold start (E6-05), formulario de cotización (Formspree), sesiones JWT y revisión rápida móvil/accesibilidad.

**Para quién:** cualquier integrante del equipo que valide la demo sin tocar código (por ejemplo QA: Ale).

**Entorno principal (deploy):**

| Pieza | URL / servicio |
|---|---|
| **Frontend** | `https://caretto-web.pages.dev` (Cloudflare Pages; build output `front`) |
| **Proxy `/api/*`** | Pages Function `functions/api/[[path]].js` → `API_ORIGIN` |
| **Backend** | `https://caretto-atelier.onrender.com/api/v1` (Render Free, Docker + Spring Boot) |
| **Base de datos** | Neon PostgreSQL (rama de producción) con Flyway `V1`–`V7` |

> **Regla de oro:** ninguna credencial real (`DB_PASSWORD`, `JWT_SECRET`, `EMAIL_API_KEY`, tokens JWT) se pega en el repo, en capturas ni en el chat del equipo.
>
> **Entorno compartido:** el deploy usa una sola base demo en Neon. No borres datos ni cambies la contraseña del admin; si despublicas el menú, cambias stock/capacidad o creas pedidos de prueba, **restaura el estado** al terminar (menú publicado, franjas desbloqueadas, stock razonable).

---

## 1. Preparación

### 1.1 Requisitos

- Navegador moderno (Chrome/Edge/Firefox) con DevTools (`F12`).
- Conexión a internet. **No** necesitas Node, Java ni credenciales de Neon para probar el deploy.
- Para el flujo de OTP: acceso al correo autorizado de la cuenta Resend (ver §1.3).
- Opcional: PowerShell con `curl.exe` para el smoke test del §8.

### 1.2 Estado del deploy y cold start

Antes de empezar, comprueba que el proxy y la API respondan:

```powershell
curl.exe -s -i https://caretto-atelier.onrender.com/api/v1/health
curl.exe -s -i https://caretto-web.pages.dev/api/v1/health
```

Ambos deben devolver `200 {"status":"ok"}`. [x]

- **Render Free se duerme tras ~15 min sin tráfico** y tarda **~60–90 s** en despertar.
- El front lo tolera solo: al abrir `https://caretto-web.pages.dev` muestra el banner amarillo **"Despertando servidor, puede tardar unos segundos."** y reintenta hasta **~2 min** (11 intentos; backoff 2, 4, 8, 10 y 15 s; timeout 10 s por intento) antes de mostrar el error rojo con **Reintentar**.
- Si haces `curl` antes de abrir el front, Render despierta y la prueba de cold start ya no se puede observar. Para probar cold start real, deja Render inactivo >15 min y **abre directamente el front**.

### 1.3 Credenciales y datos demo

| Dato | Valor | Notas |
|---|---|---|
| Admin | `admin@caretto.com` / `Admin123!` | Seed `V4`. Si en producción se cambió la contraseña, pídela a Zeth. |
| Menú de hoy | Debe estar **publicado** | El seed `V4` solo publica la fecha en que se aplicó la migración. Si el home dice "Hoy no hay menú publicado", publícalo desde el panel (AD-15/AD-16) o según `docs/GUIA_DEPLOY.md` §5.4. |
| Franjas de hoy | Deben existir y estar desbloqueadas | `V4` crea franjas 12:00/14:00 solo para la fecha de migración y el día siguiente. Si faltan o están vencidas, ajústalas desde el panel/API admin antes de probar `#pedido`. |
| OTP de cliente | Llega por correo (Resend) | **Resend sin dominio verificado solo entrega al correo de la cuenta Resend.** Usa ese correo para pruebas de OTP; otros destinatarios pueden fallar (pendiente de verificación de dominio). En producción el código **no** se imprime en consola. |

### 1.4 Cuidados con límites reales y datos compartidos

- **Login admin:** 5 intentos fallidos seguidos con el mismo correo bloquean el login ~15 min (`429 RATE_LIMITED`). No encadenes intentos fallidos con `admin@caretto.com` salvo en AD-03, y coordínalo.
- **OTP cliente:** cooldown de 60 s entre solicitudes, máximo 5 solicitudes/15 min, 5 intentos fallidos invalidan el código y TTL de 10 min. Aplica igual que en backend local.
- **Pedidos:** crea solo los pedidos de prueba necesarios; luego cancélalos desde el panel si quieres liberar cupo/stock.
- **Menú/franjas:** si despublicas el menú o cambias stock/capacidad/bloqueos, restaura el estado al terminar.
- **Cold start:** no despiertes Render con `curl` justo antes de CS-02.

### 1.5 Estado limpio antes de empezar

Abre una ventana privada/incógnito o borra en DevTools → Application → Local/Session Storage:

```text
token
caretto.auth.v1
caretto.user
caretto.customer.email
caretto.customer.token
caretto.customer.user
caretto.cart.v1
```

- El token de admin vive en `localStorage.token` y la marca de sesión en `sessionStorage['caretto.auth.v1']`.
- La sesión de cliente vive en `localStorage['caretto.customer.*']`.
- **No** hay estado de pedidos/menú/franjas en `localStorage`: todo viene de `/api/v1` (vía proxy de Cloudflare Pages hacia Render).

---

## 2. Pruebas de cold start (E6-05)

**Qué debe hacer el front:** al cargar llama a `GET /api/v1/health`; si falla o tarda, muestra **"Despertando servidor, puede tardar unos segundos."** sin romper la pantalla; reintenta con backoff creciente **2, 4, 8, 10 y 15 s** (11 intentos, timeout 10 s por intento, ~2 min en total); si se agotan, muestra el banner rojo con **Reintentar**.

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **CS-01** | Arranque en caliente | Con Render ya despierto (últimos minutos con actividad), abre `https://caretto-web.pages.dev/#inicio` | No aparece el banner (o desaparece muy rápido); menú de hoy y franjas cargan directo | [PENDIENTE / N/A] |
| **CS-02** | Cold start real | Deja Render sin tráfico >15 min; abre `https://caretto-web.pages.dev/#inicio` con caché desactivada/incógnito; **no** hagas `curl` antes | Aparece el banner amarillo "Despertando servidor, puede tardar unos segundos." con **Reintentar ahora**; el menú **no** muestra error definitivo mientras espera; en ~60–120 s el banner desaparece y cargan los 4 productos **sin pulsar Reintentar ni recargar** | [x] |
| **CS-03** | Reintentar ahora durante la espera | Durante CS-02, con el banner amarillo visible, pulsa **Reintentar ahora** | Se cancela la espera pendiente y se lanza un nuevo intento inmediato; no quedan dos ciclos duplicados ni errores de JS | [PENDIENTE / N/A] |
| **CS-04** | Recarga tras despertar | Tras CS-02, recarga la página | Carga normal sin banner de cold start; menú/franjas responden rápido | [x] |
| **CS-05** | Se agotan intentos + Reintentar | En DevTools → Network → **Request blocking**, bloquea `*api/v1/health*`, recarga y espera ~2 min; luego quita el bloqueo y pulsa **Reintentar** | El banner pasa a rojo: "No pudimos conectar con el servidor..."; el botón cambia a **Reintentar** y el menú muestra error con su propio reintento; al quitar el bloqueo y pulsar **Reintentar**, el banner desaparece y cargan menú/franjas sin recargar la página | [x] |

**Notas de inspección (DevTools → Network):**

- `GET /api/v1/health` **no** lleva cabecera `Authorization` (es público; no debe tocar sesiones).
- La petición sale a `https://caretto-web.pages.dev/api/v1/health` (mismo origen; el proxy la reenvía a Render).
- Secuencia esperada de tiempos: intento 1 → +2 s → intento 2 → +4 s → intento 3 → +8 s → intento 4 → +10 s → intento 5 → +15 s… (hasta 11 intentos, ~2 min).
- En consola puede haber errores de red esperados mientras Render despierta; no debe haber `Uncaught`/errores de JS.
- Durante el cold start es normal ver `502`/timeout en la petición del proxy; si al final el banner rojo persiste con `500 API_ORIGIN_MISSING` o `502 SERVICE_UNAVAILABLE` después de >2 min y `curl` directo a Render ya da `200`, repórtalo como bug de proxy/configuración, no como cold start.

---

## 3. Pruebas de Formspree (cotización)

El formulario del pie **Cotizar pedido personalizado** está en `front/index.html` (`#formCotizacion`). **Estado actual: en espera** hasta que exista el ID real de Formspree; hoy el `action` conserva `TU_ID_AQUI`.

**Cómo configurarlo cuando tengas el ID real:**

1. Entra a Formspree y crea/abre el formulario; copia el ID de la URL `https://formspree.io/f/<ID>`.
2. En `front/index.html`, sustituye `TU_ID_AQUI` por ese ID en el `action` de `#formCotizacion`. No cambies los `name` de los campos (`nombre`, `correo`, `telefono`, `fecha_evento`, `detalles`).
3. Haz commit/push a la rama que despliega Cloudflare (`develop`) y recarga con caché desactivada (`Ctrl + Shift + R`).

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **FM-01** | Placeholder sin ID | Sin editar `index.html`, abre el modal del pie, llena todos los campos y pulsa **Enviar solicitud** | Mensaje en rojo: "El formulario de cotización aún no está configurado. Escríbenos a contacto@caretto.com."; **no** se hace ningún POST a `formspree.io` (verifícalo en Network); el botón vuelve a estar habilitado | [x] |
| **FM-02** | Envío correcto (requiere ID real) | Con el ID real desplegado, llena y envía | El botón muestra `Enviando.`; aparece "¡Gracias! Recibimos tu solicitud y te contactamos pronto." en verde; el formulario se limpia y el modal se cierra solo a los ~3 s | [ BLOQUEADO] |
| **FM-03** | Validación HTML | Intenta enviar con campos obligatorios vacíos o correo inválido | El navegador detiene el envío y resalta el campo (no se manda red) | [x] |
| **FM-04** | Fallo de red (requiere ID real) | Con el ID real, DevTools → Network → Offline, e intenta enviar | Mensaje en rojo: "No pudimos enviar tu solicitud. Escríbenos a contacto@caretto.com."; el botón se rehabilita | [ BLOQUEADO] |
| **FM-05** | Cierre manual (requiere ID real) | Durante el mensaje verde de FM-02, cierra el modal con la X o Cancelar antes de 3 s | El temporizador se cancela y el modal no intenta cerrarse de nuevo | [ BLOQUEADO] |

> FM-02, FM-04 y FM-05 quedan **en espera** hasta cargar el ID real de Formspree. FM-01 y FM-03 sí se pueden ejecutar hoy en el deploy.

---

## 4. Flujo cliente (público + pedido pickup)

Base: `https://caretto-web.pages.dev`. Sustituye `#ruta` por `#inicio`, `#pedido`, etc.

### 4.1 Menú y carrito

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **CL-01** | Home con datos reales | Abre `https://caretto-web.pages.dev/#inicio` | "Menú del día" muestra los productos reales publicados hoy con nombre, descripción, precio en MXN (`$35.00 MXN`, etc.) y fecha de hoy en CDMX; enlace **Pedir** en los disponibles | [ ] |
| **CL-02** | Menú no publicado | Desde el panel admin (AD-16) despublica el menú de hoy y recarga `#inicio`; luego vuelve a publicarlo | Estado vacío: "Hoy no hay menú publicado. Vuelve pronto." **no** un error rojo. Restaura el menú publicado al terminar | [x] |
| **CL-03** | Detalle de producto agotado | En el panel pon `stock_limit = 0` para un producto y guarda; ve a `#pedido` | La tarjeta muestra **Agotado** y no permite añadir; en el home aparece como no disponible. Restaura el stock al terminar | [x] |
| **CL-04** | Carrito y stock | En `#pedido`, añade productos con `+`, quita con `-` o **Quitar** | Contadores, total y barra inferior se actualizan; no deja superar `stock_available`; al recargar la página el carrito persiste (`caretto.cart.v1`) | [ ] |
| **CL-05** | Franjas reales | Abre `#pedido` y despliega **Hora de recogida** | Lista las franjas disponibles de hoy que devuelve la API (p. ej. 12:00 y 14:00 si están configuradas); las bloqueadas no aparecen; las llenas salen deshabilitadas con "sin cupo" | [x] |
| **CL-06** | Validación de campos | Pulsa **Continuar →** con carrito vacío / sin hora / sin nombre / correo inválido | El botón está deshabilitado sin productos; al validar, los campos inválidos se marcan en rojo con `aria-invalid="true"`; al corregirlos se limpia solo | [ ] |

### 4.2 OTP obligatorio y creación del pedido

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **CL-07** | Aparece bloque OTP | Escribe un correo válido en **Correo electrónico** | Aparece el botón **Enviar código de verificación** (sin correo válido está oculto) | [x] |
| **CL-08** | Pedido sin verificar | Llena hora/nombre/correo y pulsa **Continuar →** sin verificar OTP | No se crea pedido; mensaje "Verifica tu correo electrónico con el código antes de continuar." y scroll al bloque OTP | [BLOQUEADO] |
| **CL-09** | Solicitar código | Pulsa **Enviar código de verificación** (usa el correo autorizado de Resend) | Mensaje genérico "Si el correo está registrado, recibirás un código de verificación."; aparece el campo de código; llega un correo de Resend con un código de 6 dígitos. **No** debe aparecer el código en consola del navegador ni en logs públicos | [ ] |
| **CL-10** | Código incorrecto | Escribe `000000` y pulsa **Verificar** | Mensaje "El código no es correcto o expiró."; el campo sigue disponible para reintentar | [ ] |
| **CL-11** | Código correcto | Escribe el código recibido por correo y pulsa **Verificar** | Estado "Correo verificado ✓"; desaparecen botón de envío y campo de código; el token de cliente queda en `caretto.customer.token` | [ ] |
| **CL-12** | Confirmar pedido | Con correo verificado y datos completos, pulsa **Continuar →** | Navega a `#confirmacion` con código UUID (`order_public_id`), resumen, hora y total en MXN; el carrito se vacía; el pedido aparece en el panel admin | [x] |
| **CL-13** | Stock y cupo descontados | Tras CL-12, vuelve a `#inicio` / `#pedido` | El `stock_available` del producto bajó en la cantidad pedida y la franja muestra un cupo menos (`spots_left`) | [x] |
| **CL-14** | Cambiar correo invalida OTP | Tras CL-11, cambia el correo por otro distinto | Se descarta el token de cliente; el bloque OTP vuelve a pedir verificación para el nuevo correo | [ ] |
| **CL-15** | Código usado / expirado | Reutiliza un código ya verificado (o espera >10 min) | `400 INVALID_OTP`; el front muestra "El código no es correcto o expiró." | [ ] |
| **CL-16** | Cooldown / rate limit OTP | Pide código dos veces seguidas (<60 s) o supera 5 solicitudes en 15 min con el mismo correo | `429 RATE_LIMITED`; el front muestra "Demasiadas solicitudes. Espera un momento y vuelve a intentar." | [ ] |
| **CL-17** | Demasiados intentos | Falla el código 5 veces con el mismo correo | El código queda invalidado (`INVALID_OTP`); hay que solicitar uno nuevo | [ ] |
| **CL-18** | Token de cliente expirado/inválido | En DevTools: `localStorage.setItem('caretto.customer.token','invalido')`; intenta confirmar un pedido | `401`: se limpia solo la sesión de cliente (`caretto.customer.*`), no la de admin; mensaje "Tu verificación expiró. Solicita un código y verifica tu correo de nuevo." y el bloque OTP vuelve a mostrarse | [BLOQUEADO] |
| **CL-19** | Franja llena | Desde el panel pon capacidad `0` en una franja (o llena el cupo con pedidos); recarga `#pedido` | La franja aparece deshabilitada con "sin cupo"; si se fuerza el envío, el backend responde `409 SLOT_FULL` y el front muestra "Ese horario ya no tiene cupo disponible. Elige otro." | [x] |
| **CL-20** | Stock insuficiente | Deja stock 1 de un producto, añade 1 y antes de confirmar baja el stock a 0 desde el panel (u otro pedido); confirma | `409 INSUFFICIENT_STOCK`; mensaje "No queda suficiente stock de uno de tus productos. Reduce cantidades." | [x] |

> En el deploy aplican las reglas reales de OTP (cooldown, TTL, intentos, uso único) y de rate limit. Si Resend aún no tiene dominio verificado, CL-09/CL-11 solo funcionan con el correo de la cuenta Resend; deja constancia del bloqueo en lugar de marcarlo como fallo del front.

---

## 5. Panel admin

Ruta `https://caretto-web.pages.dev/#login` (enlace **Acceso tienda** en el pie) → `#panel`. Requiere JWT de rol `ADMIN`.

### 5.1 Acceso y sesión

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **AD-01** | Validación del formulario | Entra a `#login` y envía vacío o correo mal formado | Mensaje en rojo; campos inválidos marcados con `aria-invalid`; se limpia al escribir | [PENDIENTE / N/A] |
| **AD-02** | Credenciales incorrectas | `admin@caretto.com` + contraseña errónea | Mensaje "Correo o contraseña incorrectos." (401); no entra | [x] |
| **AD-03** | Rate limit de login (opcional) | 5 intentos fallidos seguidos con el mismo correo | `429`: "Demasiados intentos. Espera un minuto e inténtalo de nuevo." **Cuidado:** bloquea el login admin ~15 min; hazlo coordinado y al final de la sesión | [x] |
| **AD-04** | Rol no admin | No aplica en el deploy con el seed actual (solo existe `admin@caretto.com`; no hay usuario admin de otro rol). Cubierto por tests backend/mock local | Mensaje "Esta cuenta no tiene acceso al panel." (se valida en backend con 403 `FORBIDDEN`); no guarda sesión de admin | N/A deploy |
| **AD-05** | Error de servidor | No se puede forzar un 500 controlado en el deploy sin afectar el servicio; cubierto por tests backend/mock local | Mensaje "El servidor falló. Inténtalo de nuevo en un momento." (500) | N/A deploy |
| **AD-06** | Login correcto | `admin@caretto.com / Admin123!` (o la contraseña vigente en prod) | Botón `Entrando.`; entra a `#panel`; se guarda `token` y `caretto.auth.v1`; el panel carga pedidos, menú y franjas de hoy | [x] |
| **AD-07** | Panel sin sesión | Cerrar sesión o borrar `token`/`caretto.auth.v1` y abrir `#panel` | Redirige a `#login`; no se muestran datos ni se puede operar | [PENDIENTE / N/A] |
| **AD-08** | Sesión expirada | En `#panel`, en DevTools: `localStorage.setItem('token','invalido')`; cambia la fecha o intenta una acción | `401`: se limpia la sesión de admin, redirige a `#login` con "Tu sesión expiró. Inicia sesión de nuevo." | [PENDIENTE / N/A] |
| **AD-09** | Logout | Pulsa **Salir** | Llama a `POST /auth/logout` (si falla, igual limpia local), borra sesión y vuelve a `#login` | [x] |

### 5.2 Pedidos del día

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **AD-10** | Listado y estadísticas | Con un pedido creado en §4, abre `#panel` con fecha de hoy | Aparece el pedido con `#` corto del UUID, correo, hora de recogida, hora de creación, total y estado **Pendiente**; las tarjetas Pedidos/Pendientes/Listos/Entregados cuadran | [PENDIENTE / N/A] |
| **AD-11** | Flujo de estados completo | Cambia el pedido: Pendiente → En preparación → Listo → Pagado → Entregado | Cada cambio llama a `PATCH /admin/orders/{id}/status` y se refleja en la lista; en **Entregado** desaparece el selector y queda la etiqueta fija | [ ] |
| **AD-12** | Cancelar libera cupo | Crea un pedido en una franja; anota `spots_left`; en el panel elige **Cancelar pedido** y confirma | Pide confirmación; el pedido queda **Cancelado** (final, sin más cambios) y el cupo de la franja sube en 1 tanto en el panel como en `#pedido` | [PENDIENTE / N/A] |
| **AD-13** | Filtro por fecha | Cambia la fecha en el calendario del panel a mañana | Recarga pedidos, menú y franjas de esa fecha; los pedidos de hoy ya no aparecen | [x] |
| **AD-14** | Panel no usa localStorage para datos | Revisa DevTools → Application con el panel abierto | Solo hay claves de sesión (`token`, `caretto.*`); no hay pedidos/menú/franjas guardados en el navegador | [PENDIENTE / N/A] |

### 5.3 Menú del día

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **AD-15** | Editar menú existente | En `#panel`, desmarca un producto, cambia `stock_limit` de otro, pon un `price_override` y guarda | `PUT /admin/menu/{hoy}` reemplaza el menú; en `#pedido`/`#inicio` se reflejan los cambios (producto fuera = agotado; precio nuevo visible). Restaura valores al terminar | [x] |
| **AD-16** | Publicado / borrador | Apaga el interruptor **Publicado** y guarda; recarga `#inicio` | El home muestra "Hoy no hay menú publicado" (`404 MENU_NOT_FOUND`); vuelve a encenderlo y guardar → menú visible otra vez | [x] |
| **AD-17** | Crear menú en fecha sin menú | Cambia la fecha a un día futuro sin menú | El panel indica "No existe menú para esta fecha.", lista el catálogo conocido; selecciona productos y guarda → `PUT` crea el menú (`Borrador` por defecto o según el switch) | [ ] |
| **AD-18** | Validación de stock/precio | Intenta guardar con stock vacío, negativo o decimal, o precio `0`/negativo | No guarda; mensaje en rojo explicando el campo y foco en el input inválido | [ ] |
| **AD-19** | Lista vacía | Desmarca todos los productos y guarda (con el menú despublicado si quieres) | Es válido: `PUT` con `items: []`; el menú queda sin productos. Restaura el menú de hoy al terminar | [ ] |

### 5.4 Franjas de recogida

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **AD-20** | Cambiar capacidad | Edita la capacidad de una franja (ej. 10 → 3) y confirma | `PATCH /admin/pickup-slots/{id}`; la fila muestra `0 / 3`; en `#pedido` el `spots_left` baja a 3 | [ ] |
| **AD-21** | Capacidad menor a pedidos actuales | Con una franja que tiene 1 pedido, intenta bajar la capacidad a 0 | `400 CAPACITY_BELOW_CURRENT`: "La capacidad no puede ser menor que los pedidos actuales de la franja."; se restaura el valor | [ ] |
| **AD-22** | Bloquear / desbloquear | Pulsa **Bloquear** en una franja y recarga `#pedido`; luego **Desbloquear** | Bloqueada: aparece el pill **Bloqueado** en el panel y la franja desaparece de `#pedido`; al desbloquear vuelve | [ ] |
| **AD-23** | Desbloquear todas | Bloquea 2 franjas y pulsa **Desbloquear todas** | Se envían los `PATCH` necesarios, el resumen queda "0 de N franjas bloqueadas" y el botón se deshabilita | [ ] |
| **AD-24** | Validación de capacidad | Escribe en capacidad `-1`, vacío o decimal | No envía; mensaje en rojo y restaura el valor anterior | [x] |

---

## 6. Revisión rápida de accesibilidad y móvil

Probar en escritorio y en DevTools → modo dispositivo (`375x667` y `390x844`) contra `https://caretto-web.pages.dev`.

| ID | Qué revisar | Resultado esperado | Estado |
|---|---|---|---|
| **UX-01** | Sin scroll horizontal en `#inicio`, `#pedido`, `#login`, `#panel` | `document.documentElement.scrollWidth <= window.innerWidth` en móvil | [x] |
| **UX-02** | Banner de cold start en móvil | El texto y el botón se acomodan en 1-2 líneas sin cortarse ni tapar el menú (se puede revisar durante un cold start real o con el health bloqueado como en CS-05) | [x] |
| **UX-03** | Navegación por teclado | `Tab`/`Enter` recorren enlaces, carrito, OTP, login y panel con foco visible; el skip-link "Saltar al contenido" funciona | [x] |
| **UX-04** | Labels y errores | Campos de `#pedido`, `#login` y modal de cotización tienen `<label>` asociado; errores visibles y anunciados (`role="alert"`/`aria-live`) | [x] |
| **UX-05** | Botones táctiles y textos | Botones principales y controles de cantidad son tocables sin encimarse; textos legibles sin zoom | [x] |
| **UX-06** | Movimiento reducido | Con `prefers-reduced-motion` activo, el banner no pulsa y las vistas no animan | [x] |

---

## 7. Cómo reportar un bug

Incluye siempre:

1. Entorno (**Deploy** `https://caretto-web.pages.dev` / API directa / local) y fecha/hora en CDMX.
2. ID del caso (`CS-02`, `CL-12`, `AD-16`…).
3. Pasos exactos y resultado real vs. esperado.
4. Captura o texto de: consola del navegador, pestaña Network (URL `.../api/v1/...`, status + `code` del JSON) y, si aplica, logs de Render (sin secretos).
5. **Nunca** adjuntes tokens JWT completos, contraseñas, `DB_PASSWORD` ni `EMAIL_API_KEY`.

---

## 8. Smoke test y pruebas automatizadas relacionadas

### 8.1 Smoke test del deploy (PowerShell)

```powershell
curl.exe -s -i https://caretto-atelier.onrender.com/api/v1/health
curl.exe -s -i https://caretto-web.pages.dev/api/v1/health
curl.exe -s https://caretto-web.pages.dev/api/v1/menu/today
```

Esperado:
- Ambos `health` → `200 {"status":"ok"}`.
- `menu/today` → `200` con `menu_day_id`, `date` y `items` (productos del day publicado). Si devuelve `404 MENU_NOT_FOUND`, falta publicar el menú de hoy (ver §1.3 y `docs/GUIA_DEPLOY.md` §5.4).

### 8.2 Backend local (opcional, sin credenciales)

```powershell
cd backend\app
.\gradlew.bat test --console=plain
```

Resultado esperado: **133 tests en 18 clases, 0 fallos** (H2 en memoria).

### 8.3 Sintaxis del front (opcional)

```powershell
node --check front/js/app.js
node --check front/js/api/client.js
node --check front/js/api/customerSession.js
node --check front/js/views/loginAdmin.js
```

- Contrato HTTP detallado contra Neon: `docs/GUIA_E2E_NEON.md`.
- Deploy y variables de producción: `docs/GUIA_DEPLOY.md`.

---

## 9. Anexo — pruebas locales con mock o backend local (solo desarrollo)

> Esta sección **no** sustituye las pruebas de aceptación del deploy. Sirve para depurar front/errores sin tocar la base demo compartida.

### 9.1 Mock local (`node tools/dev-server.mjs`)

```powershell
node tools/dev-server.mjs
```

Abre `http://localhost:5500`. El mock sirve `front/` y simula `/api/v1/*` en memoria (al reiniciarlo todo vuelve al estado inicial). Casos especiales de login:

| Caso | Correo | Contraseña | Resultado |
|---|---|---|---|
| Login admin correcto | `admin@caretto.com` | `Admin123!` | Entra al panel |
| Credenciales incorrectas | `admin@caretto.com` | otra | `401 INVALID_CREDENTIALS` |
| Rate limit | `admin@caretto.com` | `ratelimit` | `429 RATE_LIMITED` |
| Error de servidor | `admin@caretto.com` | `boom` | `500 INTERNAL_ERROR` |
| Rol no admin | `cliente@caretto.com` | `Admin123!` | El front rechaza la sesión |

OTP en mock: el código de 6 dígitos se imprime en la terminal (`[OTP mock] Código para tu@correo.com: 123456`); en el mock no aplica cooldown/TTL/intentos reales.

Variables útiles:

| Variable | Para qué sirve |
|---|---|
| `MOCK_DELAY_MS=1500` | Ver estados de carga (`Entrando.`, skeletons) |
| `MOCK_NO_MENU=1` | Simular `404 MENU_NOT_FOUND` (menú no publicado) |
| `MOCK_FAIL=500` | Todas las respuestas `/api/*` fallan con 500 |
| `MOCK_HEALTH_DELAY_MS=3000` | `/health` tarda 3 s (ver banner de cold start) |
| `MOCK_HEALTH_FAIL_TIMES=2` | Los 2 primeros `/health` devuelven 503 y luego despierta |
| `MOCK_HEALTH_FAIL_TIMES=11` | Agota los 11 intentos del front y muestra error + Reintentar |
| `PORT=5501` | Cambiar el puerto del dev-server (por defecto 5500) |

### 9.2 Backend local con proxy del dev-server

Con Spring Boot corriendo en `http://localhost:8080` (ver `docs/GUIA_CORRER_BACKEND.md`):

```powershell
$env:API_PROXY="http://localhost:8080"
node tools/dev-server.mjs
```

En dev el perfil por defecto es `dev`: `EMAIL_PROVIDER=mock` con `app.email.log-code=true`, así que el OTP se imprime en la consola de Spring como `[email mock] Codigo OTP para tu@correo.com: 123456`. Para volver al mock puro: `Remove-Item Env:API_PROXY` y reinicia `node tools/dev-server.mjs`.
