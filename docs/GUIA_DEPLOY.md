# Guía de deploy — Caretto (Cloudflare Pages + Render + Neon + Flyway)

**Objetivo:** dejar la demo reproducible en un entorno gratuito (0 MXN) con:

- **Frontend** (HTML + CSS + JS + Bootstrap) → **Cloudflare Pages** (estático en CDN global).
- **Backend** (Java 21 + Spring Boot) → **Render Free Web Service** (Docker, 512 MB RAM, 750 h/mes).
- **Base de datos** → **Neon** (PostgreSQL gestionado, esquema separado del cómputo).
- **Migraciones** → **Flyway** (versiona y aplica el esquema al arrancar Spring Boot).

> **Estado (28 dic 2026):** backend en Render + base de datos en Neon ya desplegados y verificados (`/api/v1/health` → `200 {"status":"ok"}`). Esta guía incluye el paso a paso, los errores reales encontrados durante el deploy y cómo publicar el menú del día. El frontend en Cloudflare Pages y el ID real de Formspree se configuran en §6 y §6.3.

---

## 1. Stack y arquitectura

| Capa | Plataforma | Rol | Plan gratuito / notas |
|---|---|---|---|
| **Frontend** | Cloudflare Pages | Sirve `front/` (HTML, CSS, JS, Bootstrap, fuentes, imágenes) desde su CDN global y expone `/api/*` mediante una Pages Function. El navegador hace `fetch` HTTPS a `/api/v1/...` en el mismo origen (con aviso de arranque si el backend está dormido). | Sin límite de ancho de banda para archivos estáticos; HTTPS automático; 500 builds/mes; las Pages Functions consumen la cuota de Workers (100 000 solicitudes/día en Free), suficiente para la demo. |
| **Backend** | Render (Free Web Service) | Ejecuta la API Spring Boot desde `backend/app/Dockerfile`. | 512 MB de RAM, 750 horas/mes por workspace; se suspende tras **15 min de inactividad** y tarda **~1 minuto** en despertar (cold start). HTTPS incluido en `*.onrender.com`. |
| **Base de datos** | Neon (PostgreSQL) | Aloja el esquema y los datos; cómputo y almacenamiento separados (evita bases gratuitas que caducan). | Endpoint **pooled** para la app y **directo** para migraciones; el cómputo puede auto-suspenderse por inactividad. |
| **Migraciones** | Flyway | Versiona el esquema (SQL) y aplica automáticamente las migraciones pendientes al arrancar Spring Boot. | `V1`–`V7` en `backend/app/src/main/resources/db/migration`; `ddl-auto: validate`; `flyway.clean-disabled=true`. |

### 1.1 Diagrama

```text
Navegador (HTTPS)
   │  fetch /api/v1/...  (mismo origen, sin CORS)
   ▼
Cloudflare Pages  ──── estáticos: front/ (HTML/CSS/JS/Bootstrap) en CDN global
   │
   └─ Pages Function: functions/api/[[path]].js  (HTTPS)
            │
            ▼
      Render Web Service (Docker · Spring Boot · 512 MB)
            │  JDBC pooled (DB_URL)
            ▼
      Neon PostgreSQL  ◄── Flyway al arrancar (FLYWAY_URL directo, V1–V7)
```

### 1.2 Decisiones clave

- El front siempre llama a `/api/v1/...` (ruta relativa en `front/js/api/client.js`). La Pages Function `functions/api/[[path]].js` reenvía `/api/*` a Render por HTTPS y devuelve la respuesta tal cual; el navegador ve **un solo origen HTTPS** (`<proyecto>.pages.dev`) y **no hace falta configurar CORS en Spring**.
- **`_redirects` de Cloudflare Pages no sirve para esto:** Cloudflare Pages solo permite proxy/rewrites a URLs relativas del propio sitio, **no a dominios externos** (ver documentación de Cloudflare Pages → Redirects → Proxying). Por eso se usa una Pages Function.
- El backend no sirve el front: se despliega aparte como contenedor Docker.
- No hay cookies: el JWT viaja en `Authorization: Bearer`; el logout local limpia el token.
- El front usa rutas por hash (`#inicio`, `#pedido`, `#panel`…), así que no necesita fallback SPA en Pages.

