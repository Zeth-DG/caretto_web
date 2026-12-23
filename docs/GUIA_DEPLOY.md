# Guía de deploy — Caretto (API Spring + Neon + front estático)

**Objetivo:** dejar la demo reproducible en un entorno gratuito (0 MXN), con el frente y la API bajo el mismo origen aparente (`/api/*`), tolerando el cold start del plan free.

> **Estado:** la configuración está lista en el repo (`backend/app/Dockerfile`, `application-prod.yml`, cold start en el front), pero **no se ha ejecutado un deploy real** porque requiere la cuenta/plataforma y las credenciales de Neon/Resend. Esta guía es el paso a paso para hacerlo.

---

## 1. Arquitectura recomendada

```text
Navegador
   │
   ├─ https://caretto-front.<host>  →  front/ (estático: HTML/CSS/JS/Bootstrap)
   │        └─ rewrite /api/*  ──►  https://caretto-api.<host>/api/*
   │
   └─ https://caretto-api.<host>    →  contenedor Spring Boot (backend/app/Dockerfile)
                                            └─ PostgreSQL Neon (pooled + directo para Flyway)
```

- El front siempre llama a `/api/v1/...` (ruta relativa). Con el rewrite del host estático, las peticiones salen del **mismo origen** y no hace falta configurar CORS en Spring.
- El backend no sirve el front: se despliega aparte como contenedor Docker.
- No hay cookies: el JWT viaja en `Authorization: Bearer`; el logout local limpia el token.

---

## 2. Variables de entorno de producción (API)

Perfil obligatorio: `SPRING_PROFILES_ACTIVE=prod` (la imagen Docker ya lo define).

| Variable | Obligatoria | Notas |
|---|---|---|
| `PORT` | No | Render/Railway la inyectan; por defecto `8080` (`server.port: ${PORT:8080}` en `application-prod.yml`) |
| `DB_URL` | Sí | Endpoint **pooled** de Neon (`...-pooler...:5432/neondb?sslmode=require`) |
| `DB_USERNAME` | Sí | Usuario de Neon |
| `DB_PASSWORD` | Sí | Password de Neon |
| `FLYWAY_URL` | Sí | Endpoint **directo** de Neon (sin `-pooler`) para migraciones; en prod no cae por defecto a `DB_URL` |
| `FLYWAY_USER` / `FLYWAY_PASSWORD` | No | Si no se definen, usa `DB_USERNAME` / `DB_PASSWORD` |
| `JWT_SECRET` | Sí | Secreto HS256 de **32+ caracteres**; si falta o es corto la app no arranca. Genera uno único con un gestor de contraseñas |
| `JWT_TTL_MINUTES` | No | TTL del JWT en minutos; por defecto `480` (8 h) |
| `EMAIL_PROVIDER` | No | Por defecto `resend` en prod; usar `mock` solo para pruebas sin correo real (no imprime el código en prod) |
| `EMAIL_API_KEY` | Sí con Resend | API key de Resend |
| `EMAIL_FROM` | Sí con Resend | Remitente verificado en Resend |
| `EMAIL_LOG_CODE` | No | No aplica en prod (`app.email.log-code: false`) |

> La base de datos no se llena a mano: al arrancar, Flyway aplica `V1`–`V7` (esquema + seed `V4` con `admin@caretto.com / Admin123!` y productos/menú/franjas demo). Usa un branch de Neon para la demo y no compartas `flyway clean`.

---

## 3. Construir y probar la imagen localmente (opcional)

Requisitos: Docker Desktop.

```powershell
docker build -t caretto-api backend/app
```

Prueba local con un archivo de variables (no lo subas al repo):

```powershell
docker run --rm -p 8080:8080 `
  -e DB_URL="jdbc:postgresql://<host-pooler>.neon.tech:5432/neondb?sslmode=require" `
  -e DB_USERNAME="neondb_owner" `
  -e DB_PASSWORD="<password>" `
  -e FLYWAY_URL="jdbc:postgresql://<host-directo>.neon.tech:5432/neondb?sslmode=require" `
  -e JWT_SECRET="<secreto-de-32-o-mas-caracteres>" `
  -e EMAIL_PROVIDER="mock" `
  caretto-api
