# Caretto · Desglose por épicas (Jira)

**Proyecto:** Caretto MVP demo  
**Periodo:** Vie 4 dic – Jue 10 dic 2026  
**Equipo:** Vanya (Dev 1, Back/Seguridad, 3–4 h/día) · Zeth (Dev 2, Back/Datos/Deploy, 3–4 h/día) · Ale (Dev 3, QA/Front apoyo, 1–2 h/día) · Lau (Dev 4, Front, disponibilidad sin confirmar)

**Regla:** si alguien termina antes, toma la siguiente tarea P0 disponible en cualquier épica (primero desbloqueos, luego tests críticos, luego accesibilidad/mobile, luego deploy/docs).

---

## E1 · Setup y arquitectura
**Objetivo:** proyecto base listo para desarrollar y conectar front/back/BD.  
**Prioridad:** P0  
**Dueños principales:** Vanya, Zeth, Lau

| ID | Tipo | Tarea | Owner | Día | Est. | Pri | Dependencia | Criterio de aceptación |
|---|---|---|---|---|---:|---|---|---|
| E1-01 | Story | Crear proyecto Spring Boot 3 (Java 21, Gradle), paquetes y config base | Vanya | Día 1 (Vie 4) | 2.5 h | P0 | - | App arranca con `./gradlew bootRun` |
| E1-02 | Task | Exponer `GET /api/v1/health` y formato base de errores JSON | Vanya | Día 1 (Vie 4) | 1 h | P0 | E1-01 | Health responde 200; errores consistentes |
| E1-03 | Story | Configurar PostgreSQL Neon + datasource + perfiles `dev/prod` | Zeth | Día 1 (Vie 4) | 2 h | P0 | E1-01 | Conexión a Neon OK en dev |
| E1-04 | Task | Configurar Flyway y migración inicial V1 | Zeth | Día 1 (Vie 4) | 2 h | P0 | E1-03 | Migración ejecuta correctamente |
| E1-05 | Story | Definir contrato API mínimo (auth, menú, slots, orders, admin) | Lau | Día 1 (Vie 4) | 2 h | P0 | - | Endpoints/request/response definidos |
| E1-06 | Task | Mapear integración front por pantalla → endpoint | Lau | Día 1 (Vie 4) | 1.5 h | P0 | E1-05 | Mapa de integración listo |
| E1-07 | Story | Migraciones/modelos de dominio (users, products, menu, slots, orders, otp) | Zeth | Día 2 (Sáb 5) | 2.5 h | P0 | E1-04 | Tablas creadas en BD |
| E1-08 | Task | Seed demo (admin, productos, menú publicado, franjas) | Zeth | Día 2 (Sáb 5) | 1 h | P0 | E1-07 | Datos demo reproducibles |

**Resultado de épica:** backend corre, BD migrada con seed, contrato API claro.

---

## E2 · Autenticación y seguridad
**Objetivo:** acceso seguro para admin y cliente (OTP por email, sin password cliente).  
**Prioridad:** P0  
**Dueños principales:** Vanya, Lau

| ID | Tipo | Tarea | Owner | Día | Est. | Pri | Dependencia | Criterio de aceptación |
|---|---|---|---|---|---:|---|---|---|
| E2-01 | Story | Login admin email+password con BCrypt + Spring Security | Vanya | Día 2 (Sáb 5) | 2 h | P0 | E1-01,E1-07 | Login válido/ inválido funciona |
| E2-02 | Task | Endpoints `/auth/me` y `/auth/logout`; proteger `/api/v1/admin/**` | Vanya | Día 2 (Sáb 5) | 1.5 h | P0 | E2-01 | No admin recibe 401/403 |
| E2-03 | Story | OTP cliente request/verify (hash, TTL, intentos, un solo uso) | Vanya | Día 4 (Lun 7) | 2.5 h | P0 | E1-07 | Código válido autentica; inválido/expirado falla |
| E2-04 | Task | Implementar `EmailService` híbrida (mock dev / proveedor real prod) | Vanya | Día 4 (Lun 7) | 1 h | P0 | E2-03 | Dev usa mock; prod configurable por env vars |
| E2-05 | Task | Hardening: validaciones, errores seguros, no exponer secretos/OTP | Vanya | Día 5 (Mar 8) | 1.5 h | P0 | E2-03,E4-01 | Sin stacktraces ni datos sensibles en respuestas/logs |
| E2-06 | Task | Config producción de seguridad (CORS/cookies/secretos) | Vanya | Día 6 (Mié 9) | 2 h | P0 | E2-05 | Config segura por variables de entorno |
| E2-07 | Task | Verificación final de seguridad básica | Vanya | Día 7 (Jue 10) | 2 h | P0 | E2-06 | Checklist seguridad P0 OK |

