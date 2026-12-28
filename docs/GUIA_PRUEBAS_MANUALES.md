# Guía de pruebas manuales — Caretto MVP

**Qué cubre:** menú público, pedido pickup con OTP, panel admin real, cold start (E6-05), formulario de cotización (Formspree), sesiones JWT y revisión rápida móvil/accesibilidad.

**Para quién:** cualquiera del equipo que valide la demo sin tocar código.

**Modos de prueba:**

| Modo | Cuándo usarlo | Comando base |
|---|---|---|
| **A. Mock** | Validar front + flujos completos sin backend ni credenciales | `node tools/dev-server.mjs` |
| **B. Backend local/Neon** | Validar Spring Boot + Flyway + JWT reales | `.\gradlew.bat bootRun` + proxy del mock |
| **C. E2E API contra Neon** | Validar contrato HTTP, SQL y errores uno por uno | Ver `docs/GUIA_E2E_NEON.md` |

> **Regla de oro:** ninguna credencial real (`DB_PASSWORD`, `JWT_SECRET`, `EMAIL_API_KEY`) se pega en el repo, en capturas ni en el chat del equipo.

---

## 1. Preparación

### 1.1 Requisitos

- Node.js 20+ (probado con v24).
- Navegador moderno (Chrome/Edge/Firefox). DevTools con `F12`.
- Solo modo B/C: Java 21 y acceso a Neon.

### 1.2 Modo A — Mock (rápido, recomendado para QA de front)

En la raíz del repo:

```powershell
node tools/dev-server.mjs
```

Abre **http://localhost:5500**. Ese servidor sirve `front/` y simula `/api/v1/*` en el mismo origen, con estado en memoria (al reiniciarlo todo vuelve al estado inicial: menú de hoy publicado, franjas de hoy y mañana, sin pedidos).

Credenciales y casos del mock:

| Caso | Correo | Contraseña | Resultado |
|---|---|---|---|
| Login admin correcto | `admin@caretto.com` | `Admin123!` | Entra al panel |
| Credenciales incorrectas | `admin@caretto.com` | otra | `401 INVALID_CREDENTIALS` |
| Rate limit | `admin@caretto.com` | `ratelimit` | `429 RATE_LIMITED` |
| Error de servidor | `admin@caretto.com` | `boom` | `500 INTERNAL_ERROR` |
| Rol no admin | `cliente@caretto.com` | `Admin123!` | El front rechaza la sesión |

**OTP de cliente en el mock:** escribe cualquier correo en `#pedido`, pulsa **Enviar código de verificación** y mira la terminal donde corre `dev-server.mjs`. Aparece:

```
[OTP mock] Código para tu@correo.com: 123456
```

El código dura 10 minutos y es de un solo uso (un código activo por correo).

### 1.3 Modo B — Backend real (local o Neon)

En una terminal, con las variables de entorno de tu sesión (ver `docs/GUIA_CORRER_BACKEND.md`):

```powershell
cd backend\app

$env:DB_URL="jdbc:postgresql://<host>.neon.tech:5432/neondb?sslmode=require"
$env:DB_USERNAME="neondb_owner"
$env:DB_PASSWORD="<password>"

.\gradlew.bat bootRun
```

> En dev el perfil por defecto es `dev`: `JWT_SECRET` tiene un valor de desarrollo y `EMAIL_PROVIDER=mock` con `app.email.log-code=true`, así que **el OTP se imprime en la consola de Spring** como `[email mock] Codigo OTP para tu@correo.com: 123456`. Si quieres correo real, configura `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY` y `EMAIL_FROM`.

Espera a ver `Tomcat started on port 8080`. En **otra** terminal, desde la raíz del repo:

```powershell
$env:API_PROXY="http://localhost:8080"
node tools/dev-server.mjs
```

Abre **http://localhost:5500**. El front es el mismo; el mock solo reenvía `/api/*` a Spring (así se evita CORS). En la consola del dev-server debe decir `Modo: proxy -> http://localhost:8080`.

Credenciales demo del seed `V4` en Neon: `admin@caretto.com / Admin123!`.

Para volver al mock puro: `Remove-Item Env:API_PROXY` y reinicia `node tools/dev-server.mjs`.

### 1.4 Estado limpio antes de empezar