---

## 2. Cold start (Render dormido + aviso en el front)

Render Free **suspende** el Web Service tras **15 minutos sin tráfico** y tarda **alrededor de un minuto** en volver a arrancar (además del posible despertar del cómputo de Neon y de que Flyway verifique el esquema).

Lo que hace el front al cargar (`front/js/app.js`, E6-05):

1. Llama a `GET /api/v1/health` (público, sin token) antes de pedir menú, franjas o panel.
2. Mientras espera o si falla, muestra el banner amarillo **“Despertando servidor, puede tardar unos segundos…”** con botón **Reintentar ahora**; no pinta errores definitivos de menú/franjas.
3. Reintenta con backoff creciente **2 s → 4 s → 8 s → 10 s → 15 s…** (11 intentos en total, timeout de 10 s por intento; espera automática de ~2 min en total).
4. Si se agotan (~2 min), muestra banner rojo **"No pudimos conectar con el servidor."** con botón **Reintentar** y estados de error con reintento en menú/franjas/panel.
5. Cuando `/health` responde `200 {"status":"ok"}`, oculta el banner y carga menú, franjas y (si aplica) el panel.

**Qué esperar con Render:** el despertar real ronda ~1 minuto (a veces 60–90 s si además despierta Neon). Con la ventana automática de ~2 min el front debe recuperarse solo cuando Render termina de arrancar, sin pulsar **Reintentar** ni hacer `curl` previo. Si aun así pasados ~2 min sigue en rojo, pulsa **Reintentar** (o revisa DevTools → Network: un `500 API_ORIGIN_MISSING` o `502 SERVICE_UNAVAILABLE` persistente indica problema de configuración/proxy, no solo cold start).


---

## 3. Base de datos en Neon

1. Entra a Neon y crea un proyecto (o usa uno existente) para la demo. Neon separa almacenamiento y cómputo, y permite crear **branches** (útil para dev/demo).
2. En **Connection Details** copia los dos endpoints:

   | Uso | Variable | Host |
   |---|---|---|
   | Runtime de Spring (Hikari) | `DB_URL` | **Pooled**: contiene `-pooler` en el host |
   | Migraciones Flyway | `FLYWAY_URL` | **Directo**: sin `-pooler` |

3. Convierte las cadenas a formato JDBC (la app usa el driver de PostgreSQL). Neon muestra una URI tipo:

   ```text
   postgresql://neondb_owner:<password>@<host>.neon.tech/<db>?sslmode=require
   ```

   Para Spring/Flyway:

   - Cambia el prefijo a **`jdbc:postgresql://`**.
   - **Quita** `usuario:contraseña@` de la URL: van aparte en `DB_USERNAME` y `DB_PASSWORD`.
   - Usa el host **pooled** (`-pooler`) para `DB_URL` y el **directo** (sin `-pooler`) para `FLYWAY_URL`.
   - Conserva `:5432`, el nombre de la base y `?sslmode=require`.

   ```text
   DB_URL=jdbc:postgresql://<host-pooler>.neon.tech:5432/<db>?sslmode=require
   FLYWAY_URL=jdbc:postgresql://<host-directo>.neon.tech:5432/<db>?sslmode=require
   ```

   > La URL debe empezar con `jdbc:postgresql://` y terminar exactamente con `?sslmode=require` (sin `sslmode=` vacío, sin comillas y sin espacios al final). Si copias la URI de Neon sin convertirla, Flyway falla con `'url' must start with "jdbc"`; si queda un `sslmode=` vacío, el driver falla con `Invalid sslmode value:`.

