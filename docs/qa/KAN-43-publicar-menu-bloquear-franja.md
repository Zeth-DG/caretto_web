# Prueba Manual — Publicar Menú y Bloquear Franja (KAN-43)

> **Nota (22 dic 2026) — documento histórico.** Los flujos de este archivo se consolidaron y actualizaron en **`docs/GUIA_PRUEBAS_MANUALES.md`** (modos mock/backend, cold start, Formspree, cliente OTP, panel admin con JWT y móvil). Si hay diferencias, manda la guía nueva.

## Precondiciones
- Abrir `front/index.html` (o servidor local) con estado limpio (`localStorage` `caretto.*` limpio o ventana privada) y backend activo para persistir cambios de menú y franjas en API.
- Nota: Si se prueba sin backend levantado, las peticiones a menú y franjas devolverán `404`/`405` en consola y la vista mostrará el estado de carga/error correspondiente.
- Iniciar sesión como responsable/admin en `#login` (enlace *Acceso tienda*) y entrar a `#panel`.

---

## 1. Publicar / Activar y Agotar Productos del Menú
| ID | Caso de prueba | Pasos | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **MENU-01** | Activar / publicar producto en el menú | 1. En `#panel`, ubicar la sección de productos/menú del día.<br>2. Activar o publicar un producto que estaba inactivo/oculto.<br>3. Navegar a `#inicio` y `#pedido`. | El producto aparece disponible en la tienda y se puede agregar al carrito. | [ ] |
| **MENU-02** | Marcar producto como agotado / desactivar | 1. En `#panel`, desactivar o marcar como agotado un producto del menú.<br>2. Volver a `#inicio` y `#pedido`. | El producto se muestra como agotado o no permite agregarse al carrito en la tienda. | [ ] |
| **MENU-03** | Persistencia tras recargar | 1. Recargar la página (`F5`) después de modificar disponibilidad en `#panel`. | Los cambios de publicación/agotado se mantienen tras recargar. | [x] |

---

## 2. Bloquear y Desbloquear Franjas Horarias
| ID | Caso de prueba | Pasos | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **FRANJA-01** | Bloquear una franja de recogida | 1. En `#panel`, localizar el control de franjas horarias.<br>2. Bloquear una franja específica de recogida (dentro del horario `12:00–20:00`).<br>3. Ir a `#pedido` como cliente. | La franja bloqueada aparece deshabilitada/no seleccionable y el cliente no puede confirmar pedido en ese horario. | [x] |
| **FRANJA-02** | Desbloquear una franja previamente bloqueada | 1. Volver a `#panel` y desbloquear la franja.<br>2. Regresar a `#pedido`. | La franja vuelve a estar habilitada y permite completar un pedido normalmente. | [x] |
| **FRANJA-03** | Bloquo de todas las franjas disponibles | 1. Bloquear todas las franjas del día en `#panel`.<br>2. Intentar realizar un pedido en `#pedido`. | La tienda informa que no hay horarios disponibles (`Horarios no disponibles`) y evita registrar pedidos sin franja válida. | [x] |