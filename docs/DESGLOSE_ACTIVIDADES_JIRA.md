# Caretto · Desglose de actividades por desarrolladora (Jira)

**Proyecto:** Caretto MVP demo  
**Periodo:** 4–10 dic 2026 (7 días)  
**Objetivo demo:** menú público + pedido normal pickup + panel admin (menú/horarios/pedidos)  
**Stack:** Front HTML/CSS/JS/Bootstrap · Back Java 21 + Spring Boot 3 + Gradle + Spring Security · BD PostgreSQL (Neon)

## 1. Equipo y capacidad

| Dev | Nombre | Disponibilidad | Rol principal | Enfoque |
|---|---|---:|---|---|
| Dev 1 | **Vanya** | 3–4 h/día | Backend / Seguridad | Auth, Security, pedidos, validaciones, tests backend |
| Dev 2 | **Zeth** | 3–4 h/día | Backend / Datos / Deploy | Neon/Flyway, modelo de datos, menú/franjas, deploy, soporte backend |
| Dev 3 | **Ale** | 1–2 h/día | QA / Front apoyo | Pruebas manuales, accesibilidad/mobile, copy/estados, tareas pequeñas |
| Dev 4 | **Lau** | **sin confirmar** (asignada a front) | Frontend | Integración UI/API, estados carga/error, responsive/mobile-first, UX |

**Capacidad estimada:** Vanya 24–28 h, Zeth 24–28 h, Ale 7–14 h, Lau TBD.  
**Regla Jira:** si una persona termina su tarea, mueve la siguiente de la **Bolsa de tareas** (`TODO`) a `In Progress` y comenta en la tarjeta.

## 2. Convenciones para Jira

### Estados sugeridos
- `To Do` → `In Progress` → `Blocked` → `In Review` (opcional) → `Done`

### Campos sugeridos
- **Assignee:** Vanya / Zeth / Ale / Lau
- **Priority:** P0 (demo), P1 (stretch), P2 (mejora)
- **Estimate:** horas
- **Labels:** `backend`, `frontend`, `auth`, `menu`, `orders`, `admin`, `deploy`, `tests`, `a11y`, `security`, `db`
- **Sprint:** Sprint 1 (4–10 dic)

### Definition of Done (todas las tarjetas)
- [ ] Código/subida en rama o commit.
- [ ] Funciona localmente (o en deploy si aplica).
- [ ] Tiene prueba (unit/integración) o verificación manual documentada.
- [ ] No rompe `/api/v1/health` ni el flujo principal.
- [ ] Si es UI: revisada en móvil y con labels/estados de error básicos.

## 3. Épicas (Jira Epics)

| Epic ID | Épica | Objetivo | Prioridad |
|---|---|---|---|
| E1 | Setup y arquitectura | Proyecto Spring Boot, Neon/Flyway, estructura y contrato API | P0 |
| E2 | Autenticación y seguridad | Login admin, OTP cliente, roles, validaciones | P0 |
| E3 | Menú y horarios | Menú público, publicación admin, franjas/bloqueos | P0 |
| E4 | Pedido normal pickup | Carrito/checkout, creación de pedido, total server-side | P0 |
| E5 | Panel admin | Gestión de pedidos/estado, menú y horarios | P0 |
| E6 | Front integración y UX | Conectar front con API, mobile-first, accesibilidad, cold start | P0 |
| E7 | Pruebas y calidad | JUnit/Mockito/MockMvc, integración, E2E manual | P0 |
| E8 | Deploy y cierre | Deploy free, env vars, README/demo | P0/P1 |

## 4. Desglose diario por persona

> Estimaciones: Vanya/Zeth 3–4 h por día; Ale 1–2 h por día; Lau TBD (asignar bloques de 1–2 h si confirma).

### Día 1 — Vie 4 dic (Setup + contrato)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D1-V1 | Story | Crear proyecto Spring Boot 3 (Java 21, Gradle), estructura de paquetes y configuración base | Vanya | 2.5 h | P0 | E1 | - | App arranca con `./gradlew bootRun` |
| D1-V2 | Task | Exponer `GET /api/v1/health` y manejo base de errores | Vanya | 1 h | P0 | E1 | D1-V1 | Health responde 200; errores con formato JSON |
| D1-Z1 | Story | Configurar PostgreSQL Neon + datasource + perfiles `dev/prod` | Zeth | 2 h | P0 | E1 | D1-V1 | App conecta a Neon en dev |
| D1-Z2 | Task | Configurar Flyway y migración inicial V1 (tablas base) | Zeth | 2 h | P0 | E1 | D1-Z1 | Migración corre en arranque/gradle |
| D1-A1 | Task | Crear checklist de accesibilidad/mobile y guion E2E manual base | Ale | 1 h | P0 | E7/E6 | - | Checklist en docs o comentario Jira |
| D1-A2 | Task | Revisar `front/` e identificar campos/formularios sin labels/errores | Ale | 1 h | P0 | E6 | - | Lista de ajustes UI priorizados |
| D1-L1 | Story | Definir contrato API mínimo (auth, menú, slots, orders, admin) | Lau | 2 h | P0 | E1 | - | Documento/lista de endpoints y JSON |
| D1-L2 | Task | Mapear integración front: qué pantallas llaman a qué endpoints | Lau | 1.5 h | P0 | E6 | D1-L1 | Mapa pantalla→endpoint listo |