4. Usuario y contraseña son los del rol de Neon (normalmente `neondb_owner` y su password). **No** subas estos datos al repo.
5. **No** crees tablas ni inserts a mano: al arrancar la API por primera vez, Flyway aplica `V1`–`V7` (esquema + seed `V4` con `admin@caretto.com / Admin123!`, 4 productos, menú publicado para la fecha en que se ejecutó la migración en `America/Mexico_City` y franjas 12:00/14:00 de ese día y el siguiente). `V4` **no** se re-ejecuta ni publica menú automáticamente cada día; para publicar el menú de hoy en la demo usa §5.4.
6. Notas de Neon:
   - El cómputo puede auto-suspenderse por inactividad; la primera consulta tras el reposo tarda unos segundos. El pool de Hikari en prod ya está ajustado (`maximum-pool-size: 10`, `minimum-idle: 2`).
   - Flyway debe usar el endpoint **directo**: a través del pooler (PgBouncer) puede fallar/competir por locks en migraciones.

---

## 4. Migraciones con Flyway

Flyway ya está configurado en `backend/app/src/main/resources/application-prod.yml`:

- `spring.flyway.enabled: true`
- `spring.flyway.locations: classpath:db/migration` → `backend/app/src/main/resources/db/migration/` (`V1`–`V7`)
- `spring.flyway.url: ${FLYWAY_URL}` (endpoint directo), usuario/contraseña `FLYWAY_USER`/`FLYWAY_PASSWORD` o, si no se definen, `DB_USERNAME`/`DB_PASSWORD`
- `spring.jpa.hibernate.ddl-auto: validate` (Hibernate solo valida; el esquema lo manda Flyway)
- `clean-disabled: true`

Al arrancar Spring Boot (en Render o local), Flyway compara `flyway_schema_history` en Neon con los archivos de `db/migration` y aplica solo lo pendiente. En logs verás:

```text
Flyway Community Edition ... by Redgate
Successfully applied 7 migrations ...   (en una base nueva)
# o
Schema "public" is up to date. No migration necessary.   (base ya migrada)
```

Reglas:

- **No edites** migraciones ya aplicadas (`V1`–`V7`): rompe el checksum de Flyway.
- Todo cambio nuevo de esquema va en una migración nueva: `V8__descripcion.sql`, `V9__...`.
- **No** uses `flyway clean` ni borres tablas en un branch compartido.
- Verificar en Neon SQL Editor:

  ```sql
  SELECT installed_rank, version, description, success
  FROM flyway_schema_history
  ORDER BY installed_rank;
  ```

  Deben aparecer `V1`…`V7` con `success = true`.
- Si prefieres probar la migración antes del deploy, corre la app localmente contra el endpoint directo de Neon (ver `docs/GUIA_CORRER_BACKEND.md`).

---

## 5. Desplegar el backend en Render (Free Web Service)

### 5.1 Crear el servicio

1. En Render: **New → Web Service** y conecta el repositorio `Zeth-DG/caretto_web` (GitHub).
2. Configura:
   - **Branch:** `moscas` (o la rama que se decida para la demo).
   - **Root Directory:** `backend/app`.
   - **Runtime:** **Docker** (Render detecta `backend/app/Dockerfile`; Dockerfile path `./Dockerfile`, contexto `.`).
   - **Instance Type:** **Free** (512 MB RAM, 750 h/mes por workspace; se suspende tras 15 min de inactividad y despierta en ~1 min).
   - **Health Check Path:** `/api/v1/health`.
3. Agrega las variables de entorno de §5.2.
4. **Create Web Service** y espera el build (la primera vez compila Gradle dentro de Docker; puede tardar varios minutos). Cuando termine, los logs deben mostrar `Tomcat started on port <PORT>` y `Started AppApplication`.

### 5.2 Variables de entorno (API en Render)

`SPRING_PROFILES_ACTIVE=prod` ya viene en la imagen Docker; no hace falta definirla. `PORT` lo inyecta Render automáticamente y `application-prod.yml` lo lee con `server.port: ${PORT:8080}`.

