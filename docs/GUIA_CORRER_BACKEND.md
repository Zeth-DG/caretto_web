# Guía para correr el backend (Spring Boot + Neon + Flyway)

Esta guía es para levantar el backend en tu máquina y conectarlo a la base de datos en Neon.

---

## Checklist rápido

- [ ] Tener Java 21
- [ ] Tener IntelliJ IDEA
- [ ] Clonar el repo y cambiar a la rama `develop`
- [ ] Abrir `backend/app` en IntelliJ
- [ ] Pedir los datos de conexión (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`)
- [ ] Crear la Run Configuration con esas variables
- [ ] Ejecutar y ver `Tomcat started on port 8080`

---

## 1. Requisitos

- **Java 21** (JDK, no solo JRE)
- **IntelliJ IDEA** (Community o Ultimate)
- **Git**
- Acceso al proyecto de Neon. Los datos de conexión te los comparte el equipo por un canal privado.

Verifica Java en una terminal:

```powershell
java -version
```

Debe decir algo como:

```
java version "21.x.x"
```

---

## 2. Clonar el repositorio

```powershell
git clone https://github.com/Zeth-DG/caretto_web.git
cd caretto_web
git checkout develop
git pull
```

> Si ya tienes el repo clonado, solo entra a la carpeta y haz `git checkout develop` y `git pull`.

---

## 3. Abrir el backend en IntelliJ

1. Abre IntelliJ.
2. **File → Open…**
3. Selecciona la carpeta:

   ```
   caretto_web\backend\app
   ```

4. Clic en **OK**.
5. Si aparece **Trust Project**, dale **Trust**.
6. Espera a que termine la sincronización de Gradle (barra en la parte inferior).

Si abriste el repo completo (`caretto_web`) en vez de `backend/app`:

1. En el panel **Project**, expande `backend/app`.
2. Clic derecho en `build.gradle` → **Link Gradle Project**.
3. Espera la sincronización.

Debes ver algo así:

```
app
└── src
    └── main
        ├── java
        │   └── com.caretto.app.AppApplication
        └── resources
            ├── application.properties
            ├── application-dev.yml
            └── db/migration/
```

---

## 4. Verificar Java 21 en IntelliJ

- **File → Project Structure… → Project**
  - **SDK:** 21
  - **Language level:** 21
- **File → Settings → Build, Execution, Deployment → Build Tools → Gradle**
  - **Gradle JVM:** 21

---

## 5. Obtener los datos de conexión

Pídelos al equipo por privado. Necesitas exactamente tres valores:

| Variable | Ejemplo / formato |
|---|---|
| `DB_URL` | `jdbc:postgresql://<host>.neon.tech:5432/neondb?sslmode=require` |
| `DB_USERNAME` | `neondb_owner` |
| `DB_PASSWORD` | `<password>` |

Notas:

- `DB_URL` debe empezar con `jdbc:postgresql://` y terminar en `?sslmode=require`.
- Usa el host del branch que te indiquen (dev). Si el host contiene `-pooler`, comenta con el equipo antes de usarlo para migraciones.
- **No uses el branch `production`** salvo que el equipo te lo indique.

---

## 6. Crear la Run Configuration en IntelliJ

### 6.1 Crear la configuración

**Opción automática (más fácil):**

1. En el panel **Project**, abre:
   ```
   src/main/java/com/caretto/app/AppApplication.java
   ```
2. En el margen izquierdo, junto a `public class AppApplication` o `public static void main`, haz clic en la **flecha verde ▶**.
3. Elige **Run 'AppApplication.main()'** (en Ultimate puede decir **Run 'AppApplication'**).
4. Si la app falla porque faltan las variables, no importa: el objetivo fue crear la configuración. Detenla con el **cuadrado rojo**.
5. Ve a **Run → Edit Configurations…**

**Opción manual:**

1. **Run → Edit Configurations…**
2. Clic en **+** (arriba a la izquierda).
3. Elige:
   - **Application** si tienes IntelliJ Community.
   - **Spring Boot** si tienes Ultimate.
4. Llena:
   - **Name:** `AppApplication (dev)`
   - **Main class:** `com.caretto.app.AppApplication`
   - **Module / classpath:** `app` (o `app.main`)
   - **JRE:** `21`

### 6.2 Agregar las variables de entorno

1. En la misma ventana, busca el campo **Environment variables**.
   - Si no lo ves, haz clic en **Modify options** y marca **Environment variables**.
2. Agrega estas tres variables:

   | Name | Value |
   |---|---|
   | `DB_URL` | tu `DB_URL` |
   | `DB_USERNAME` | tu `DB_USERNAME` |
   | `DB_PASSWORD` | tu `DB_PASSWORD` |

3. Clic en **Apply** y luego **OK**.

> No necesitas configurar el perfil: `application.properties` ya tiene `spring.profiles.active=dev`.

### 6.3 Alternativa: escribir las variables en una sola línea

En el campo **Environment variables**, en Windows se separan con `;`:

```
DB_URL=jdbc:postgresql://<host>.neon.tech:5432/neondb?sslmode=require;DB_USERNAME=neondb_owner;DB_PASSWORD=<password>
```

---

## 7. Ejecutar

1. En la barra superior selecciona la configuración `AppApplication (dev)`.
2. Clic en ▶ **Run**.

Debes ver en la consola algo parecido a:

```
HikariPool-1 - Starting...
Flyway Community Edition ... by Redgate
Schema "public" is up to date. No migration necessary.
Tomcat started on port 8080 (http)
Started AppApplication in X.XXX seconds
```

Es normal que Flyway diga **"up to date"**: las migraciones ya están aplicadas en la base compartida. No es un error.

Si ves `Tomcat started on port 8080` y no hay excepciones rojas, ya estás conectado.

---

## 8. Opcional: verificar la base en Neon

En el SQL Editor de Neon, en el branch indicado:

```sql
select installed_rank, version, description, success
from flyway_schema_history
order by installed_rank;
```

Debe mostrar las migraciones aplicadas con `success = true`.

---

## 9. Alternativa: correr desde terminal

Si no quieres usar IntelliJ, en PowerShell:

```powershell
cd caretto_web\backend\app

$env:DB_URL="jdbc:postgresql://<host>.neon.tech:5432/neondb?sslmode=require"
$env:DB_USERNAME="neondb_owner"
$env:DB_PASSWORD="<password>"

.\gradlew.bat bootRun
```

Para detenerlo: `Ctrl + C`.

---

## 10. Problemas comunes

| Error | Solución |
|---|---|
| `password authentication failed` | Revisa `DB_PASSWORD`; cópialo completo, sin espacios ni comillas. |
| `The connection attempt failed` | Falta `?sslmode=require` en `DB_URL`, o el host está mal. |
| `${DB_URL}` no se pudo resolver | Las variables no están en la Run Configuration correcta. Revisa y da **Apply**. |
| `Port 8080 was already in use` | Detén la otra ejecución o agrega `-Dserver.port=8081` en **VM options**. |
| `Flyway checksum mismatch` | No edites migraciones ya aplicadas; avisa al equipo. |
| `Unsupported Database: PostgreSQL 18` | Avisa al equipo para ajustar la versión de Flyway. |
| No aparece la Run Configuration | Vuelve a `AppApplication.java` y usa la flecha verde del margen. |

---

## 11. Reglas del equipo

- **Nunca subas credenciales al repositorio.** No commitees `.env.local`.
- No compartas el password en grupos públicos.
- No edites migraciones (`V1`, `V2`) que ya fueron aplicadas. Si necesitas cambiar el esquema, se crea una `V3`.
- No corras `flyway clean` ni borres tablas si están usando un branch compartido.
- Si tienes dudas, manda el log del error al equipo.

---

## Lo que NO tienes que hacer

- Crear el proyecto o branch en Neon.
- Escribir o corregir las migraciones.
- Modificar `build.gradle`.
- Mover los archivos `application-*.yml`.

Eso ya está en el repositorio. Solo necesitas configurar la conexión y correr la app.
