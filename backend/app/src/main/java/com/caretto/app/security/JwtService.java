package com.caretto.app.security;

import com.caretto.app.auth.AuthUser;
import com.caretto.app.auth.Role;
import com.caretto.app.auth.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * JWT propio (HS256) sin dependencias externas.
 *
 * Header:  {"alg":"HS256","typ":"JWT"}
 * Payload: {"sub": public_id, "email", "role", "iat", "exp"}
 *
 * La sesion es stateless: POST /auth/logout no revoca el token en servidor
 * (el front lo descarta). El TTL corto (app.jwt.ttl-minutes) acota el riesgo.
 */
@Service
public class JwtService {

    private static final String HEADER_B64 =
            base64Url("{\"alg\":\"HS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));

    private final ObjectMapper mapper = new ObjectMapper();
    private final byte[] secret;
    private final Duration ttl;
    private final Clock clock;

    public JwtService(@Value("${app.jwt.secret}") String secret,
                      @Value("${app.jwt.ttl-minutes:480}") long ttlMinutes,
                      Clock clock) {
        if (secret == null || secret.length() < 32) {
            throw new IllegalStateException(
                    "app.jwt.secret debe tener al menos 32 caracteres (define JWT_SECRET).");
        }
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.ttl = Duration.ofMinutes(ttlMinutes);
        this.clock = clock;
    }

    public String issue(User user) {
        Instant now = clock.instant();
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("sub", user.getPublicId().toString());
        payload.put("email", user.getEmail());
        payload.put("role", user.getRol().name());
        payload.put("iat", now.getEpochSecond());
        payload.put("exp", now.plus(ttl).getEpochSecond());

        try {
            String payloadB64 = base64Url(mapper.writeValueAsBytes(payload));
            String signingInput = HEADER_B64 + "." + payloadB64;
            return signingInput + "." + base64Url(sign(signingInput));
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo emitir el token", e);
        }
    }

    /** Devuelve el usuario si el token es valido y no ha expirado. */
    public Optional<AuthUser> parse(String token) {
        if (token == null) return Optional.empty();
        String[] parts = token.split("\\.");
        if (parts.length != 3) return Optional.empty();

        try {
            String signingInput = parts[0] + "." + parts[1];
            byte[] expected = sign(signingInput);
            byte[] actual = Base64.getUrlDecoder().decode(parts[2]);
            if (!MessageDigest.isEqual(expected, actual)) {
                return Optional.empty();
            }

            @SuppressWarnings("unchecked")
            Map<String, Object> payload = mapper.readValue(
                    Base64.getUrlDecoder().decode(parts[1]), Map.class);

            Number exp = (Number) payload.get("exp");
            if (exp == null || clock.instant().getEpochSecond() >= exp.longValue()) {
                return Optional.empty();
            }

            UUID publicId = UUID.fromString(String.valueOf(payload.get("sub")));
            String email = String.valueOf(payload.get("email"));
            Role role = Role.valueOf(String.valueOf(payload.get("role")));
            return Optional.of(new AuthUser(publicId, email, role));
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    private byte[] sign(String input) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret, "HmacSHA256"));
        return mac.doFinal(input.getBytes(StandardCharsets.UTF_8));
    }

    private static String base64Url(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
