# Checklist — Accesibilidad, Mobile y Ajustes Prioritarios en `front/` (KAN-44)

> **Nota (22 dic 2026) — documento histórico.** Los flujos de este archivo se consolidaron y actualizaron en **`docs/GUIA_PRUEBAS_MANUALES.md`** (modos mock/backend, cold start, Formspree, cliente OTP, panel admin con JWT y móvil; revisión rápida en §6). Si hay diferencias, manda la guía nueva.

## Precondiciones
- Abrir `front/index.html` (en navegador o con servidor local) con estado limpio (`localStorage` `caretto.*` limpio o ventana privada).
- Probar en escritorio y en vista móvil con DevTools (`Ctrl + Shift + M`, ej. `375x667` y `390x844`).
- Tener en cuenta que, si se prueba sin backend activo, pueden aparecer respuestas `404`/`405` en consola al consultar la API sin romper las validaciones locales ni la navegación.

---

## 1. Accesibilidad en Formularios y Controles
| ID | Elemento / Comportamiento | Qué verificar | Estado |
| :--- | :--- | :--- | :--- |
| **ACC-01** | Etiquetas (`<label>`) y estructura | Cada campo visible en `#pedido` y `#login` tiene etiqueta asociada y clara para lectores y usuarios. | [x] |
| **ACC-02** | Mensajes de ayuda y error (`aria-describedby`) | Los mensajes de ayuda o error de cada campo están vinculados mediante `aria-describedby` y son legibles. | [x] |
| **ACC-03** | Estado inválido dinámico (`aria-invalid` y `.is-invalid`) | Al enviar datos vacíos o inválidos (`#pickupTime`, `#orderName`, `#orderEmail`, `#otpCode` en `#pedido`; correo/contraseña en `#login`), se activa `.is-invalid` y `aria-invalid="true"`. | [x] |
| **ACC-04** | Limpieza automática al corregir | Al escribir o cambiar un valor en los campos editados, se quita `.is-invalid` y `aria-invalid` regresa a `"false"` sin obligar a recargar. | [x] |
| **ACC-05** | Navegación por teclado y foco | Se puede recorrer enlaces, campos, botones y el menú colapsable con `Tab` / `Enter` manteniendo foco visible. | [ ] |

---

## 2. Comportamiento Responsive en Mobile (`375x667` / `390x844`)
| ID | Vista / Componente | Qué verificar | Estado |
| :--- | :--- | :--- | :--- |
| **MOB-01** | Encabezado y menú (`#mainNav`) | No hay desbordamiento horizontal (`scrollWidth` igual al ancho de pantalla) y el menú se abre/cierra bien. | [x] |
| **MOB-02** | Vista de pedido (`#pedido`) | Carrito, selector de hora, nombre, correo, botón de código/continuar y barra inferior se ven legibles y tocables sin encimarse. | [x] |
| **MOB-03** | Vista de login (`#login`) y panel (`#panel`) | Campos, alertas de error y botones se adaptan al ancho móvil sin cortes ni textos apretados. | [x] |
| **MOB-04** | Asistente personalizado (`#personalizado`) | Los pasos y campos del formulario avanzado se mantienen usables en pantallas pequeñas. | [x] |

---

## 3. Ajustes Prioritarios Detectados en `front/`
| ID | Prioridad | Hallazgo / Ajuste | Estado |
| :--- | :--- | :--- | :--- |
| **AJ-01** | Alta | Sincronizar `aria-invalid` y `.is-invalid` con limpieza reactiva (`input` / `change`) en `#pedido` y `#login` (`KAN-46`). | [x] |
| **AJ-02** | Media | Verificar que los mensajes de error o ausencia de horarios (`Horarios no disponibles`) no rompan la disposición en móvil. | [ ] |
| **AJ-03** | Baja | Revisar detalles visuales o de espaciado pendientes en vistas secundarias antes del cierre de QA. | [ ] |