| Variable | Obligatoria | Notas |
|---|---|---|
| `PORT` | No (Render la inyecta) | La app escucha en el puerto que Render indique; fallback `8080` en local |
| `DB_URL` | Sí | Endpoint **pooled** de Neon: `jdbc:postgresql://<host-pooler>.neon.tech:5432/<db>?sslmode=require` |
| `DB_USERNAME` | Sí | Usuario de Neon (ej. `neondb_owner`) |
| `DB_PASSWORD` | Sí | Password de Neon |
| `FLYWAY_URL` | Sí | Endpoint **directo** de Neon (sin `-pooler`) para que Flyway aplique `V1`–`V7` |
| `FLYWAY_USER` / `FLYWAY_PASSWORD` | No | Si se omiten, usa `DB_USERNAME` / `DB_PASSWORD` |
| `JWT_SECRET` | Sí | Secreto HS256 de **32+ caracteres**; si falta o es corto la app no arranca. Genera uno único y guárdalo solo en Render |
| `JWT_TTL_MINUTES` | No | Vigencia del JWT en minutos; por defecto `480` (8 h) |
| `EMAIL_PROVIDER` | No | Por defecto `resend` en prod; `mock` solo para demo sin correo (en prod no imprime el OTP en logs) |
| `EMAIL_API_KEY` | Sí con Resend | API key de Resend |
| `EMAIL_FROM` | Sí con Resend | Remitente verificado en Resend |
| `EMAIL_LOG_CODE` | No | No aplica en prod (`app.email.log-code: false`) |
| `JAVA_TOOL_OPTIONS` | Recomendada | `-XX:MaxRAMPercentage=75.0` para que la JVM aproveche los 512 MB del plan Free sin excederlos |

> **Revisa el formato de `DB_URL` y `FLYWAY_URL` antes de desplegar:** ambas deben ser URLs JDBC (`jdbc:postgresql://...`) y terminar en `?sslmode=require`. No pegues la URI `postgresql://...` de Neon ni dejes `sslmode=` vacío.
>
> ```text
> DB_URL=jdbc:postgresql://<host-pooler>.neon.tech:5432/<db>?sslmode=require
> FLYWAY_URL=jdbc:postgresql://<host-directo>.neon.tech:5432/<db>?sslmode=require
> ```
>
> Estos dos errores reales de deploy se corrigen solo en las variables de entorno de Render: `'url' must start with "jdbc"` (falta el prefijo `jdbc:`) e `Invalid sslmode value:` (`sslmode=` vacío o mal formado). Ver §8.

### 5.3 Verificar la API

```powershell
curl.exe -s -i https://caretto-atelier.onrender.com/api/v1/health
curl.exe -s -i https://caretto-atelier.onrender.com/api/v1/menu/today
```

- `health` → `200` con `{"status":"ok"}`.
- `menu/today` → `200` con `menu_day_id`, `date` y `items` (4 productos del seed).
- Si responde `404` con `MENU_NOT_FOUND` (“No hay menú publicado para hoy.”), no es un error de deploy: falta publicar el menú de hoy. Ver §5.4.
- Si el servicio estaba dormido, la primera llamada puede tardar ~1 minuto o devolver 502/503 mientras despierta; repite el `curl` unos segundos después.

### 5.4 Publicar el menú de hoy (si `/menu/today` da 404)

El seed `V4` publica el menú y las franjas solo para la fecha en que se aplicó la migración (calculada en `America/Mexico_City`) y las franjas del día siguiente. **No se re-ejecuta ni publica automáticamente cada día.** Si `V4` ya estaba aplicada de otro día (o el menú se despublicó), `GET /api/v1/menu/today` responde correctamente:

```json
{"timestamp":"...","status":404,"error":"Not Found","code":"MENU_NOT_FOUND","message":"No hay menú publicado para hoy.","path":"/api/v1/menu/today"}
```

Para publicar el menú de hoy:

**Opción A — Panel admin:** abre `#panel`, inicia sesión con `admin@caretto.com / Admin123!`, ve a **Menú**, elige la fecha de hoy (CDMX), selecciona los 4 productos, activa **Publicado** y guarda (`PUT /api/v1/admin/menu/{fecha}`). Si el día no tenía menú, el panel muestra el catálogo conocido y lo crea.

**Opción B — API con PowerShell** (asume que los `product_id` del seed son `1`–`4`; si no, revisa `SELECT id, name FROM products ORDER BY id;` en Neon y ajústalos). Cambia `$api` si tu URL de Render es distinta:

```powershell
$api = 'https://caretto-atelier.onrender.com/api/v1'
$hoy = [DateTime]::UtcNow.AddHours(-6).ToString('yyyy-MM-dd')

$login = Invoke-RestMethod -Method Post -Uri "$api/auth/admin/login" `
  -ContentType 'application/json' `
  -Body (@{ email = 'admin@caretto.com'; password = 'Admin123!' } | ConvertTo-Json)

$menuBody = @{
  is_published = $true
  items = @(
    @{ product_id = 1; stock_limit = 20; price_override = $null },
    @{ product_id = 2; stock_limit = 20; price_override = $null },
    @{ product_id = 3; stock_limit = 20; price_override = $null },
    @{ product_id = 4; stock_limit = 20; price_override = $null }
  )
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Method Put -Uri "$api/admin/menu/$hoy" `
  -Headers @{ Authorization = "Bearer $($login.token)" } `
  -ContentType 'application/json' `
  -Body $menuBody | ConvertTo-Json -Depth 5

curl.exe -s -i "$api/menu/today"
```

Debe responder `200` con `menu_day_id`, `date` y los 4 productos en `items`.

> **Franjas de recolección:** el seed `V4` solo crea las franjas de la fecha en que se aplicó la migración y del día siguiente. Si `GET /api/v1/pickup-slots?date=<hoy>` sale vacío, crea/ajusta las franjas de hoy desde el panel admin (Franjas) o la API admin correspondiente. No edites `V4` para “actualizar” la fecha: romperías el checksum de Flyway.

### 5.5 Probar la imagen localmente (opcional)

Requisitos: Docker Desktop.

```powershell
docker build -t caretto-api backend/app
docker run --rm -p 8080:8080 `
  -e DB_URL="jdbc:postgresql://<host-pooler>.neon.tech:5432/<db>?sslmode=require" `
  -e DB_USERNAME="neondb_owner" `
  -e DB_PASSWORD="<password>" `
  -e FLYWAY_URL="jdbc:postgresql://<host-directo>.neon.tech:5432/<db>?sslmode=require" `
  -e JWT_SECRET="<secreto-de-32-o-mas-caracteres>" `
  -e EMAIL_PROVIDER="mock" `
  caretto-api
```

Verifica `curl.exe -s -i http://localhost:8080/api/v1/health` → `200 {"status":"ok"}`.

También puedes probar el JAR sin Docker:

```powershell
cd backend\app
.\gradlew.bat bootJar
# define las variables de entorno de §5.2 y luego:
java -jar build\libs\app-0.0.1-SNAPSHOT.jar
```

---

## 6. Desplegar el frontend en Cloudflare Pages

El front es estático (`front/`) y no necesita build. La comunicación con Render va por la Pages Function `functions/api/[[path]].js` que ya está en el repo.

### 6.1 Crear el proyecto

1. En el dashboard de Cloudflare: **Workers & Pages → Create application** → baja al enlace **Looking to deploy Pages? Get started** (o abre directo `https://dash.cloudflare.com/?to=/:account/workers-and-pages/create/pages`) → **Import an existing Git repository → Get started**. No uses el flujo “From Git repository” de la pantalla de Workers: crea un Worker con assets estáticos que no acepta variables ni ejecuta `functions/`.
2. Selecciona el repositorio `Zeth-DG/caretto_web` y la rama (`moscas` o la de demo).