**Bolsa Día 1 (si terminan):** README local, seed admin/productos, ajustar labels HTML en front, crear colección Postman básica.

### Día 2 — Sáb 5 dic (Auth + modelo)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D2-V1 | Story | Login admin email+password con BCrypt + Spring Security | Vanya | 2 h | P0 | E2 | D1-V1,D1-Z2 | Admin válido inicia sesión; inválido falla |
| D2-V2 | Task | Endpoints `GET /auth/me` y `POST /auth/logout`; proteger `/admin/**` | Vanya | 1.5 h | P0 | E2 | D2-V1 | No admin recibe 401/403 en rutas admin |
| D2-Z1 | Story | Migraciones/modelos: users, products, menu_days, daily_menu_items, pickup_slots, orders, order_items, auth_otp_codes | Zeth | 2.5 h | P0 | E1/E3/E4 | D1-Z2 | Tablas creadas en Neon |
| D2-Z2 | Task | Seed demo (admin, productos, menú publicado hoy, franjas) | Zeth | 1 h | P0 | E3 | D2-Z1 | Datos demo cargan sin error |
| D2-A1 | Task | Prueba manual login admin (casos ok/error) y reporte | Ale | 1 h | P0 | E7 | D2-V1 | Evidencia en Jira (pasó/falló) |
| D2-A2 | Task | Mejorar mensajes/labels de acceso admin en front | Ale | 1 h | P0 | E6 | D1-A2 | Inputs con label, error visible |
| D2-L1 | Story | Integrar login admin en front (`#login`) contra API | Lau | 2 h | P0 | E6 | D2-V1 | Panel abre solo con login válido |
| D2-L2 | Task | Manejar estados de carga/error/sesión expirada en login admin | Lau | 1 h | P0 | E6 | D2-L1 | UI muestra feedback claro |

**Bolsa Día 2:** tests MockMvc login admin, seed adicional, helper JS `apiClient`, formato de errores en front.

### Día 3 — Dom 6 dic (Menú y franjas)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D3-V1 | Story | Endpoints admin para editar/publicar menú del día | Vanya | 2 h | P0 | E3/E5 | D2-Z1 | Admin puede guardar/publicar menú |
| D3-V2 | Story | Endpoints admin para bloquear/ajustar franjas pickup | Vanya | 1.5 h | P0 | E3/E5 | D2-Z1 | Franja bloqueada queda no disponible |
| D3-Z1 | Story | Endpoint público `GET /menu/today` (solo publicado) | Zeth | 1.5 h | P0 | E3 | D2-Z2 | Home recibe menú publicado |
| D3-Z2 | Story | Endpoint público `GET /pickup-slots?date=` | Zeth | 1.5 h | P0 | E3 | D2-Z2 | Devuelve franjas disponibles/bloqueadas |
| D3-A1 | Task | Prueba manual: publicar menú y bloquear franja | Ale | 1 h | P0 | E7 | D3-V1,D3-V2 | Casos registrados en Jira |
| D3-A2 | Task | Revisión mobile de secciones menú/panel admin | Ale | 1 h | P0 | E6 | D3-L1 | Sin overflow grave en móvil |
| D3-L1 | Story | Conectar home pública a `menu/today` y slots | Lau | 2 h | P0 | E6 | D3-Z1,D3-Z2 | Home muestra datos reales/API |
| D3-L2 | Story | Conectar panel admin para editar/publicar menú y horarios | Lau | 2 h | P0 | E5/E6 | D3-V1,D3-V2 | Admin gestiona menú/franjas desde UI |

**Bolsa Día 3:** validación de fecha/horario negocio, estados vacíos, test authZ admin menú/slots.

