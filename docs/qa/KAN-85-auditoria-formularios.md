# Auditoría de Formularios, Labels y Mensajes de Error — Caretto (KAN-85)

## Alcance revisado
- `front/index.html` (vistas `#view-pedido` y `#view-login`)
- `front/js/views/loginAdmin.js` (lógica de envío, validación y errores de `#view-login`)

---

## Resumen por Campo / Control

| Vista / ID | Tipo de control | `<label>` vinculado | Ayuda o mensaje de error | Hallazgos y observaciones |
| :--- | :--- | :--- | :--- | :--- |
| `#view-pedido` · `pickupTime` | `<select>` | Sí (`<label for="pickupTime">`) | Sí (`#pickupHelp` y `.invalid-feedback`) | Falta atributo `required` en HTML y falta vínculo `aria-describedby` hacia ayuda/error. |
| `#view-pedido` · `orderName` | `<input type="text">` | Sí (`<label for="orderName">`) | Sí (`.invalid-feedback`) | Falta `required` y `aria-describedby`. No tiene texto de ayuda inicial. |
| `#view-pedido` · `orderEmail` | `<input type="email">` | Sí (`<label for="orderEmail">`) | Sí (`.invalid-feedback` y `.form-text`) | Falta `required` y `aria-describedby` enlazando ambos textos. |
| `#view-pedido` · `otpCode` | `<input type="text">` | Sí (`<label for="otpCode">`) | Sí (`.invalid-feedback` y `#otpStatus`) | Se muestra dentro de `#otpVerifyWrap` (oculto por defecto); revisar `aria-describedby` y `required` cuando aplique. |
| `#view-login` · `loginUser` | `<input type="text">` | Sí (`<label for="loginUser">`) | Parcial (`#loginError` general) | El texto introductorio pide *"correo y contraseña"*, pero la etiqueta dice *"Usuario"* y el input es `type="text"`. Falta `required` y `aria-describedby`. |
| `#view-login` · `loginPass` | `<input type="password">` | Sí (`<label for="loginPass">`) | Parcial (`#loginError` general) | Falta `required` y `aria-describedby` hacia `#loginError`. En `loginAdmin.js`, `.is-invalid` se activa al faltar valor pero no se limpia al teclear. |

---

## Puntos clave para mejorar en KAN-46
1. Agregar `required` en los campos obligatorios que correspondan y enlazar etiquetas de ayuda y error mediante `aria-describedby` (y `aria-invalid` cuando aplique).
2. Alinear el texto de `loginUser` (`type` y etiqueta) con lo que solicita el formulario (*correo* vs. *usuario*) y verificar que `#loginError` se muestre y limpie de forma consistente.
3. Revisar también los elementos generados dinámicamente en `front/js/` para `#view-pedido` y `#view-panel` si se detectan más controles en el código.