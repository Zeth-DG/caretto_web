package com.caretto.app.auth;

import com.caretto.app.common.ApiException;
import com.caretto.app.security.JwtService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Locale;

/**
 * Login de administrador: email + password (BCrypt) -> JWT.
 * Maximo 5 intentos fallidos por email cada 15 minutos -> 429.
 */
@Service
public class AuthService {

    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);

    private final UserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RateLimiter rateLimiter;

    public AuthService(UserRepository userRepo,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       RateLimiter rateLimiter) {
        this.userRepo = userRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.rateLimiter = rateLimiter;
    }

    public AuthResponse login(AdminLoginRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String key = "login:" + email;

        if (rateLimiter.isLimited(key, MAX_FAILED_ATTEMPTS, FAILURE_WINDOW)) {
            throw new ApiException("RATE_LIMITED", "Demasiados intentos de inicio de sesion.", 429);
        }

        User user = userRepo.findByEmailIgnoreCase(email).orElse(null);
        if (user == null || user.getPasswordHash() == null
                || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            rateLimiter.recordFailure(key);
            throw new ApiException("INVALID_CREDENTIALS", "Correo o contrasena incorrectos.", 401);
        }

        rateLimiter.reset(key);
        return new AuthResponse(jwtService.issue(user), UserDto.from(user));
    }
}
