package com.caretto.app.auth;

import java.security.Principal;
import java.util.UUID;

/**
 * Usuario autenticado extraido del JWT. Implementa Principal para que
 * Authentication.getName() devuelva el email (OrderController lo usa).
 */
public record AuthUser(UUID publicId, String email, Role role) implements Principal {

    @Override
    public String getName() {
        return email;
    }
}
