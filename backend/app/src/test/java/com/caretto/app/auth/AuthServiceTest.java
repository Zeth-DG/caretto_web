package com.caretto.app.auth;

import com.caretto.app.common.ApiException;
import com.caretto.app.security.JwtService;
import com.caretto.app.support.MutableClock;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Login admin (E2-01): BCrypt, credenciales invalidas y rate limit.
 */
class AuthServiceTest {

    private static final String SECRET = "test-secret-0123456789-0123456789";
    private static final String PASSWORD = "Admin123!";

    private final MutableClock clock = MutableClock.at("2026-12-10T12:00:00Z");
    private final UserRepository userRepo = mock(UserRepository.class);
    private final PasswordEncoder encoder = new BCryptPasswordEncoder();
    private final JwtService jwt = new JwtService(SECRET, 60, clock);
    private final RateLimiter limiter = new RateLimiter(clock);
    private final AuthService service = new AuthService(userRepo, encoder, jwt, limiter);

    private User admin(String email) {
        User u = new User();
        u.setPublicId(UUID.randomUUID());
        u.setEmail(email);
        u.setRol(Role.ADMIN);
        u.setPasswordHash(encoder.encode(PASSWORD));
        return u;
    }

    @Test
    void loginCorrectoDevuelveTokenYUsuario() {
        User admin = admin("admin@caretto.com");
        when(userRepo.findByEmailIgnoreCase("admin@caretto.com")).thenReturn(Optional.of(admin));

        AuthResponse res = service.login(new AdminLoginRequest(" Admin@Caretto.com ", PASSWORD));

        assertTrue(res.token().length() > 20);
        assertEquals(admin.getPublicId(), res.user().publicId());
        assertEquals("admin@caretto.com", res.user().email());
        assertEquals("ADMIN", res.user().role());
        assertEquals(Role.ADMIN, jwt.parse(res.token()).orElseThrow().role());
    }

    @Test
    void passwordIncorrectaDevuelve401InvalidCredentials() {
        when(userRepo.findByEmailIgnoreCase("admin@caretto.com"))
                .thenReturn(Optional.of(admin("admin@caretto.com")));

        ApiException ex = assertThrows(ApiException.class,
                () -> service.login(new AdminLoginRequest("admin@caretto.com", "mala")));

        assertEquals(401, ex.getStatus());
        assertEquals("INVALID_CREDENTIALS", ex.getCode());
    }

    @Test
    void correoInexistenteDevuelveElMismoError() {
        when(userRepo.findByEmailIgnoreCase("nadie@caretto.com")).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class,
                () -> service.login(new AdminLoginRequest("nadie@caretto.com", PASSWORD)));

        assertEquals(401, ex.getStatus());
        assertEquals("INVALID_CREDENTIALS", ex.getCode());
    }

    @Test
    void cincoFallosBloqueanCon429() {
        when(userRepo.findByEmailIgnoreCase("admin@caretto.com"))
                .thenReturn(Optional.of(admin("admin@caretto.com")));

        for (int i = 0; i < 5; i++) {
            assertThrows(ApiException.class,
                    () -> service.login(new AdminLoginRequest("admin@caretto.com", "mala")));
        }

        ApiException ex = assertThrows(ApiException.class,
                () -> service.login(new AdminLoginRequest("admin@caretto.com", PASSWORD)));

        assertEquals(429, ex.getStatus());
        assertEquals("RATE_LIMITED", ex.getCode());
    }

    @Test
    void elBloqueoExpiraALos15Minutos() {
        when(userRepo.findByEmailIgnoreCase("admin@caretto.com"))
                .thenReturn(Optional.of(admin("admin@caretto.com")));
        for (int i = 0; i < 5; i++) {
            assertThrows(ApiException.class,
                    () -> service.login(new AdminLoginRequest("admin@caretto.com", "mala")));
        }
        clock.advance(java.time.Duration.ofMinutes(16));

        AuthResponse res = service.login(new AdminLoginRequest("admin@caretto.com", PASSWORD));

        assertEquals("ADMIN", res.user().role());
    }

    @Test
    void loginExitosoReiniciaLosFallos() {
        when(userRepo.findByEmailIgnoreCase("admin@caretto.com"))
                .thenReturn(Optional.of(admin("admin@caretto.com")));
        for (int i = 0; i < 4; i++) {
            assertThrows(ApiException.class,
                    () -> service.login(new AdminLoginRequest("admin@caretto.com", "mala")));
        }
        service.login(new AdminLoginRequest("admin@caretto.com", PASSWORD));

        // Tras el exito, otros 4 fallos siguen sin bloquear.
        for (int i = 0; i < 4; i++) {
            ApiException ex = assertThrows(ApiException.class,
                    () -> service.login(new AdminLoginRequest("admin@caretto.com", "mala")));
            assertEquals(401, ex.getStatus());
        }
    }
}
