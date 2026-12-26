package com.caretto.app.common;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Devuelve siempre el JSON de error del contrato (ErrorResponse), sin
 * stacktrace ni datos internos.
 *
 * Nota: si Vanya crea su propio GlobalExceptionHandler para health/auth
 * (tarea E1-02), puede reemplazar este archivo; los dos son compatibles
 * porque usan el mismo formato.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** ApiException ya trae su código y su status HTTP. */
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ErrorResponse> handleApi(ApiException ex, HttpServletRequest request) {
        return ResponseEntity
                .status(ex.getStatus())
                .body(ErrorResponse.of(ex.getStatus(), ex.getCode(), ex.getMessage(), request.getRequestURI()));
    }

    /** Fallos de validación de los DTO (@NotNull, @Size, @Email...). */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex,
                                                          HttpServletRequest request) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(error -> error.getField() + ": " + error.getDefaultMessage())
                .orElse("Datos de entrada inválidos.");

        return ResponseEntity
                .badRequest()
                .body(ErrorResponse.of(400, "VALIDATION_ERROR", message, request.getRequestURI()));
    }

    /** Body que no es JSON o no cumple el shape esperado. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleUnreadable(HttpMessageNotReadableException ex,
                                                          HttpServletRequest request) {
        return ResponseEntity
                .badRequest()
                .body(ErrorResponse.of(400, "VALIDATION_ERROR",
                        "El cuerpo no es JSON válido.", request.getRequestURI()));
    }

    /**
     * Parámetro de query ausente o con formato incorrecto
     * (p. ej. GET /pickup-slots sin `date` o con `date=mañana`).
     * El contrato documenta 400 INVALID_DATE para la fecha mal formada
     * (el 422 INVALID_DATE de una fecha pasada lo lanza PickupSlotService)
     * y 400 VALIDATION_ERROR para el resto de los parámetros.
     */
    @ExceptionHandler({MissingServletRequestParameterException.class,
                       MethodArgumentTypeMismatchException.class})
    public ResponseEntity<ErrorResponse> handleBadRequestParams(Exception ex,
                                                                HttpServletRequest request) {
        String param = ex instanceof MissingServletRequestParameterException missing
                ? missing.getParameterName()
                : ex instanceof MethodArgumentTypeMismatchException mismatch
                        ? mismatch.getName()
                        : "";

        String message = ex instanceof MissingServletRequestParameterException
                ? "Falta el parámetro requerido '" + param + "'."
                : "El parámetro '" + param + "' tiene un formato inválido.";

        String code = param.toLowerCase().contains("date") ? "INVALID_DATE" : "VALIDATION_ERROR";

        return ResponseEntity
                .badRequest()
                .body(ErrorResponse.of(400, code, message, request.getRequestURI()));
    }

    /** Ruta pública que no existe (los protegidos ni llegan hasta aquí). */
    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorResponse> handleNotFound(NoResourceFoundException ex,
                                                        HttpServletRequest request) {
        return ResponseEntity
                .status(404)
                .body(ErrorResponse.of(404, "NOT_FOUND",
                        "El recurso solicitado no existe.", request.getRequestURI()));
    }

    /** Autenticado pero sin permiso (rol insuficiente). */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleForbidden(AccessDeniedException ex,
                                                        HttpServletRequest request) {
        return ResponseEntity
                .status(403)
                .body(ErrorResponse.of(403, "FORBIDDEN",
                        "No tienes permiso para acceder a este recurso.", request.getRequestURI()));
    }

    /** Último recurso: 500 genérico, siempre sin stacktrace en la respuesta. */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnexpected(Exception ex, HttpServletRequest request) {
        log.error("Error no controlado en {} {}", request.getMethod(), request.getRequestURI(), ex);
        return ResponseEntity
                .status(500)
                .body(ErrorResponse.of(500, "INTERNAL_ERROR",
                        "Error interno del servidor.", request.getRequestURI()));
    }
}