Abre una ventana privada/incógnito o borra en DevTools → Application → Local/Session Storage:

```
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
- **No** hay estado de pedidos/menú/franjas en `localStorage`: todo viene de `/api/v1`.

### 1.5 Variables útiles del mock

| Variable | Para qué sirve |
|---|---|
| `MOCK_DELAY_MS=1500` | Ver estados de carga (`Entrando…`, skeletons) |
| `MOCK_NO_MENU=1` | Simular `404 MENU_NOT_FOUND` (menú no publicado) |
| `MOCK_FAIL=500` | Todas las respuestas `/api/*` fallan con 500 |
| `MOCK_HEALTH_DELAY_MS=3000` | `/health` tarda 3 s (ver banner de cold start) |
| `MOCK_HEALTH_FAIL_TIMES=2` | Los 2 primeros `/health` devuelven 503 y luego despierta |
| `MOCK_HEALTH_FAIL_TIMES=4` | Agota los 4 intentos del front y muestra error + Reintentar |
| `PORT=5501` | Cambiar el puerto del dev-server (por defecto 5500) |

Ejemplo en PowerShell:

```powershell
$env:MOCK_HEALTH_FAIL_TIMES="2"; node tools/dev-server.mjs
```

---

## 2. Pruebas de cold start (E6-05)

**Qué debe hacer el front:** al cargar, llama a `GET /api/v1/health`; si falla o tarda, muestra **"Despertando servidor, puede tardar unos segundos."** sin romper la pantalla; reintenta con backoff **2 s → 4 s → 8 s → 10 s → 15 s…** (11 intentos en total, timeout de 10 s; ~2 min); si se agotan, muestra error con botón **Reintentar**.

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **CS-01** | Arranque normal | `node tools/dev-server.mjs`; abrir `http://localhost:5500` | No aparece el banner; el menú y las franjas cargan directo | [ ] |
| **CS-02** | Cold start que despierta | `$env:MOCK_HEALTH_FAIL_TIMES="2"; node tools/dev-server.mjs`; abrir la app y recargar con caché desactivada | Aparece el banner amarillo “Despertando servidor, puede tardar unos segundos…” con botón **Reintentar ahora**; el menú **no** muestra error definitivo; a los ~6 s el banner desaparece y cargan los 4 productos | [ ] |
| **CS-03** | Health lento | `$env:MOCK_HEALTH_DELAY_MS="3000"; node tools/dev-server.mjs` | Tras ~1.2 s aparece el banner de espera; cuando responde `/health`, desaparece y carga el menú | [ ] |
| **CS-04** | Se agotan intentos + Reintentar | `$env:MOCK_HEALTH_FAIL_TIMES="11"; node tools/dev-server.mjs`; abrir la app y esperar ~2 min | El banner pasa a rojo: "No pudimos conectar con el servidor."; el botón cambia a **Reintentar**; el menú muestra error con su propio reintento | [ ] |
| **CS-05** | Recuperación manual | Continuando CS-04, pulsa **Reintentar** en el banner | El 12.º `/health` responde 200: banner desaparece y cargan menú/franjas sin recargar la página | [ ] |
| **CS-06** | Error permanente | `$env:MOCK_FAIL="500"; node tools/dev-server.mjs`; abrir la app y esperar ~2 min | Banner rojo y menú en error; al pulsar **Reintentar** sigue fallando (comportamiento esperado con `MOCK_FAIL`) | [ ] |
| **CS-07** | Reintentar durante la espera | Con `MOCK_HEALTH_FAIL_TIMES="2"` y el banner amarillo visible, pulsa **Reintentar ahora** | Se cancela la espera pendiente y se lanza un nuevo intento inmediato; no quedan dos ciclos duplicados | [ ] |
| **CS-08** | Backend real apagado | Modo B con `API_PROXY`, pero detén Spring y recarga la app | Banner de espera y luego error; al levantar Spring y pulsar **Reintentar**, la app se recupera | [ ] |

**Notas de inspección (DevTools → Network):**

- `GET /api/v1/health` **no** lleva cabecera `Authorization` (es público; no debe tocar sesiones).
- Secuencia esperada de tiempos: intento 1 → +2 s → intento 2 → +4 s → intento 3 → +8 s → intento 4 → +10 s → intento 5 → +15 s… (hasta 11 intentos, ~2 min).
- En consola puede haber errores de red esperados cuando `/health` devuelve 503; no debe haber `Uncaught`/errores de JS.

---

## 3. Pruebas de Formspree (cotización)

El formulario del pie **Cotizar pedido personalizado** está en `front/index.html` (`#formCotizacion`). Tiene un `action` de Formspree `https://formspree.io/f/TU_ID_AQUI`.

**Cómo configurarlo cuando tengas el ID real:**

1. Entra a Formspree y crea/abre el formulario; copia el ID de la URL `https://formspree.io/f/<ID>`.
2. En `front/index.html`, sustituye `TU_ID_AQUI` por ese ID en el `action` de `#formCotizacion`. No cambies los `name` de los campos (`nombre`, `correo`, `telefono`, `fecha_evento`, `detalles`).
3. Recarga con caché desactivada (`Ctrl + Shift + R`).

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **FM-01** | Placeholder sin ID | Sin editar `index.html`, abrir el modal del pie, llenar todos los campos y pulsar **Enviar solicitud** | Mensaje en rojo: “El formulario de cotización aún no está configurado. Escríbenos a contacto@caretto.com.”; **no** se hace ningún POST a `formspree.io` (verifícalo en Network); el botón vuelve a estar habilitado | [ ] |
| **FM-02** | Envío correcto (requiere ID real) | Con el ID real, llenar y enviar | El botón muestra `Enviando…`; aparece “¡Gracias! Recibimos tu solicitud y te contactamos pronto.” en verde; el formulario se limpia y el modal se cierra solo a los ~3 s | [ ] |
| **FM-03** | Validación HTML | Intentar enviar con campos obligatorios vacíos o correo inválido | El navegador detiene el envío y resalta el campo (no se manda red) | [ ] |
| **FM-04** | Fallo de red (requiere ID real) | Con el ID real, DevTools → Network → Offline, e intentar enviar | Mensaje en rojo: “No pudimos enviar tu solicitud. Escríbenos a contacto@caretto.com.”; el botón se rehabilita | [ ] |
| **FM-05** | Cierre manual | Durante el mensaje verde de FM-02, cerrar el modal con la X o Cancelar antes de 3 s | El temporizador se cancela y el modal no intenta cerrarse de nuevo | [ ] |

---

## 4. Flujo cliente (público + pedido pickup)

### 4.1 Menú y carrito

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **CL-01** | Home con datos reales | Abrir `http://localhost:5500/#inicio` | “Menú del día” muestra 4 productos reales de la API con nombre, descripción, precio en MXN (`$35.00 MXN`, etc.) y fecha de hoy en CDMX; enlace **Pedir** en los disponibles | [ ] |
| **CL-02** | Menú no publicado | `$env:MOCK_NO_MENU="1"` (o despublica el menú desde el panel) y recarga | Estado vacío: “Hoy no hay menú publicado. Vuelve pronto.” **no** un error rojo | [ ] |
| **CL-03** | Detalle de producto agotado | En el panel pon `stock_limit = 0` para un producto y guarda; ve a `#pedido` | La tarjeta muestra **Agotado** y no permite añadir; en el home aparece como no disponible | [ ] |
| **CL-04** | Carrito y stock | En `#pedido`, añade productos con `+`, quita con `−` o **Quitar** | Contadores, total y barra inferior se actualizan; no deja superar `stock_available`; al recargar la página el carrito persiste (`caretto.cart.v1`) | [ ] |
| **CL-05** | Franjas reales | Abre `#pedido` y despliega **Hora de recogida** | Lista las franjas de hoy que devuelve la API (seed: 12:00 y 14:00); las bloqueadas no aparecen; las llenas salen deshabilitadas con “sin cupo” | [ ] |
| **CL-06** | Validación de campos | Pulsa **Continuar →** con carrito vacío / sin hora / sin nombre / correo inválido | El botón está deshabilitado sin productos; al validar, los campos inválidos se marcan en rojo con `aria-invalid="true"`; al corregirlos se limpia solo | [ ] |

### 4.2 OTP obligatorio y creación del pedido

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **CL-07** | Aparece bloque OTP | Escribe un correo válido en **Correo electrónico** | Aparece el botón **Enviar código de verificación** (sin correo válido está oculto) | [ ] |
| **CL-08** | Pedido sin verificar | Llena hora/nombre/correo y pulsa **Continuar →** sin verificar OTP | No se crea pedido; mensaje “Verifica tu correo electrónico con el código antes de continuar.” y scroll al bloque OTP | [ ] |
| **CL-09** | Solicitar código | Pulsa **Enviar código de verificación** | Mensaje genérico “Si el correo está registrado, recibirás un código de verificación.”; aparece el campo de código; en la consola del servidor sale `[OTP mock] Código para …: NNNNNN` (mock) o `[email mock] Codigo OTP para …: NNNNNN` (backend dev) | [ ] |
| **CL-10** | Código incorrecto | Escribe `000000` y pulsa **Verificar** | Mensaje “El código no es correcto o expiró.”; el campo sigue disponible para reintentar | [ ] |
| **CL-11** | Código correcto | Escribe el código de la consola y pulsa **Verificar** | Estado “Correo verificado ✓”; desaparecen botón de envío y campo de código; el token de cliente queda en `caretto.customer.token` | [ ] |
| **CL-12** | Confirmar pedido | Con correo verificado y datos completos, pulsa **Continuar →** | Navega a `#confirmacion` con código UUID (`order_public_id`), resumen, hora y total en MXN; el carrito se vacía; el pedido aparece en el panel admin | [ ] |
| **CL-13** | Stock y cupo descontados | Tras CL-12, vuelve a `#inicio` / `#pedido` | El `stock_available` del producto bajó en la cantidad pedida y la franja muestra un cupo menos (`spots_left`) | [ ] |
| **CL-14** | Cambiar correo invalida OTP | Tras CL-11, cambia el correo por otro distinto | Se descarta el token de cliente; el bloque OTP vuelve a pedir verificación para el nuevo correo | [ ] |
| **CL-15** | Código usado / expirado | Reutiliza un código ya verificado (o espera >10 min) | `400 INVALID_OTP`; el front muestra “El código no es correcto o expiró.” | [ ] |
| **CL-16** | Cooldown / rate limit OTP (backend real) | En backend real, pide código dos veces seguidas (<60 s) o supera 5 solicitudes en 15 min | `429 RATE_LIMITED`; el front muestra “Demasiadas solicitudes. Espera un momento y vuelve a intentar.” | [ ] |
| **CL-17** | Demasiados intentos (backend real) | En backend real, falla el código 5 veces | El código queda invalidado (`INVALID_OTP`); hay que solicitar uno nuevo | [ ] |
| **CL-18** | Token de cliente expirado/inválido | En DevTools: `localStorage.setItem('caretto.customer.token','invalido')`; intenta confirmar un pedido | `401`: se limpia solo la sesión de cliente (`caretto.customer.*`), no la de admin; mensaje “Tu verificación expiró. Solicita un código y verifica tu correo de nuevo.” y el bloque OTP vuelve a mostrarse | [ ] |
| **CL-19** | Franja llena | Desde el panel pon capacidad `0` en una franja (o llena el cupo con pedidos); recarga `#pedido` | La franja aparece deshabilitada con “sin cupo”; si se fuerza el envío, el backend responde `409 SLOT_FULL` y el front muestra “Ese horario ya no tiene cupo disponible. Elige otro.” | [ ] |
| **CL-20** | Stock insuficiente | Deja stock 1 de un producto, añade 1 y antes de confirmar baja el stock a 0 desde el panel (u otro pedido); confirma | `409 INSUFFICIENT_STOCK`; mensaje “No queda suficiente stock de uno de tus productos. Reduce cantidades.” | [ ] |

> En el modo mock el OTP no aplica cooldown/intentos/TTL reales (es simplificado); esas reglas se validan en modo B/C contra Spring.

---

## 5. Panel admin

Ruta `#login` (enlace **Acceso tienda** en el pie) → `#panel`. Requiere JWT de rol `ADMIN`.

### 5.1 Acceso y sesión

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **AD-01** | Validación del formulario | Entrar a `#login` y enviar vacío o correo mal formado | Mensaje en rojo; campos inválidos marcados con `aria-invalid`; se limpia al escribir | [ ] |
| **AD-02** | Credenciales incorrectas | `admin@caretto.com` + contraseña errónea | Mensaje “Correo o contraseña incorrectos.” (401); no entra | [ ] |
| **AD-03** | Rate limit (mock o backend real) | Mock: contraseña `ratelimit`. Backend: 5 intentos fallidos seguidos con el mismo correo | `429`: “Demasiados intentos. Espera un minuto e inténtalo de nuevo.” | [ ] |
| **AD-04** | Rol no admin | Mock: `cliente@caretto.com / Admin123!` | Mensaje “Esta cuenta no tiene acceso al panel.”; no guarda sesión de admin | [ ] |
| **AD-05** | Error de servidor | Mock: `admin@caretto.com` + `boom` | Mensaje “El servidor falló. Inténtalo de nuevo en un momento.” (500) | [ ] |
| **AD-06** | Login correcto | `admin@caretto.com / Admin123!` | Botón `Entrando…`; entra a `#panel`; se guarda `token` y `caretto.auth.v1`; el panel carga pedidos, menú y franjas de hoy | [ ] |
| **AD-07** | Panel sin sesión | Cerrar sesión o borrar `token`/`caretto.auth.v1` y abrir `#panel` | Redirige a `#login`; no se muestran datos ni se puede operar | [ ] |
| **AD-08** | Sesión expirada | En `#panel`, en DevTools: `localStorage.setItem('token','invalido')`; cambia la fecha o intenta una acción | `401`: se limpia la sesión de admin, redirige a `#login` con “Tu sesión expiró. Inicia sesión de nuevo.” | [ ] |
| **AD-09** | Logout | Pulsa **Salir** | Llama a `POST /auth/logout` (si falla, igual limpia local), borra sesión y vuelve a `#login` | [ ] |

### 5.2 Pedidos del día

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **AD-10** | Listado y estadísticas | Con un pedido creado en §4, abre `#panel` con fecha de hoy | Aparece el pedido con `#` corto del UUID, correo, hora de recogida, hora de creación, total y estado **Pendiente**; las tarjetas Pedidos/Pendientes/Listos/Entregados cuadran | [ ] |
| **AD-11** | Flujo de estados completo | Cambia el pedido: Pendiente → En preparación → Listo → Pagado → Entregado | Cada cambio llama a `PATCH /admin/orders/{id}/status` y se refleja en la lista; en **Entregado** desaparece el selector y queda la etiqueta fija | [ ] |
| **AD-12** | Cancelar libera cupo | Crea un pedido en una franja; anota `spots_left`; en el panel elige **Cancelar pedido** y confirma | Pide confirmación; el pedido queda **Cancelado** (final, sin más cambios) y el cupo de la franja sube en 1 tanto en el panel como en `#pedido` | [ ] |
| **AD-13** | Filtro por fecha | Cambia la fecha en el calendario del panel a mañana | Recarga pedidos, menú y franjas de esa fecha; los pedidos de hoy ya no aparecen | [ ] |
| **AD-14** | Panel no usa localStorage para datos | Revisa DevTools → Application con el panel abierto | Solo hay claves de sesión (`token`, `caretto.*`); no hay pedidos/menú/franjas guardados en el navegador | [ ] |

### 5.3 Menú del día

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **AD-15** | Editar menú existente | En `#panel`, desmarca un producto, cambia `stock_limit` de otro, pon un `price_override` y guarda | `PUT /admin/menu/{hoy}` reemplaza el menú; en `#pedido`/`#inicio` se reflejan los cambios (producto fuera = agotado; precio nuevo visible) | [ ] |
| **AD-16** | Publicado / borrador | Apaga el interruptor **Publicado** y guarda; recarga `#inicio` | El home muestra “Hoy no hay menú publicado” (`404 MENU_NOT_FOUND`); vuelve a encenderlo y guardar → menú visible otra vez | [ ] |
| **AD-17** | Crear menú en fecha sin menú | Cambia la fecha a un día futuro sin menú | El panel indica “No existe menú para esta fecha…”, lista el catálogo conocido; selecciona productos y guarda → `PUT` crea el menú (`Borrador` por defecto o según el switch) | [ ] |
| **AD-18** | Validación de stock/precio | Intenta guardar con stock vacío, negativo o decimal, o precio `0`/negativo | No guarda; mensaje en rojo explicando el campo y foco en el input inválido | [ ] |
| **AD-19** | Lista vacía | Desmarca todos los productos y guarda (con el menú despublicado si quieres) | Es válido: `PUT` con `items: []`; el menú queda sin productos | [ ] |

### 5.4 Franjas de recogida

| ID | Escenario | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| **AD-20** | Cambiar capacidad | Edita la capacidad de una franja (ej. 10 → 3) y confirma | `PATCH /admin/pickup-slots/{id}`; la fila muestra `0 / 3`; en `#pedido` el `spots_left` baja a 3 | [ ] |
| **AD-21** | Capacidad menor a pedidos actuales | Con una franja que tiene 1 pedido, intenta bajar la capacidad a 0 | `400 CAPACITY_BELOW_CURRENT`: “La capacidad no puede ser menor que los pedidos actuales de la franja.”; se restaura el valor | [ ] |
| **AD-22** | Bloquear / desbloquear | Pulsa **Bloquear** en una franja y recarga `#pedido`; luego **Desbloquear** | Bloqueada: aparece el pill **Bloqueado** en el panel y la franja desaparece de `#pedido`; al desbloquear vuelve | [ ] |
| **AD-23** | Desbloquear todas | Bloquea 2 franjas y pulsa **Desbloquear todas** | Se envían los `PATCH` necesarios, el resumen queda “0 de N franjas bloqueadas” y el botón se deshabilita | [ ] |
| **AD-24** | Validación de capacidad | Escribe en capacidad `-1`, vacío o decimal | No envía; mensaje en rojo y restaura el valor anterior | [ ] |

---

## 6. Revisión rápida de accesibilidad y móvil

Probar en escritorio y en DevTools → modo dispositivo (`375x667` y `390x844`).

| ID | Qué revisar | Resultado esperado | Estado |
|---|---|---|---|
| **UX-01** | Sin scroll horizontal en `#inicio`, `#pedido`, `#login`, `#panel` | `document.documentElement.scrollWidth <= window.innerWidth` en móvil | [ ] |
| **UX-02** | Banner de cold start en móvil | El texto y el botón se acomodan en 1–2 líneas sin cortarse ni tapar el menú | [ ] |
| **UX-03** | Navegación por teclado | `Tab`/`Enter` recorren enlaces, carrito, OTP, login y panel con foco visible; el skip-link “Saltar al contenido” funciona | [ ] |
| **UX-04** | Labels y errores | Campos de `#pedido`, `#login` y modal de cotización tienen `<label>` asociado; errores visibles y anunciados (`role="alert"`/`aria-live`) | [ ] |
| **UX-05** | Botones táctiles y textos | Botones principales y controles de cantidad son tocables sin encimarse; textos legibles sin zoom | [ ] |
| **UX-06** | Movimiento reducido | Con `prefers-reduced-motion` activo, el banner no pulsa y las vistas no animan | [ ] |

---

## 7. Cómo reportar un bug

Incluye siempre:

1. Modo (A mock / B backend real / C Neon) y fecha/hora.
2. ID del caso (`CS-02`, `CL-12`, `AD-16`…).
3. Pasos exactos y resultado real vs. esperado.
4. Captura o texto de: consola del navegador, pestaña Network (status + `code` del JSON) y consola del servidor.
5. **Nunca** adjuntes tokens JWT completos, contraseñas, `DB_PASSWORD` ni `EMAIL_API_KEY`.

---

## 8. Pruebas automatizadas relacionadas

- Backend (H2 en memoria, sin credenciales):

```powershell
cd backend\app
.\gradlew.bat test --console=plain
```

Resultado esperado al cierre del Bloque 4: **133 tests en 18 clases, 0 fallos**.

- Sintaxis rápida del front y mock (opcional):

```powershell
node --check front/js/app.js
node --check front/js/api/client.js
node --check front/js/api/customerSession.js
node --check front/js/views/loginAdmin.js
node --check tools/dev-server.mjs
```

- Contrato HTTP detallado contra Neon: `docs/GUIA_E2E_NEON.md`.
- Deploy y variables de producción: `docs/GUIA_DEPLOY.md`.
