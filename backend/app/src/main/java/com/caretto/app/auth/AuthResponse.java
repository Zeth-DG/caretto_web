package com.caretto.app.auth;

/**
 * Schema AuthResponse del contrato: { token, user }.
 */
public record AuthResponse(String token, UserDto user) {
}
