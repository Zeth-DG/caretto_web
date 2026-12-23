# Guion E2E Manual — Flujo de Pedido: Happy Path y Errores (KAN-62)

> **Nota (22 dic 2026) — documento histórico.** Los flujos de este archivo se consolidaron y actualizaron en **`docs/GUIA_PRUEBAS_MANUALES.md`** (modos mock/backend, cold start, Formspree, cliente OTP, panel admin con JWT y móvil). Si hay diferencias, manda la guía nueva.

## Precondiciones
- Aplicación abierta en navegador (`front/index.html` o servidor local) y datos/estado inicial limpio (`localStorage` `caretto.*` limpio o ventana privada).
- DevTools abierto (`F12`) para revisar consola y almacenamiento si hace falta.

---

## 1. Happy Path (Camino Feliz)
| ID | Escenario | Pasos | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **HP-01** | Pedido normal con recogida en tienda | 1. Ir a `#pedido`.<br>2. Seleccionar productos fijos o del día y agregarlos al carrito.<br>3. Elegir modalidad de recogida dentro del horario (12:00–19:30).<br>4. Confirmar/avanzar al resumen. | El carrito suma bien cantidades y total, persiste en `localStorage` (`caretto.*`) y lleva a `#confirmacion` con el resumen. | [ ] |
| **HP-02** | Pedido normal con envío en franja permitida | 1. Ir a `#pedido` con productos en el carrito.<br>2. Elegir envío y seleccionar una franja habilitada (14:00–16:00 o 18:00–20:00).<br>3. Enviar/confirmar pedido. | Acepta la franja válida, registra el pedido y muestra la confirmación con siguiente paso. | [ ] |
| **HP-03** | Pedido personalizado válido (≥ 8 días) | 1. Ir a `#personalizado`.<br>2. Completar los 4 pasos (tipo de producto, detalles dinámicos y fecha con al menos 8 días de anticipación).<br>3. Confirmar solicitud. | Permite avanzar por los 4 pasos sin bloqueos y muestra el resumen en `#confirmacion`. | [ ] |

---

## 2. Casos de Error y Validaciones
| ID | Escenario | Pasos | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **ERR-01** | Carrito vacío al intentar pedir | 1. Ir a `#pedido` sin productos agregados (o vaciando el carrito).<br>2. Intentar continuar o confirmar pedido. | Impide completar el pedido y muestra mensaje/aviso claro al usuario. | [ ] |
| **ERR-02** | Cantidad inválida o cero en carrito | 1. Agregar un producto al carrito.<br>2. Intentar bajar cantidad por debajo de 1 o ingresar valor inválido/negativo. | Elimina el producto si llega a 0 o bloquea/corrige el valor sin romper el total (`NaN`). | [ ] |
| **ERR-03** | Horario o franja no disponible / bloqueada | 1. Seleccionar un horario fuera de rango o una franja marcada como bloqueada desde `#panel`.<br>2. Intentar confirmar el pedido. | Rechaza o impide seleccionar la franja bloqueada y avisa claramente. | [ ] |
| **ERR-04** | Pedido personalizado con menos de 8 días | 1. Ir a `#personalizado`.<br>2. Elegir una fecha de entrega/recogida menor a 8 días desde hoy o dejar un paso/detalle obligatorio vacío. | Muestra validación indicando el mínimo de 8 días o campos faltantes y no avanza como válido. | [ ] |
| **ERR-05** | Recarga de página durante el flujo | 1. Agregar productos al carrito o avanzar en un formulario.<br>2. Recargar la página (`F5`) o cambiar de ruta y regresar a `#pedido`. | Conserva la persistencia esperada (`caretto.*`) o muestra un estado coherente sin errores en consola. | [ ] |