**Resultado de épica:** admin protegido; cliente puede autenticarse por código; reglas mínimas de seguridad aplicadas.

---

## E3 · Menú y horarios (pickup)
**Objetivo:** publicar menú del día y gestionar franjas de recogida.  
**Prioridad:** P0  
**Dueños principales:** Zeth, Vanya, Lau

| ID | Tipo | Tarea | Owner | Día | Est. | Pri | Dependencia | Criterio de aceptación |
|---|---|---|---|---|---:|---|---|---|
| E3-01 | Story | Endpoint público `GET /api/v1/menu/today` | Zeth | Día 3 (Dom 6) | 1.5 h | P0 | E1-08 | Solo devuelve menú publicado |
| E3-02 | Story | Endpoint público `GET /api/v1/pickup-slots?date=` | Zeth | Día 3 (Dom 6) | 1.5 h | P0 | E1-08 | Devuelve franjas disponibles/bloqueadas |
| E3-03 | Story | Endpoints admin para editar/publicar menú del día | Vanya | Día 3 (Dom 6) | 2 h | P0 | E1-07,E2-02 | Admin publica menú correctamente |
| E3-04 | Story | Endpoints admin para bloquear/ajustar franjas | Vanya | Día 3 (Dom 6) | 1.5 h | P0 | E1-07,E2-02 | Franja bloqueada no se ofrece |
| E3-05 | Task | Validaciones de negocio (fecha/horario/cupo básico) | Zeth | Día 4 (Lun 7) | 1 h | P0 | E3-02,E4-01 | Datos inválidos se rechazan |
| E3-06 | Task | Prueba manual: publicar menú y bloquear franja | Ale | Día 3 (Dom 6) | 1 h | P0 | E3-03,E3-04 | Evidencia en Jira |

**Resultado de épica:** menú y horarios reales, administrables y visibles en front.

---

## E4 · Pedido normal (pickup)
**Objetivo:** crear pedidos normales con total calculado en servidor.  
**Prioridad:** P0  
**Dueños principales:** Zeth, Vanya, Lau

| ID | Tipo | Tarea | Owner | Día | Est. | Pri | Dependencia | Criterio de aceptación |
|---|---|---|---|---|---:|---|---|---|
| E4-01 | Story | `POST /api/v1/orders` transaccional (pickup) | Zeth | Día 4 (Lun 7) | 3 h | P0 | E3-01,E3-02,E2-03 | Pedido se crea en BD |
| E4-02 | Task | Calcular total server-side desde BD/menú (ignorar precios cliente) | Zeth | Día 4 (Lun 7) | 1 h | P0 | E4-01 | Total correcto aunque payload traiga precios falsos |
| E4-03 | Task | Validaciones de pedido (qty, items vacíos, slot bloqueado/no disponible) | Zeth | Día 4 (Lun 7) | 1 h | P0 | E4-01 | Errores 400/409/422 claros |
| E4-04 | Story | Integrar checkout front → OTP + crear pedido + confirmación | Lau | Día 4 (Lun 7) | 4 h | P0 | E2-03,E4-01 | Usuario completa pedido y ve confirmación |
| E4-05 | Task | E2E manual flujo pedido (happy path + errores) | Ale | Día 4 (Lun 7) | 1.5 h | P0 | E4-04 | Casos y resultados documentados |

**Resultado de épica:** flujo principal de compra pickup funcionando.

---

## E5 · Panel admin
**Objetivo:** permitir operación diaria del negocio desde panel.  
**Prioridad:** P0  
**Dueños principales:** Vanya, Lau, Ale

