# Auditoría de Formularios, Labels y Mensajes de Error — Caretto (KAN-85)

> **Nota (22 dic 2026) — documento histórico.** Los flujos de este archivo se consolidaron y actualizaron en **`docs/GUIA_PRUEBAS_MANUALES.md`** (modos mock/backend, cold start, Formspree, cliente OTP, panel admin con JWT y móvil). Si hay diferencias, manda la guía nueva.

## Alcance revisado
- `front/index.html` (vistas `#view-pedido` y `#view-login`)
- `front/js/views/loginAdmin.js` (validación, envío y mensajes de error de `#view-login`)
- `front/js/app.js` (renderizado de `#view-pedido`, controles de cantidad, verificación OTP y validaciones en `checkout()`, `requestCode()` y `verifyCode()`)

---

## Resumen por Campo / Control

| Vista / ID | Tipo de control | `<label>` vinculado | Ayuda o mensaje de error | Hallazgos y observaciones |
| :--- | :--- | :--- | :--- | :--- |
| `#view-pedido` · `pickupTime` | `<select>` | Sí (`<label for="pickupTime">`) | Sí (`#pickupHelp` y `.invalid-feedback`) | Falta atributo `required` y `aria-describedby`. En `app.js`, se marca `.is-invalid` al fallar la validación pero no se limpia automáticamente al cambiar la selección ni se actualiza `aria-invalid`. |
| `#view-pedido` · `orderName` | `<input type="text">` | Sí (`<label for="orderName">`) | Sí (`.invalid-feedback`) | Falta `required` y `aria-describedby`. No tiene texto de ayuda inicial; en `app.js`, `.is-invalid` se agrega al enviar vacío pero no se limpia al escribir. |
| `#view-pedido` · `orderEmail` | `<input type="email">` | Sí (`<label for="orderEmail">`) | Sí (`.invalid-feedback` y `.form-text`) | Falta `required` y `aria-describedby` enlazando ayuda y error. En `app.js`, al editar el campo se resetea el bloque OTP, pero conviene limpiar `.is-invalid` y `aria-invalid` al corregir el correo. |
| `#view-pedido` · `otpCode` | `<input type="text">` | Sí (`<label for="otpCode">`) | Sí (`.invalid-feedback` y `#otpStatus`) | Se muestra dentro de `#otpVerifyWrap` (oculto por defecto). Falta `aria-describedby`; en `app.js` se añade `.is-invalid` si está vacío al verificar, pero no se limpia al volver a escribir. |
| `#view-login` · `loginUser` | `<input type="text">` | Sí (`<label for="loginUser">`) | Parcial (`#loginError` general) | El texto introductorio pide *"correo y contraseña"*, pero la etiqueta dice *"Usuario"* y el input es `type="text"`. Falta `required` y `aria-describedby`. |
| `#view-login` · `loginPass` | `<input type="password">` | Sí (`<label for="loginPass">`) | Parcial (`#loginError` general) | Falta `required` y `aria-describedby` hacia `#loginError`. En `loginAdmin.js`, `.is-invalid` se activa al faltar valor pero no se limpia al teclear ni se sincroniza `aria-invalid`. |

---

## Controles Dinámicos Revisados en `front/js/app.js`
- **Botones de cantidad (`+` / `−` / `Quitar`) y grupos (`role="group"`):** Cuentan con `aria-label` descriptivo en `productCard()` y `renderCart()`, y los productos sin stock o inactivos muestran `<span class="pill">` indicando su estado.
- **Estado de carga / error de catálogo y franjas:** `renderHomeMenu()` y `refreshPickupOptions()` muestran estados de carga, vacío o error con opción de reintentar, aunque en entornos sin backend activo se observan errores de red (`404`/`405`) en consola.

---

## Puntos clave para mejorar en KAN-46
1. Añadir `id` a los mensajes de ayuda y error (`.form-text` y `.invalid-feedback`) y enlazarlos mediante `aria-describedby` (junto con `aria-invalid` cuando corresponda).
2. Limpiar `.is-invalid` y actualizar `aria-invalid` en `front/js/views/loginAdmin.js` y `front/js/app.js` cuando el usuario modifique los campos con error.
3. Alinear la etiqueta/tipo de `loginUser` con lo que solicita la vista (*correo* vs. *usuario*) y revisar el uso de `required` según el comportamiento esperado de cada formulario.