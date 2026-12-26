package com.caretto.app.common;

import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import tools.jackson.databind.ObjectMapper;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * E1-02: GET /api/v1/health con el shape del contrato (schema Health).
 *
 * Es el endpoint que el front consulta con reintentos para detectar cold
 * start (E6-05). Si alguien cambia "status" por "estado", o le agrega
 * campos, este test falla.
 */
class HealthControllerTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void responde200ConStatusOk() {
        ResponseEntity<Map<String, String>> response = new HealthController().health();

        assertEquals(200, response.getStatusCode().value());
        assertEquals("ok", response.getBody().get("status"));
    }

    @Test
    void elJsonTieneSoloElCampoDelContrato() throws Exception {
        ResponseEntity<Map<String, String>> response = new HealthController().health();

        String json = mapper.writeValueAsString(response.getBody());

        assertEquals("{\"status\":\"ok\"}", json);
        assertTrue(json.contains("\"status\""), json);
    }
}