> **Importante — debe ser un proyecto Pages, no un Worker:** si en su lugar creas un **Worker** (aunque sea “static assets”/solo assets), el dashboard muestra el error `Variables cannot be added to a Worker that only has static assets.` y no despliega `functions/api/[[path]].js`. En ese caso borra ese Worker y crea un proyecto **Pages** conectado a Git. Un Worker con assets requiere un script propio (p. ej. `wrangler`) y no es la configuración de esta guía.
3. Configura el build:
   - **Framework preset:** `None`
   - **Build command:** vacío (no hay build)
   - **Build output directory:** `front`
   - **Root directory:** déjalo vacío / raíz del repo (así Cloudflare detecta la carpeta `functions/` de la raíz). No pongas `front` como root: entonces tendrías que mover la Function dentro de `front/functions/`.
4. **Environment variables** (aplícalas a **Production** y **Preview**):
   - `API_ORIGIN` = `https://<tu-api>.onrender.com` (la URL HTTPS de tu Web Service de Render, sin `/` final).
5. **Save and Deploy**. Espera a que termine y abre la URL `<proyecto>.pages.dev` (HTTPS automático).

### 6.2 Cómo funciona el proxy `/api/*`

El archivo `functions/api/[[path]].js`:

- Intercepta cualquier petición a `/api/...` (incluidas `/api/v1/...`).
- Reenvía método, headers (incluido `Authorization`), body y query string a `${API_ORIGIN}${ruta}` por HTTPS.
- Devuelve el status, `content-type` y body de Render, con `Cache-Control: no-store`.
- Si falta `API_ORIGIN`, responde `500` JSON `API_ORIGIN_MISSING`.
- Si Render no se puede contactar, responde `502` JSON `SERVICE_UNAVAILABLE`; el front lo trata como fallo de health y activa el aviso de arranque/reintentos.

Ventajas:

- El front **no cambia** (`API_URL = '/api/v1'` sigue siendo relativa).
- El navegador ve un solo origen HTTPS (`<proyecto>.pages.dev`) → **sin CORS**.
- Funciona para `GET`, `POST`, `PATCH`, `PUT`, etc. (el panel admin y el checkout pasan por ahí).

> **Alternativa no recomendada:** llamar directo desde el navegador a `https://<tu-api>.onrender.com/api/v1` haría falta cambiar `API_URL` en `front/js/api/client.js` para aceptar una URL base configurable y añadir CORS en Spring Boot (`SecurityConfig`); hoy el MVP no lo tiene. Usa la Pages Function.
>
> **Ojo con `_redirects`:** no intentes `_redirects` con `https://<tu-api>.onrender.com/... 200`; Cloudflare Pages solo permite proxy a URLs relativas del mismo sitio y esas reglas no funcionan con dominios externos.

### 6.3 Formspree y caché

- **Formspree:** edita `front/index.html` y sustituye `TU_ID_AQUI` (en `<form id="formCotizacion" action="https://formspree.io/f/TU_ID_AQUI">`) por el ID real del formulario. Mientras siga `TU_ID_AQUI`, el modal de cotización muestra un aviso en rojo y no envía (comportamiento intencional). Vuelve a desplegar (push a la rama) tras cambiarlo.
- El front usa rutas por hash, así que no hace falta regla de fallback SPA en Pages.
- Si tras un deploy ves JS/CSS viejos, recarga con `Ctrl + Shift + R` o invalida caché del navegador; Cloudflare CDN sirve la versión nueva al completarse el deploy.

### 6.4 Verificar el front desplegado

```powershell
curl.exe -s -i https://caretto-web.pages.dev
curl.exe -s -i https://caretto-web.pages.dev/api/v1/health
curl.exe -s https://caretto-web.pages.dev/api/v1/menu/today
```

Esperado:

- `/` → `200` con el HTML de Caretto.
- `/api/v1/health` → `200 {"status":"ok"}` (puede tardar ~1 min si Render está dormido; si se agota, repite).
- `/api/v1/menu/today` → `200` con los 4 productos del seed.

En el navegador (DevTools → Network): las peticiones salen a `https://<proyecto>.pages.dev/api/v1/...` (mismo origen, sin errores de CORS) y las respuestas llegan desde Render vía la Function.

---

## 7. Checklist de deploy

- [ ✓ ] Proyecto/branch de Neon listo; `DB_URL` (pooled) y `FLYWAY_URL` (directo) con prefijo `jdbc:postgresql://` y terminación `?sslmode=require` (sin usuario/contraseña dentro de la URL).
- [ ✓ ] `JWT_SECRET` nuevo, ≥ 32 caracteres, guardado solo en Render.
- [ ✓ ] `EMAIL_PROVIDER=resend` con `EMAIL_API_KEY` y `EMAIL_FROM` verificados (o `mock` solo para demo sin correo real).
- [ ✓ ] Render Web Service creado desde `backend/app` con Docker, instancia Free y health check `/api/v1/health`.
- [ ✓ ] Variable `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0` configurada en Render (recomendada para 512 MB).
- [ ✓ ] Logs de Render muestran Flyway aplicando/aplicado `V1`–`V7` sin errores y `Started AppApplication`.
- [ ✓ ] `GET https://<tu-api>.onrender.com/api/v1/health` → `200 {"status":"ok"}`.
- [ ✓ ] Menú de hoy publicado y `GET https://<tu-api>.onrender.com/api/v1/menu/today` → `200` con 4 productos (si `V4` se aplicó otro día, publicar según §5.4); franjas de hoy disponibles.
- [ ✓ ] Cloudflare Pages conectado al repo: build command vacío, output `front`, root raíz del repo.
- [ ✓ ] `API_ORIGIN` configurado en Production y Preview apuntando a `https://<tu-api>.onrender.com`.
- [ ✓ ] `functions/api/[[path]].js` desplegado; `https://<proyecto>.pages.dev/api/v1/health` → `200`.
- [ ] Formspree con ID real en `front/index.html` y redeploy.
- [ ] Cold start: dejar dormir Render >15 min, abrir el front, ver el banner “Despertando servidor…”, esperar hasta ~1–2 min sin pulsar nada; menú/franjas cargan solos (si pasados ~2 min sigue en error, pulsar **Reintentar**).
- [ ] Recorrido manual completo en deploy según `docs/GUIA_PRUEBAS_MANUALES.md` (pendiente pasada de QA/Ale).
- [ ] Se cambió la contraseña demo del admin (`admin@caretto.com / Admin123!`) si el entorno queda público.

---