### Día 4 — Lun 7 dic (Pedido + OTP cliente)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D4-V1 | Story | OTP cliente request/verify (hash, TTL, intentos, uso único) | Vanya | 2.5 h | P0 | E2 | D2-Z1 | Código válido crea sesión; inválido/expirado falla |
| D4-V2 | Task | `EmailService` híbrida (mock dev + interfaz real prod) | Vanya | 1 h | P0 | E2/E8 | D4-V1 | En dev se genera/envía por mock; prod configurable |
| D4-Z1 | Story | `POST /orders` transaccional: validar items/slot, calcular total server-side, guardar pedido | Zeth | 3 h | P0 | E4 | D3-Z1,D3-Z2 | Pedido se crea con total correcto en BD |
| D4-Z2 | Task | Reglas de validación pedido (qty, slot bloqueado, menú no publicado, pedido vacío) | Zeth | 1 h | P0 | E4/E2 | D4-Z1 | Errores 400/409/422 claros |
| D4-A1 | Task | E2E manual flujo pedido (ok + errores) | Ale | 1.5 h | P0 | E7 | D4-L2 | Guion ejecutado con resultados |
| D4-L1 | Story | Integrar flujo OTP cliente en checkout | Lau | 2 h | P0 | E6/E2 | D4-V1 | Cliente solicita/verifica código desde UI |
| D4-L2 | Story | Integrar creación de pedido y pantalla de confirmación | Lau | 2 h | P0 | E6/E4 | D4-Z1,D4-L1 | Pedido confirmado y visible en UI |

**Bolsa Día 4:** idempotencia básica, test total manipulado, test OTP intentos, mejorar mensajes de carrito vacío.

### Día 5 — Mar 8 dic (Panel pedidos + hardening)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D5-V1 | Story | Admin: listar pedidos y cambiar estado básico | Vanya | 2 h | P0 | E5 | D4-Z1 | Admin ve pedidos y cambia estado permitido |
| D5-V2 | Task | Hardening: validaciones, errores seguros, no exponer datos sensibles | Vanya | 1.5 h | P0 | E2 | D4-V1,D4-Z1 | Respuestas sin stacktrace/secretos |
| D5-Z1 | Story | Tests integración críticos (auth, total, authZ admin, validaciones) | Zeth | 3 h | P0 | E7 | D5-V1 | `./gradlew test` cubre flujos acordados |
| D5-A1 | Task | E2E manual completo (admin + cliente) y bug report | Ale | 1.5 h | P0 | E7 | D5-L1 | Bugs P0 registrados con pasos |
| D5-L1 | Story | Integrar panel de pedidos/estado en front admin | Lau | 2 h | P0 | E5/E6 | D5-V1 | Panel muestra y actualiza estados |
| D5-L2 | Task | Responsive/mobile del panel y checkout (tablas/cards) | Lau | 1.5 h | P0 | E6 | D5-L1 | Usable en móvil |

**Bolsa Día 5:** accesibilidad teclado/foco, loading states, refactor JS fetch, tests faltantes.

### Día 6 — Mié 9 dic (Deploy + estabilización)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D6-V1 | Task | Config producción: CORS/cookies/secretos/health para deploy | Vanya | 2 h | P0 | E8/E2 | D5-V2 | Config prod lista por env vars |
| D6-V2 | Task | Cerrar tests mínimos faltantes y corregir regresiones | Vanya | 1.5 h | P0 | E7 | D5-Z1 | Suite crítica en verde |
| D6-Z1 | Story | Deploy sencillo (Neon + API + front) en plataforma free | Zeth | 3 h | P0 | E8 | D6-V1 | URL funcional o deploy local+guía completa |
| D6-A1 | Task | Smoke test local/deploy + checklist accesibilidad final | Ale | 1.5 h | P0 | E7/E6 | D6-Z1,D6-L1 | Checklist completado |
| D6-L1 | Story | Mitigar cold start en front (ping health, “despertando servidor”, retry) | Lau | 2 h | P0 | E6/E8 | D1-V2 | Usuario ve estado de espera y retry |
| D6-L2 | Task | Pulido UX (errores, vacíos, confirmación, mobile) | Lau | 1.5 h | P0 | E6 | D5-L2 | Flujo demo sin bloqueos UI |

**Bolsa Día 6:** README deploy, captura de variables env, fix bugs P0, fallback email documentado.

### Día 7 — Jue 10 dic (Cierre/demo)

