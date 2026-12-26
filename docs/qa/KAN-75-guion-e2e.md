# Guion E2E Manual — Caretto (KAN-75)

> **Nota (22 dic 2026) — documento histórico/desactualizado.** No refleja el estado actual (OTP obligatorio, JWT de cliente en `POST /orders`, login admin real con JWT, panel contra `/admin/**`, cold start E6-05, V1–V7). La fuente vigente es **`docs/GUIA_PRUEBAS_MANUALES.md`** (UI) y **`docs/GUIA_E2E_NEON.md`** (API contra Neon).

## Precondiciones
- Abrir `front/index.html` (en navegador o con Live Server) y/o tener backend/datos cargados.
- Si se prueba el front sin backend activo, pueden aparecer errores `404`/`405` en consola al consultar la API; el flujo local y las validaciones de formulario deben seguir respondiendo sin romperse.
- Para reiniciar pruebas limpias: borrar claves `caretto.*` de `localStorage` o usar ventana privada/incógnito.
- Probar tanto en escritorio como en vista móvil (DevTools `Ctrl + Shift + M`, ej. `375x667` y `390x844`).

---

## 1. Rol Cliente (`#inicio`, `#pedido`, `#personalizado`, `#confirmacion`)
| ID | Escenario | Pasos | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **CLI-01** | Navegación y menú del día | 1. Entrar a `#inicio`.<br>2. Usar enlaces a Menú, Temporada, Nosotros y Pedir. | Se desplaza o navega sin errores y muestra productos fijos/del día/temporada. | [x] |
| **CLI-02** | Pedido normal, carrito y validación | 1. Ir a `#pedido`.<br>2. Agregar productos al carrito, modificar cantidades o quitar uno.<br>3. Probar continuar con campos vacíos/inválidos, corregir y elegir hora de recogida (12:00–20:00) y correo válido (con flujo OTP si aplica). | El carrito actualiza cantidades y total, persiste en `localStorage` (`caretto.*`), muestra/limpia estados inválidos (`aria-invalid` / `.is-invalid`) y respeta horarios/franjas. | [x] |
| **CLI-03** | Pedido personalizado | 1. Ir a `#personalizado`.<br>2. Avanzar por el asistente de 4 pasos eligiendo tipo de producto, detalles y fecha. | Valida el mínimo de 8 días de anticipación y permite llegar a la confirmación. | [ ] |
| **CLI-04** | Confirmación de pedido | 1. Completar un pedido o solicitud y llegar a `#confirmacion`. | Muestra resumen del pedido/solicitud y el mensaje de siguiente paso. | [ ] |

---

## 2. Rol Administrador / Responsable (`#login`, `#panel`)
| ID | Escenario | Pasos | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **ADM-01** | Login, validaciones y acceso a `#panel` | 1. Ir a `#login` (vía enlace *Acceso tienda* en el pie o ruta).<br>2. Probar envío vacío o con correo inválido y luego iniciar sesión con cuenta `ADMIN` válida. | Muestra alerta y marca campos inválidos (`aria-invalid="true"`) al fallar, limpia errores al escribir y permite entrar a `#panel`. | [ ] |
| **ADM-02** | Gestión de pedidos y estados | 1. En `#panel`, revisar pedidos del día agrupados por hora.<br>2. Cambiar el estado de un pedido. | El cambio de estado se guarda y se refleja en el panel. | [ ] |
| **ADM-03** | Menú y franjas en tienda | 1. Activar/desactivar o marcar producto agotado y bloquear/desbloquear franja/hora en `#panel`.<br>2. Volver a la vista de tienda (`#inicio` / `#pedido`). | Los cambios se reflejan en la tienda (productos agotados y horas/franjas bloqueadas). | [ ] |

---

## 3. Usuario No Autorizado / Sin sesión
| ID | Escenario | Pasos | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **UNAUTH-01** | Acceso directo a `#panel` sin pasar por `#login` | 1. Limpiar sesión / `localStorage` (`caretto.*`).<br>2. Navegar directamente a `#panel`. | No expone el panel sin autorización; redirige a `#login` o bloquea el acceso. | [ ] |
| **UNAUTH-02** | Rol sin permisos o sesión expirada | 1. Intentar acceder con un usuario que no tenga rol `ADMIN` o simular sesión expirada (`caretto:session-expired`). | Bloquea el acceso o limpia la sesión y muestra aviso claro en `#login`. | [ ] |
| **UNAUTH-03** | Envío de formulario incompleto o sin datos | 1. Intentar continuar en `#pedido` o iniciar sesión en `#login` con datos vacíos/inválidos. | Muestra aviso claro, marca el campo correspondiente y no registra un pedido inválido ni inicia sesión. | [ ] |

---

## 4. Verificación Mobile (Responsive)
| ID | Escenario | Pasos | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **MOB-01** | Navbar y menú colapsable | 1. Abrir en `375x667` y `390x844`.<br>2. Pulsar el botón hamburguesa (`#mainNav`) y enlaces. | El menú abre y cierra bien; no hay desbordamiento horizontal. | [ ] |
| **MOB-02** | Flujo de pedido, errores y asistente en móvil | 1. Recorrer `#inicio`, `#pedido`, `#personalizado` y `#panel` en móvil, disparando validaciones de formulario. | Textos legibles, mensajes de error/ayuda visibles sin cortarse, botones tocables y sin elementos encimados. | [ ] |