```

Verifica:

```powershell
curl.exe -s -i http://localhost:8080/api/v1/health
```

Esperado: `200` con `{"status":"ok"}`.

También puedes probar el JAR sin Docker:

```powershell
cd backend\app
.\gradlew.bat bootJar
# define las variables de entorno de la tabla §2 y luego:
java -jar build\libs\app-0.0.1-SNAPSHOT.jar
```

---

## 4. Desplegar la API (ejemplo con Render)

Cualquier plataforma que corra Docker (Render, Railway, Fly.io, Cloud Run) sirve; pasos típicos:

1. Crea un **Web Service** nuevo apuntando al repositorio `caretto_web`.
2. **Root directory:** `backend/app` (usa el `Dockerfile` de esa carpeta).
3. **Health check path:** `/api/v1/health`.
4. Agrega las variables de entorno de §2 (como mínimo `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `FLYWAY_URL`, `JWT_SECRET`; y `EMAIL_API_KEY`/`EMAIL_FROM` si usas Resend).
5. Plan free: acepta que el servicio se duerme por inactividad y tarda en despertar (cold start). El front ya muestra “Despertando servidor…” y reintenta.
6. Deploy y espera a que el log muestre `Tomcat started on port <PORT>` y `Started AppApplication`.
7. Verifica:

```powershell
curl.exe -s -i https://<tu-api>.onrender.com/api/v1/health
curl.exe -s -i https://<tu-api>.onrender.com/api/v1/menu/today
```

> Si el servicio tarda en despertar, repite el `curl` unos segundos después; es el comportamiento esperado del free tier.

---

## 5. Desplegar el front y el rewrite de `/api`

El front es estático: publica la carpeta `front/` en Netlify, Vercel o Cloudflare Pages. Necesita un rewrite para que `/api/*` apunte a la API y así evitar CORS.

### Opción Netlify

En la configuración del sitio (o en `front/netlify.toml`):

```toml
[[redirects]]
  from = "/api/*"
  to = "https://<tu-api>.onrender.com/api/:splat"
  status = 200
  force = true
```

Alternativa: archivo `front/_redirects` con:

```text
/api/*  https://<tu-api>.onrender.com/api/:splat  200
```

Publica con **Base directory** `front` y **Publish directory** `front` (o `front/.` según el panel).

### Opción Vercel

`front/vercel.json`:

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://<tu-api>.onrender.com/api/:path*"
    }
  ]
}
```

Configura **Root Directory** `front` y **Framework Preset** `Other`.

### Opción Cloudflare Pages

`front/_redirects` con la misma línea que Netlify. Sin build command; output directory `front`.

### Importante

- **No** hace falta tocar `front/js/api/client.js` ni `front/index.html`: el front ya usa `/api/v1` relativo.
- Si en lugar de rewrite prefieres llamar a la API con otro dominio, haría falta añadir CORS configurable en Spring y una URL base configurable en el front; no está implementado en el MVP. Usa el rewrite.
- **Formspree:** edita `front/index.html` y cambia `TU_ID_AQUI` por el ID real del formulario. Sin eso, el modal de cotización muestra un aviso y no envía (comportamiento intencional).

---

## 6. Checklist de deploy

- [ ] Branch/BD de Neon listo; `DB_URL` (pooled) y `FLYWAY_URL` (directo) separados.
- [ ] `JWT_SECRET` nuevo, ≥ 32 caracteres, guardado solo en la plataforma.
- [ ] `EMAIL_PROVIDER=resend` con `EMAIL_API_KEY` y `EMAIL_FROM` verificados (o `mock` solo para demo sin correo).
- [ ] API desplegada con `Dockerfile`, health check `/api/v1/health` en 200.
- [ ] Logs de arranque muestran Flyway aplicando/aplicado `V1`–`V7` sin errores.
- [ ] Front desplegado y rewrite `/api/*` funcionando (en Network, `/api/v1/health` responde 200 desde el dominio del front).
- [ ] Formspree con ID real en `front/index.html`.
- [ ] Cold start: recargar el front tras inactividad muestra “Despertando servidor…” y luego carga.
- [ ] Recorrido manual completo según `docs/GUIA_PRUEBAS_MANUALES.md` (modo B/deploy).
- [ ] Se cambió la contraseña demo del admin si el entorno queda público.

---

## 7. Problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| La API no arranca y falla al resolver `${JWT_SECRET}` | Falta `JWT_SECRET` o mide menos de 32 caracteres | Define un secreto largo y único |
| Falla Flyway con `${FLYWAY_URL}` | Falta la variable en prod | Agrégala con el endpoint directo de Neon |
| `password authentication failed` | `DB_PASSWORD` o usuario mal copiados | Revisa las variables en la plataforma |
| El front muestra `404` en `/api/...` | El rewrite no está aplicado o apunta a una URL incorrecta | Revisa `netlify.toml`/`_redirects`/`vercel.json` y republica |
| Error de CORS en consola | El front está llamando directo a otro dominio | Usa el rewrite del mismo origen (recomendado) |
| `596`/timeout en la primera petición | Cold start del plan free | Espera/recarga; el front reintenta con backoff |
| El correo OTP no llega en prod | `EMAIL_PROVIDER=resend` sin claves o remitente no verificado | Configura `EMAIL_API_KEY` y `EMAIL_FROM` en Resend |
| El modal de cotización no envía | Sigue `TU_ID_AQUI` en `front/index.html` | Coloca el ID real de Formspree |