| ID | Tipo | Tarea | Owner | Est. | Pri | Epic | Dependencia | Criterio de aceptación |
|---|---|---|---|---:|---|---|---|---|
| D7-V1 | Task | Bugfix P0 backend y verificación seguridad básica | Vanya | 2 h | P0 | E2/E4/E5 | D6-A1 | Sin bugs críticos backend |
| D7-Z1 | Task | Verificar seed demo, env vars y estabilidad deploy/local | Zeth | 2 h | P0 | E8 | D6-Z1 | Demo reproducible |
| D7-A1 | Task | Guion E2E manual final + evidencia de pruebas | Ale | 1.5 h | P0 | E7 | D6-A1 | Documento/issue con pasos y resultado |
| D7-L1 | Task | Pulido visual final mobile y flujo demo | Lau | 1.5 h | P0 | E6 | D6-L2 | Demo fluida en móvil/desktop |
| D7-ALL | Task | Ensayo demo (15–20 min) y congelación | Vanya/Zeth/Ale/Lau | 1 h | P0 | E8 | todas P0 | Demo completa ejecutada |

**Bolsa Día 7 (solo si P0 cerrado):** historial cliente, duplicar menú de ayer, confirmación por email.

## 5. Bolsa de tareas (tomar si terminas antes)

### P0 — Prioridad para desbloquear/demo
| ID | Tarea | Owner sugerido | Est. | Labels |
|---|---|---|---:|---|
| B-P0-01 | Agregar tests de cálculo de total manipulado | Vanya/Zeth | 1 h | `tests,orders,security` |
| B-P0-02 | Agregar tests de authZ admin (`/admin/**`) | Vanya | 1 h | `tests,auth,security` |
| B-P0-03 | Agregar tests OTP expirado/intentos | Vanya/Zeth | 1 h | `tests,auth` |
| B-P0-04 | Agregar tests de validaciones (qty/slot vacío) | Zeth | 1 h | `tests,orders` |
| B-P0-05 | Mejorar mensajes de error accesibles en forms | Lau/Ale | 1 h | `frontend,a11y` |
| B-P0-06 | Añadir loading/empty states en home/checkout/panel | Lau | 1–2 h | `frontend` |
| B-P0-07 | Revisar navegación por teclado y foco visible | Ale/Lau | 1 h | `a11y,frontend` |
| B-P0-08 | README local (setup, env vars, seed, comandos) | Zeth/Ale | 1 h | `docs,deploy` |
| B-P0-09 | Guion E2E manual en `docs/` | Ale | 1 h | `tests,docs` |
| B-P0-10 | Verificar que no se loguean OTP/passwords/tokens | Vanya/Zeth | 0.5 h | `security` |

### P1 — Stretch (solo si P0 está estable)
| ID | Tarea | Owner sugerido | Est. | Labels |
|---|---|---|---:|---|
| B-P1-01 | Historial cliente (`/orders/mine`) | Zeth/Vanya | 2–3 h | `orders,frontend` |
| B-P1-02 | Duplicar menú de ayer | Zeth | 1–2 h | `menu,admin` |
| B-P1-03 | Cambio de estado avanzado/reglas completas | Vanya | 1–2 h | `orders,admin` |
| B-P1-04 | Deploy completo con mismo origen | Zeth/Lau | 2–3 h | `deploy` |
| B-P1-05 | Confirmación de pedido por email real | Vanya/Zeth | 1–2 h | `email` |

## 6. Dependencias críticas (para Jira)

- **D1-V1/D1-Z1** bloquea casi todo backend.
- **D2-V1** bloquea panel admin real.
- **D3-Z1/D3-Z2** bloquean integración pública de menú/slots.
- **D4-V1 + D4-Z1** bloquean checkout funcional.
- **D5-V1** bloquea gestión de pedidos en panel.
- **D6-V1** bloquea deploy.

## 7. Riesgos y mitigación

| Riesgo | Impacto | Mitigación | Owner |
|---|---|---|---|
| Dev 4 no confirma disponibilidad | Retraso en front | Lau tiene tareas front preasignadas; Vanya/Zeth/Ale pueden tomar bolsa | Todos |
| Capacidad baja (1–2 h Ale) | Menos margen | Tareas pequeñas y QA/accesibilidad; evitar bloquearla | Ale/PM |
| Cold start en deploy free | Demo lenta | Ping health + mensaje “despertando servidor” | Lau/Zeth |
| Email sandbox sin dominio | OTP no llega a cualquier correo | Opción híbrida; probar con correos verificados | Vanya |
| Tiempo insuficiente | No llega P0 | Aplicar recorte 4A-1 (deploy completo → historial → estado avanzado) | Todos |

## 8. Checklist de cierre para Jira

- [ ] P0 completo o recorte 4A-1 aplicado.
- [ ] Tests mínimos críticos en verde.
- [ ] Guion E2E manual ejecutado.
- [ ] Credenciales demo/admin listas.
- [ ] URL deploy o pasos locales documentados.
- [ ] Bugs críticos cerrados.