| ID | Tipo | Tarea | Owner | Día | Est. | Pri | Dependencia | Criterio de aceptación |
|---|---|---|---|---|---:|---|---|---|
| E5-01 | Story | Login admin en front conectado a API | Lau | Día 2 (Sáb 5) | 2 h | P0 | E2-01 | Acceso funcional al panel |
| E5-02 | Task | Estados de carga/error/sesión expirada en login | Lau | Día 2 (Sáb 5) | 1 h | P0 | E5-01 | Feedback visible |
| E5-03 | Story | Panel admin: editar/publicar menú y horarios | Lau | Día 3 (Dom 6) | 2 h | P0 | E3-03,E3-04 | Admin opera menú/franjas desde UI |
| E5-04 | Story | Admin API: listar pedidos y cambiar estado básico | Vanya | Día 5 (Mar 8) | 2 h | P0 | E4-01,E2-02 | Estados cambian con reglas mínimas |
| E5-05 | Story | Panel admin: vista de pedidos y cambio de estado | Lau | Día 5 (Mar 8) | 2 h | P0 | E5-04 | UI muestra pedidos y actualiza estado |
| E5-06 | Task | Responsive/mobile del panel y checkout | Lau | Día 5 (Mar 8) | 1.5 h | P0 | E5-05 | Usable en pantalla pequeña |
| E5-07 | Task | Prueba manual completa admin/cliente | Ale | Día 5 (Mar 8) | 1.5 h | P0 | E5-05 | Bugs P0 registrados |

**Resultado de épica:** admin puede operar menú, horarios y pedidos.

---

## E6 · Front integración y UX (mobile-first/accesibilidad)
**Objetivo:** conectar el wireframe existente a la API con buena experiencia móvil/accesible.  
**Prioridad:** P0  
**Dueños principales:** Lau, Ale

| ID | Tipo | Tarea | Owner | Día | Est. | Pri | Dependencia | Criterio de aceptación |
|---|---|---|---|---|---:|---|---|---|
| E6-01 | Task | Checklist accesibilidad/mobile y ajustes prioritarios en `front/` | Ale | Día 1 (Vie 4) | 2 h | P0 | - | Lista de fixes clara |
| E6-02 | Story | Conectar home pública a menú/slots reales | Lau | Día 3 (Dom 6) | 2 h | P0 | E3-01,E3-02 | Home consume API |
| E6-03 | Task | Mejorar labels/mensajes de error en formularios | Ale/Lau | Día 2–5 | 2 h | P0 | E6-01 | Formularios con label y error visible |
| E6-04 | Task | Estados de carga/vacío/error en vistas principales | Lau | Día 5–6 | 2 h | P0 | E6-02,E4-04 | UX clara ante espera/fallo |
| E6-05 | Story | Mitigar cold start (ping `/health`, mensaje “despertando servidor”, retry/backoff) | Lau | Día 6 (Mié 9) | 2 h | P0 | E1-02 | Usuario entiende espera y la app reintenta |
| E6-06 | Task | Pulido visual final mobile/desktop | Lau | Día 7 (Jue 10) | 1.5 h | P0 | E6-04 | Flujo demo usable en móvil |
| E6-07 | Task | Smoke test accesibilidad/mobile final | Ale | Día 6 (Mié 9) | 1.5 h | P0 | E6-06 | Checklist final completada |

**Resultado de épica:** demo usable en móvil, accesible en lo básico y conectada a backend.

---

## E7 · Pruebas y calidad
**Objetivo:** cobertura mínima robusta de flujos críticos.  
**Prioridad:** P0  
**Dueños principales:** Vanya, Zeth, Ale

