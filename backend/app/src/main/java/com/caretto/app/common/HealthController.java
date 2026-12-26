package com.caretto.app.common;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * GET /api/v1/health (tarea E1-02, contrato docs/openapi.yaml → Health).
 *
 * Lo usa el front con reintentos para detectar un cold start (E6-05): si el
 * servicio todavía no responde, el front reintenta en lugar de mostrar un
 * error definitivo.
 *
 * Estado actual: responde 200 en cuanto la app está arriba, sin tocar la BD.
 * Si más adelante se quiere un 503 real durante un mantenimiento, basta con
 * inyectar DataSource y comprobar una consulta aquí; el shape de la respuesta
 * no cambia.
 *
 * SecurityConfig ya la tiene en permitAll, así que no lleva token.
 * (Tarea tomada por Zeth para desbloquear E6-05; Vanya se queda con auth/OTP.)
 */
@RestController
public class HealthController {

    @GetMapping("/api/v1/health")
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(Map.of("status", "ok"));
    }
}
