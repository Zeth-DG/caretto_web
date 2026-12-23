package com.caretto.app.config;

import com.caretto.app.security.JwtAuthenticationFilter;
import com.caretto.app.security.JwtService;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

/**
 * Seguridad stateless con JWT (Authorization: Bearer <token>).
 *
 * Publicas: health, menu, franjas, request-code, verify-code y login admin.
 * Protegidas: /auth/me, /auth/logout, POST /orders y cualquier otra ruta.
 * /api/v1/admin/** exige ROLE_ADMIN (401 sin token, 403 con rol insuficiente).
 *
 * Sin cookies no hay riesgo de CSRF, por lo que queda deshabilitado
 * (decision documentada en docs/api-design.md).
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtService jwtService;

    public SecurityConfig(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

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
                                "/api/v1/pickup-slots/**")
                        .permitAll()
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/auth/customer/request-code",
                                "/api/v1/auth/customer/verify-code",
                                "/api/v1/auth/admin/login")
                        .permitAll()
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .addFilterBefore(new JwtAuthenticationFilter(jwtService),
                        UsernamePasswordAuthenticationFilter.class)
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(unauthorizedJson())
                        .accessDeniedHandler(forbiddenJson()));

        return http.build();
    }

    /** 401 con el formato de error del contrato (ErrorResponse). */
    private static org.springframework.security.web.AuthenticationEntryPoint unauthorizedJson() {
        return (request, response, authException) -> {
            String path = request.getRequestURI();
            String body = """
                    {"timestamp":"%s","status":401,"error":"Unauthorized","code":"UNAUTHORIZED","message":"Debes iniciar sesi\u00f3n para acceder a este recurso.","path":"%s"}"""
                    .formatted(Instant.now(), path);

            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write(body);
        };
    }

    /** 403 cuando hay sesion valida pero el rol no alcanza. */
    private static org.springframework.security.web.access.AccessDeniedHandler forbiddenJson() {
        return (request, response, accessDeniedException) -> {
            String path = request.getRequestURI();
            String body = """
                    {"timestamp":"%s","status":403,"error":"Forbidden","code":"FORBIDDEN","message":"No tienes permiso para acceder a este recurso.","path":"%s"}"""
                    .formatted(Instant.now(), path);

            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write(body);
        };
    }
}
