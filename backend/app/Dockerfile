# syntax=docker/dockerfile:1
# Imagen de producción de la API Caretto (Spring Boot + Java 21).
# Se construye desde backend/app:
#   docker build -t caretto-api backend/app
#   docker run --rm -p 8080:8080 --env-file .env caretto-api
# Variables obligatorias en runtime: SPRING_PROFILES_ACTIVE=prod (ya va en la imagen),
# DB_URL, DB_USERNAME, DB_PASSWORD, FLYWAY_URL (o FLYWAY_USER/FLYWAY_PASSWORD),
# JWT_SECRET (>= 32 caracteres), EMAIL_API_KEY y EMAIL_FROM si EMAIL_PROVIDER=resend.
# PORT es opcional (Render/Railway lo inyectan; por defecto 8080).

FROM eclipse-temurin:21-jdk AS build
WORKDIR /workspace

COPY gradlew gradlew.bat build.gradle settings.gradle ./
COPY gradle ./gradle
RUN chmod +x gradlew

COPY src ./src
RUN ./gradlew --no-daemon bootJar \
    && cp build/libs/*.jar /workspace/app.jar

FROM eclipse-temurin:21-jre
WORKDIR /app

RUN groupadd --system caretto && useradd --system --gid caretto caretto
COPY --from=build /workspace/app.jar /app/app.jar
RUN chown caretto:caretto /app/app.jar

ENV SPRING_PROFILES_ACTIVE=prod \
    PORT=8080
EXPOSE 8080

USER caretto
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