| ID | Tipo | Tarea | Owner | Día | Est. | Pri | Dependencia | Criterio de aceptación |
|---|---|---|---|---|---:|---|---|---|
| E7-01 | Task | Tests auth admin (ok/fail) y authZ `/admin/**` | Vanya | Día 2–5 | 1.5 h | P0 | E2-02 | Casos pasan en `./gradlew test` |
| E7-02 | Task | Tests OTP (válido, expirado, intentos excedidos) | Vanya/Zeth | Día 4–5 | 1.5 h | P0 | E2-03 | Casos pasan |
| E7-03 | Task | Tests cálculo total server-side (payload manipulado) | Zeth | Día 4–5 | 1 h | P0 | E4-02 | Total no se altera por cliente |
| E7-04 | Task | Tests validaciones (qty, pedido vacío, slot inválido) | Zeth | Día 5 (Mar 8) | 1.5 h | P0 | E4-03 | Validaciones cubiertas |
| E7-05 | Task | Integración MockMvc/SpringBootTest para flujos críticos | Zeth | Día 5 (Mar 8) | 2 h | P0 | E7-01..04 | Suite crítica verde |
| E7-06 | Task | Guion E2E manual (admin + cliente + no autorizado + mobile) | Ale | Día 1/5/7 | 2 h | P0 | - | Guion reproducible |
| E7-07 | Task | Ejecución E2E manual y reporte de bugs | Ale | Día 5–6 | 2 h | P0 | E5-07 | Evidencia y bugs en Jira |
| E7-08 | Task | Cierre de regresiones P0 | Vanya/Zeth | Día 6–7 | 2 h | P0 | E7-07 | Bugs críticos cerrados |

**Resultado de épica:** tests mínimos verdes y demo validada manualmente.

---

## E8 · Deploy y cierre
**Objetivo:** demo desplegable (ideal) o local impecable con ruta de deploy.  
**Prioridad:** P0 (sencillo) / P1 (completo pulido)  
**Dueños principales:** Zeth, Vanya, Lau, Ale

| ID | Tipo | Tarea | Owner | Día | Est. | Pri | Dependencia | Criterio de aceptación |
|---|---|---|---|---|---:|---|---|---|
| E8-01 | Task | Definir plataforma free para API Java (0 MXN) | Zeth | Día 1–2 | 0.5 h | P0 | - | Plataforma elegida |
| E8-02 | Story | Deploy sencillo API + Neon + front (o front estático) | Zeth | Día 6 (Mié 9) | 3 h | P0 | E2-06,E1-02 | URL o entorno funcional |
| E8-03 | Task | Configurar env vars y verificación de salud | Zeth/Vanya | Día 6 (Mié 9) | 1 h | P0 | E8-02 | Health y login funcionan |
| E8-04 | Task | README local/deploy (pasos, env vars, seed, demo) | Zeth/Ale | Día 6–7 | 1 h | P0 | E8-02 | Tercero puede ejecutar/demo |
| E8-05 | Task | Ensayo final de demo y congelación | Todos | Día 7 (Jue 10) | 1 h | P0 | E7-08 | Demo completa en 10–15 min |
| E8-06 | Story | Deploy completo pulido (mismo origen, UX cold start) | Zeth/Lau | Bolsa/P1 | 2–3 h | P1 | E8-02 | Flujo público estable |

**Resultado de épica:** demo presentable, reproducible y con deploy sencillo (o plan de deploy listo).

---

## Bolsa de tareas por si terminan antes (todas las épicas)

| ID | Épica | Tarea | Owner sugerido | Est. | Pri |
|---|---|---|---|---:|---|
| BX-01 | E7 | Test total manipulado | Vanya/Zeth | 1 h | P0 |
| BX-02 | E7 | Test authZ admin | Vanya | 1 h | P0 |
| BX-03 | E7 | Test OTP expirado/intentos | Vanya/Zeth | 1 h | P0 |
| BX-04 | E6 | Loading/empty/error states | Lau | 1–2 h | P0 |
| BX-05 | E6 | Revisión teclado/foco/labels | Ale/Lau | 1 h | P0 |
| BX-06 | E8 | README y pasos de demo | Zeth/Ale | 1 h | P0 |
| BX-07 | E5 | Historial cliente | Vanya/Zeth/Lau | 2–3 h | P1 |
| BX-08 | E3 | Duplicar menú de ayer | Zeth | 1–2 h | P1 |
| BX-09 | E5 | Reglas avanzadas de estado | Vanya | 1–2 h | P1 |

## Orden de recorte (4A-1)
1. Deploy completo pulido (mantener local impecable + deploy sencillo/guía).
2. Historial cliente.
3. Cambio de estado avanzado (mantener básico).

**No recortar:** seguridad/authZ, validaciones, total server-side, tests críticos mínimos.