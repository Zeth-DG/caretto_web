package com.caretto.app.config;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

/**
 * Cadena de seguridad mínima (decisión tomada para desbloquear el backend).
 *
 * Estado actual:
 *  - Rutas públicas: health, menú, franjas y auth.
 *  - POST /api/v1/orders queda público de forma TEMPORAL: todavía no existe
 *    login de cliente (OTP/JWT, tarea de Vanya E2-01/E2-03) y el pedido se
 *    identifica con `customer_email` en el body. Cuando exista la sesión,
 *    hay que quitar ese permiso y pasar la ruta a authenticated().
 *  - Todo lo demás (admin, rutas desconocidas) pide autenticación → 401 JSON.
 *
 * Sin cookies no hay riesgo de CSRF, por lo que queda deshabilitado
 * (decisión documentada en docs/api-design.md).
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/api/v1/health",
                                "/api/v1/menu/**",
                                "/api/v1/pickup-slots/**",
                                "/api/v1/auth/**")
                        .permitAll()
                        // TEMPORAL: borrar cuando exista login de cliente (Vanya).
                        .requestMatchers(HttpMethod.POST, "/api/v1/orders").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(exceptions ->
                        exceptions.authenticationEntryPoint(unauthorizedJson()));

        return http.build();
    }

    /** 401 con el formato de error del contrato (ErrorResponse). */
    private static org.springframework.security.web.AuthenticationEntryPoint unauthorizedJson() {
        return (request, response, authException) -> {
            String path = request.getRequestURI();
            String body = """
                    {"timestamp":"%s","status":401,"error":"Unauthorized","code":"UNAUTHORIZED","message":"Debes iniciar sesión para acceder a este recurso.","path":"%s"}"""
                    .formatted(Instant.now(), path);

            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write(body);
        };
    }
}
