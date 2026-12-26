package com.caretto.app.auth;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.UUID;

/**
 * Schema User del contrato: { public_id, email, role }.
 */
public record UserDto(
        @JsonProperty("public_id") UUID publicId,
        String email,
        String role
) {
    public static UserDto from(User user) {
        return new UserDto(user.getPublicId(), user.getEmail(), user.getRol().name());
    }
}
