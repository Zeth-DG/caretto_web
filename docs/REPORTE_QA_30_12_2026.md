# Reporte general de auditoría manual QA — Caretto MVP

- **Fecha de cierre:** 30 de diciembre de 2026
- **Rama:** `moscas`
- **Entorno:** Cloudflare Pages (`caretto-web.pages.dev`) + Render (Neon DB)
- **Cuenta de prueba admin:** `admin@caretto.com`
- **Estado final del entorno:** Restaurado y limpio (sin bloqueos activos en DevTools, carrito en `0`, precios/cantidades restaurados y menú del `30/12/2026` verificado en `PUBLICADO`).

## 1. Resumen ejecutivo

Durante las jornadas de ayer y hoy se completó la auditoría manual del MVP de **Caretto** en la rama `moscas`, cubriendo arranque en frío, seguridad del panel administrativo, sincronización del menú del día, reglas del carrito, validaciones de formulario, navegación por anclas, accesibilidad por teclado, expiración de sesión por inactividad y diseño responsivo.

Los flujos centrales de lectura, edición y persistencia funcionan de forma consistente. Los únicos bloqueos reales provienen de integraciones externas no habilitadas o de pruebas restringidas a entorno local (`Resend`/OTP, `Formspree` y casos locales `AD-04`/`AD-05`).

## 2. Actividades y pruebas validadas

- **Smoke test y cold start (`§8.1`, `CS-02`, `CS-04`, `CS-05`):** Se verificó `GET /api/v1/health` en `200`, conservación de ruta al recargar y comportamiento del banner de reintento ante arranque en frío.
- **Seguridad y sesión admin (`AD-02`, `AD-03`, `AD-06`, `AD-09`, `AD-13` + inactividad):** Se confirmaron respuestas `401`, límite de tasa `429`, login/logout, filtro por fecha y rechazo de mutaciones tras ~20 min de inactividad en `#panel` (con salida a `#login` al refrescar con `F5`).
- **Publicación y sincronización (`CL-02`, `AD-15`, `AD-16`–`AD-24` aplicable):** Se validó el ciclo `PUBLICADO` → `BORRADOR` (estado vacío sin error rojo en `#inicio`) → `PUBLICADO`, edición/restauración de precios del día y ajuste de stock con reflejo inmediato en `#inicio` y `#pedido`.
- **Carrito y validaciones (`CL-03`–`CL-05`, `CL-07`, `CL-12`, `CL-13`, `CL-19`, `CL-20`):** Se comprobó alta en `1` unidad con `+ Añadir`, tope de `20` unidades por producto (`80 ART.` = `$3,860.00 MXN` en prueba de tope), eliminación con `-` en `1` y con `Quitar`, persistencia tras `F5` y navegación, y bloqueos por horario, nombre o correo inválido.
- **Navegación, responsivo y teclado (`UX-01`, `UX-05`, `desk`/`tab` y teclado):** Se verificaron anclas del header (`TEMPORADA`, `MENÚ`, `NOSOTROS` en `#inicio`; `PEDIR` y `Carrito` en `#pedido`), adaptación en escritorio/tableta/móvil y respuesta correcta de `Tab`, `Enter`, flechas y barra espaciadora.

## 3. Hallazgos registrados

| ID / Área | Severidad | Descripción | Impacto en cierre |
| :--- | :--- | :--- | :--- |
| Teclado (`Esc`) | Media (UX/A11y) | `Tab`, `Enter`, flechas y espacio responden bien, pero `Esc` no cierra modales ni reacciona en escritorio/tableta. | No bloqueante para MVP; registrar en guía. |
| Sesión admin inactiva | Media (UX/Seg.) | Tras ~20 min sin actividad en `#panel`, la UI no cierra sesión ni avisa, aunque el backend rechaza cambios y `F5` expulsa a `#login`. | No bloqueante; documentar como mejora. |
| Consistencia `AGOTADO` | Baja/Media (UX) | Al desmarcar *Nido de manzana con queso* y guardar, desaparece del menú en `#panel` tras `F5`, pero sigue visible como `AGOTADO` en `#pedido`, `#menu` y `#temporada`. | No bloqueante; alinear criterio con el equipo. |
| OTP / envío de correo | Alta (Externo) | Al solicitar código de verificación se muestra *"El servidor falló. Inténtalo de nuevo en un momento."* y no llega correo. | Mantiene `CL-09`–`CL-18` bloqueados. |

## 4. Estatus consolidado para `docs/GUIA_PRUEBAS_MANUALES.md`

- `[x]` **Validado:** Smoke test, `CS-02`/`CS-04`/`CS-05`, `FM-01`/`FM-03`, `CL-02`–`CL-05`/`CL-07`/`CL-12`/`CL-13`/`CL-19`/`CL-20`, `AD-02`/`AD-03`/`AD-06`/`AD-09`/`AD-13`/`AD-15` (con notas de hallazgo en teclado, sesión inactiva y `AGOTADO`).
- `BLOQUEADO`: `CL-09`–`CL-18` (OTP/Resend) y `FM-02`, `FM-04`, `FM-05` (Formspree placeholder).
- `N/A deploy`: `AD-04`, `AD-05` (pruebas restringidas a entorno local).
- `PENDIENTE`: Únicamente cualquier `CS-*`, `AD-*` o `UX-*` sin evidencia explícita en la sesión.

## 5. Limpieza y commit final

1. Se retiraron manualmente los productos de prueba del carrito y se restauraron precios y cantidades.
2. Se confirmó el menú del `30/12/2026` en `PUBLICADO` y el cierre de bloqueos en DevTools.

