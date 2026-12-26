package com.caretto.app.security;

import com.caretto.app.auth.AuthUser;
import com.caretto.app.auth.Role;
import com.caretto.app.auth.User;
import com.caretto.app.support.MutableClock;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtServiceTest {

    private static final String SECRET = "test-secret-0123456789-0123456789";
    private final MutableClock clock = MutableClock.at("2026-12-10T12:00:00Z");
    private final JwtService jwt = new JwtService(SECRET, 60, clock);

    private static User user(Role role) {
        User u = new User();
        u.setPublicId(UUID.randomUUID());
        u.setEmail("alguien@caretto.com");
        u.setRol(role);
        return u;
    }

    @Test
    void emiteYParseaUnTokenValido() {
        User u = user(Role.ADMIN);
        String token = jwt.issue(u);

        Optional<AuthUser> parsed = jwt.parse(token);

        assertTrue(parsed.isPresent());
        assertEquals(u.getPublicId(), parsed.get().publicId());
        assertEquals(u.getEmail(), parsed.get().email());
        assertEquals(Role.ADMIN, parsed.get().role());
        assertEquals(u.getEmail(), parsed.get().getName());
    }

    @Test
    void rechazaTokenManipulado() {
        String token = jwt.issue(user(Role.CUSTOMER));
        String[] parts = token.split("\\.");
        String payload = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8)
                .replace("CUSTOMER", "ADMIN");
        String forgedPayload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));

        String forged = parts[0] + "." + forgedPayload + "." + parts[2];

        assertTrue(jwt.parse(forged).isEmpty());
    }

    @Test
    void rechazaTokenExpirado() {
        String token = jwt.issue(user(Role.CUSTOMER));
        clock.advance(Duration.ofMinutes(61));

        assertTrue(jwt.parse(token).isEmpty());
    }

    @Test
    void rechazaBasuraYAusencia() {
        assertTrue(jwt.parse(null).isEmpty());
        assertTrue(jwt.parse("no-es-un-jwt").isEmpty());
        assertTrue(jwt.parse("a.b.c").isEmpty());
    }

    @Test
    void secretoCortoFallaAlConstruir() {
        assertThrows(IllegalStateException.class, () -> new JwtService("corto", 60, clock));
        assertFalse(SECRET.length() < 32);
    }
}