## 8. Problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| La API no arranca y falla al resolver `${JWT_SECRET}` | Falta `JWT_SECRET` o mide menos de 32 caracteres | Define un secreto largo y único en Render |
| Deploy falla con `Failed to instantiate [org.flywaydb.core.Flyway]` y `Caused by: java.lang.IllegalArgumentException: 'url' must start with "jdbc"` | `FLYWAY_URL` (o `DB_URL`) está en formato URI de Neon (`postgresql://...`) en vez de JDBC | Usa `jdbc:postgresql://...` y quita `usuario:contraseña@` de la URL; credenciales en `DB_USERNAME`/`DB_PASSWORD`. Ver §3 y §5.2 |
| Deploy falla con `SQL State : 08001` y `Message : Invalid sslmode value:` | La URL tiene `sslmode=` vacío o mal formado (p. ej. `?sslmode=`, un `&sslmode=` extra, comillas o espacios) | Revisa `FLYWAY_URL` y `DB_URL`: deben terminar exactamente en `?sslmode=require` (o `?sslmode=require&channel_binding=require`) |
| Falla Flyway con `${FLYWAY_URL}` | Falta la variable en prod o apunta al pooler | Agrégala con el endpoint **directo** de Neon |
| `GET /api/v1/menu/today` responde `404 MENU_NOT_FOUND` (“No hay menú publicado para hoy.”) | No existe un `menu_day` publicado para la fecha de hoy en CDMX; el seed `V4` solo publica la fecha en que se aplicó | No es error de deploy: publica el menú de hoy desde el panel admin o la API. Ver §5.4. No edites `V4` |
| Aparecen warnings `spring.jpa.open-in-view is enabled by default` y/o `UserDetailsServiceAutoConfiguration` con `Using generated security password` | Avisos benignos de Spring Boot: `open-in-view` viene activo por defecto y Spring Security autoconfigura un usuario en memoria que Caretto no usa (la seguridad es JWT propio) | No impiden el deploy. Opcional: `spring.jpa.open-in-view=false` y excluir `UserDetailsServiceAutoConfiguration` en `AppApplication` |
| Flyway: `checksum mismatch` | Se editó una migración ya aplicada | No edites `V1`–`V7`; crea una migración nueva (`V8`) y corrige el historial solo con apoyo del equipo |
| `password authentication failed` | `DB_PASSWORD`/usuario mal copiados | Revisa las variables en Render y que la contraseña de Neon esté vigente |
| La API se reinicia por memoria en Render | JVM usando más de 512 MB | Define `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0` y revisa logs |
| Render devuelve 502/503/timeout en la primera petición | Cold start del plan Free (~1 min) o despliegue aún arrancando | Espera; el front muestra el banner y reintenta hasta ~2 min; si persiste, pulsa **Reintentar** y revisa **Logs** en Render |
| El front queda en error y solo carga haciendo `curl` antes | Render dormido tarda más que la ventana de reintentos del front | Con `HEALTH` actual (~2 min) debe recuperarse solo; verifica que el deploy de Pages tenga el `app.js` nuevo (`Ctrl + Shift + R`) |
| El front muestra `404` en `/api/...` | No se desplegó la Function o `API_ORIGIN` está vacío/mal | Verifica que exista `functions/api/[[path]].js` en la raíz del repo, que el root de Pages sea la raíz (no `front`) y que `API_ORIGIN` no tenga `/` final |
| `500 API_ORIGIN_MISSING` | Falta la variable en Cloudflare Pages | Configura `API_ORIGIN` en Production y Preview y vuelve a desplegar |
| `_redirects` con Render no hace nada | Cloudflare Pages no permite proxy a dominios externos | Usa la Pages Function incluida |
| `Variables cannot be added to a Worker that only has static assets.` (y “Another variable with this name already exists in this worker”) | El proyecto se creó como **Worker con static assets**, no como **Pages**; los Workers solo de assets no aceptan variables de entorno ni ejecutan Pages Functions | Crea un proyecto **Pages** conectado a Git (Workers & Pages → Create → Pages → Connect to Git, root raíz del repo, output `front`) y configura `API_ORIGIN` en Production y Preview; borra el Worker antiguo |
| Error de CORS en consola | El front está llamando directo a `onrender.com` desde otro dominio | Vuelve a usar `/api/v1` relativo (Pages Function); no cambies `API_URL` |
| El correo OTP no llega en prod | `EMAIL_PROVIDER=resend` sin claves o remitente no verificado | Configura `EMAIL_API_KEY` y `EMAIL_FROM` en Render/Resend |
| El modal de cotización no envía | Sigue `TU_ID_AQUI` en `front/index.html` | Coloca el ID real de Formspree y redeploy |
| Error `Output directory "front" not found` en Pages | Root directory mal configurado | Deja el root en la raíz del repo y output `front` |
| La Function no se detecta en Pages | Se puso el root en `front` y la Function quedó fuera | Root en la raíz del repo, o mueve la Function a `front/functions/api/[[path]].js` |
| `Port ... already in use` en local | Otro proceso en 8080 | Detén el proceso o usa `-Dserver.port=8081` y actualiza `API_PROXY`/`API_ORIGIN` |
