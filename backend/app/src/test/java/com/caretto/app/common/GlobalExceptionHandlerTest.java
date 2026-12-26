package com.caretto.app.common;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.lang.reflect.Method;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * E7-04: fecha con formato inválido → 400 INVALID_DATE (criterio D4-Z2).
 *
 * Es el lado opuesto del 422 INVALID_DATE de PickupSlotServiceTest: aquí se
 * comprueba que una fecha que ni siquiera se puede leer (o que falta) nunca
 * llega a la regla de negocio, y que un parámetro que no es fecha cae en
 * VALIDATION_ERROR en lugar de INVALID_DATE.
 */
class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    private static HttpServletRequest request(String uri) {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRequestURI()).thenReturn(uri);
        return request;
    }

    /**
     * MethodArgumentTypeMismatchException pide un MethodParameter; con uno
     * arbitrario basta, porque el handler solo lee getName() (el nombre del
     * parámetro de query) para decidir el code.
     */
    private static MethodParameter anyMethodParameter() {
        try {
            Method method = GlobalExceptionHandlerTest.class
                    .getDeclaredMethod("cualquierMetodo", String.class);
            return new MethodParameter(method, 0);
        } catch (NoSuchMethodException e) {
            throw new IllegalStateException(e);
        }
    }

    @SuppressWarnings("unused")
    private static void cualquierMetodo(String parametro) {
    }

    @Test
    void fechaAusenteResponde400InvalidDate() {
        MissingServletRequestParameterException ex =
                new MissingServletRequestParameterException("date", "String");

        ResponseEntity<ErrorResponse> response =
                handler.handleBadRequestParams(ex, request("/api/v1/pickup-slots"));

        assertEquals(400, response.getStatusCode().value());
        ErrorResponse body = response.getBody();
        assertEquals("INVALID_DATE", body.code());
        assertEquals(400, body.status());
        assertEquals("/api/v1/pickup-slots", body.path());
    }

    @Test
    void fechaMalFormadaResponde400InvalidDate() {
        // ?date=mañana → no es un LocalDate.
        MethodArgumentTypeMismatchException ex = new MethodArgumentTypeMismatchException(
                "mañana", LocalDate.class, "date", anyMethodParameter(),
                new IllegalArgumentException("parse"));

        ResponseEntity<ErrorResponse> response =
                handler.handleBadRequestParams(ex, request("/api/v1/pickup-slots"));

        assertEquals(400, response.getStatusCode().value());
        assertEquals("INVALID_DATE", response.getBody().code());
    }

    @Test
    void parametroQueNoEsFechaResponde400ValidationError() {
        // El mismo handler, pero con otro parámetro: el code cambia.
        MethodArgumentTypeMismatchException ex = new MethodArgumentTypeMismatchException(
                "abc", Integer.class, "capacity", anyMethodParameter(),
                new IllegalArgumentException("parse"));

        ResponseEntity<ErrorResponse> response =
                handler.handleBadRequestParams(ex, request("/api/v1/admin/pickup-slots"));

        assertEquals(400, response.getStatusCode().value());
        assertEquals("VALIDATION_ERROR", response.getBody().code());
    }

    @Test
    void laRespuestaEsElJsonDelContratoSinStacktrace() throws Exception {
        MissingServletRequestParameterException ex =
                new MissingServletRequestParameterException("date", "String");

        var mapper = new tools.jackson.databind.ObjectMapper();
        var json = mapper.readTree(mapper.writeValueAsString(
                handler.handleBadRequestParams(ex, request("/api/v1/pickup-slots")).getBody()));

        // Campos exactos del schema ErrorResponse (docs/openapi.yaml).
        String serializado = json.toString();
        assertEquals(6, json.size(), serializado);
        for (String campo : new String[] {
                "\"timestamp\"", "\"status\"", "\"error\"", "\"code\"", "\"message\"", "\"path\"" }) {
            assertTrue(serializado.contains(campo), serializado);
        }
        assertEquals(400, json.get("status").asInt());
        assertEquals("Bad Request", json.get("error").asString());
        assertEquals("INVALID_DATE", json.get("code").asString());
        assertEquals("Falta el parámetro requerido 'date'.", json.get("message").asString());
        assertEquals("/api/v1/pickup-slots", json.get("path").asString());

        // Nunca se filtra el stacktrace ni datos internos.
        assertFalse(serializado.contains("stackTrace"), serializado);
        assertFalse(serializado.contains("Exception"), serializado);
    }
}
