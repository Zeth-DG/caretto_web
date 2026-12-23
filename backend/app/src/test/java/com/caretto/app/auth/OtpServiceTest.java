package com.caretto.app.auth;

import com.caretto.app.common.ApiException;
import com.caretto.app.email.EmailService;
import com.caretto.app.security.JwtService;
import com.caretto.app.support.MutableClock;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * OTP cliente (E2-03): hash, TTL, intentos, uso unico, rate limit y
 * respuesta generica.
 */
class OtpServiceTest {

    private static final String SECRET = "test-secret-0123456789-0123456789";
    private static final String EMAIL = "cliente@ejemplo.com";
    private static final String GENERIC = "Si el correo est\u00e1 registrado, recibir\u00e1s un c\u00f3digo.";

    private final MutableClock clock = MutableClock.at("2026-12-10T12:00:00Z");
    private final UserRepository userRepo = mock(UserRepository.class);
    private final AuthOtpCodeRepository otpRepo = mock(AuthOtpCodeRepository.class);
    private final EmailService emailService = mock(EmailService.class);
    private final PasswordEncoder encoder = new BCryptPasswordEncoder();
    private final JwtService jwt = new JwtService(SECRET, 60, clock);
    private final RateLimiter limiter = new RateLimiter(clock);

    private final OtpService service = new OtpService(
            userRepo, otpRepo, encoder, emailService, jwt, limiter, clock);

    private User customer() {
        User u = new User();
        u.setId(1L);
        u.setPublicId(UUID.randomUUID());
        u.setEmail(EMAIL);
        u.setRol(Role.CUSTOMER);
        return u;
    }

    private void givenUserExists(User user) {
        when(userRepo.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(user));
        when(otpRepo.findByUserIdAndUsedFalse(user.getId())).thenReturn(List.of());
    }

    /** Ejecuta request-code y devuelve el codigo en claro que "recibio" el correo. */
    private String requestAndCaptureCode() {
        service.requestCode(EMAIL);
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendOtpCode(any(), code.capture());
        return code.getValue();
    }

    @Test
    void requestCodeGuardaHashYEnviaCodigoDe6Digitos() {
        User user = customer();
        givenUserExists(user);
        when(userRepo.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(otpRepo.save(any(AuthOtpCode.class))).thenAnswer(inv -> inv.getArgument(0));

        String response = service.requestCode("  Cliente@Ejemplo.com ").message();
        ArgumentCaptor<String> sentCode = ArgumentCaptor.forClass(String.class);
        verify(emailService).sendOtpCode(any(), sentCode.capture());
        String code = sentCode.getValue();

        assertEquals(GENERIC, response);
        assertTrue(code.matches("\\d{6}"), code);

        ArgumentCaptor<AuthOtpCode> saved = ArgumentCaptor.forClass(AuthOtpCode.class);
        verify(otpRepo, atLeastOnce()).save(saved.capture());
        AuthOtpCode otp = saved.getAllValues().get(saved.getAllValues().size() - 1);
        assertNotEquals(code, otp.getCodeHash());
        assertTrue(encoder.matches(code, otp.getCodeHash()));
        assertTrue(otp.getCodeHash().startsWith("$2"));
        assertEquals(clock.instant().plus(Duration.ofMinutes(10)), otp.getExpiresAt());
        assertEquals(0, otp.getAttempts());
    }

    @Test
    void requestCodeCreaUsuarioCustomerSiNoExiste() {
        when(userRepo.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.empty());
        when(userRepo.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(9L);
            return u;
        });
        when(otpRepo.findByUserIdAndUsedFalse(9L)).thenReturn(List.of());
        when(otpRepo.save(any(AuthOtpCode.class))).thenAnswer(inv -> inv.getArgument(0));

        String message = service.requestCode(EMAIL).message();

        assertEquals(GENERIC, message);
        verify(emailService).sendOtpCode(any(), any());
    }

    @Test
    void requestCodeInvalidaLosCodigosAnteriores() {
        User user = customer();
        AuthOtpCode old = new AuthOtpCode();
        old.setUser(user);
        old.setUsed(false);
        when(userRepo.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(user));
        when(otpRepo.findByUserIdAndUsedFalse(user.getId())).thenReturn(List.of(old));
        when(otpRepo.save(any(AuthOtpCode.class))).thenAnswer(inv -> inv.getArgument(0));

        service.requestCode(EMAIL);

        assertTrue(old.isUsed());
    }

    @Test
    void requestCodeTieneCooldownDe60Segundos() {
        givenUserExists(customer());
        when(otpRepo.save(any(AuthOtpCode.class))).thenAnswer(inv -> inv.getArgument(0));

        service.requestCode(EMAIL);

        ApiException ex = assertThrows(ApiException.class, () -> service.requestCode(EMAIL));
        assertEquals(429, ex.getStatus());
        assertEquals("RATE_LIMITED", ex.getCode());

        clock.advance(Duration.ofSeconds(61));
        // Pasado el cooldown se permite otro (max 5 en 15 min).
        when(otpRepo.findByUserIdAndUsedFalse(1L)).thenReturn(List.of());
        service.requestCode(EMAIL);
    }

    @Test
    void requestCodeMaximo5En15Minutos() {
        givenUserExists(customer());
        when(otpRepo.save(any(AuthOtpCode.class))).thenAnswer(inv -> inv.getArgument(0));

        for (int i = 0; i < 5; i++) {
            clock.advance(Duration.ofSeconds(61));
            service.requestCode(EMAIL);
        }

        clock.advance(Duration.ofSeconds(61));
        ApiException ex = assertThrows(ApiException.class, () -> service.requestCode(EMAIL));
        assertEquals(429, ex.getStatus());
        assertEquals("RATE_LIMITED", ex.getCode());
    }

    @Test
    void verifyCodeCorrectoEmiteTokenDeClienteYMarcaUsado() {
        User user = customer();
        givenUserExists(user);
        when(userRepo.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(otpRepo.save(any(AuthOtpCode.class))).thenAnswer(inv -> inv.getArgument(0));
        String code = requestAndCaptureCode();
        ArgumentCaptor<AuthOtpCode> saved = ArgumentCaptor.forClass(AuthOtpCode.class);
        verify(otpRepo, atLeastOnce()).save(saved.capture());
        AuthOtpCode otp = saved.getAllValues().get(saved.getAllValues().size() - 1);
        when(otpRepo.findTopByUserIdAndUsedFalseOrderByCreatedAtDesc(user.getId()))
                .thenReturn(Optional.of(otp));

        AuthResponse res = service.verifyCode(new VerifyCodeRequest(EMAIL, code));

        assertTrue(res.user().publicId() != null);
        assertEquals("CUSTOMER", res.user().role());
        AuthUser parsed = jwt.parse(res.token()).orElseThrow();
        assertEquals(user.getPublicId(), parsed.publicId());
        assertEquals(Role.CUSTOMER, parsed.role());
        assertTrue(otp.isUsed());
        assertEquals(1, otp.getAttempts());
    }

    @Test
    void verifyCodeIncorrectoDevuelve400YCuentaIntentos() {
        User user = customer();
        givenUserExists(user);
        when(otpRepo.save(any(AuthOtpCode.class))).thenAnswer(inv -> inv.getArgument(0));
        String code = requestAndCaptureCode();
        ArgumentCaptor<AuthOtpCode> saved = ArgumentCaptor.forClass(AuthOtpCode.class);
        verify(otpRepo, atLeastOnce()).save(saved.capture());
        AuthOtpCode otp = saved.getAllValues().get(saved.getAllValues().size() - 1);
        when(otpRepo.findTopByUserIdAndUsedFalseOrderByCreatedAtDesc(user.getId()))
                .thenReturn(Optional.of(otp));
        String wrong = code.equals("000000") ? "111111" : "000000";

        ApiException ex = assertThrows(ApiException.class,
                () -> service.verifyCode(new VerifyCodeRequest(EMAIL, wrong)));

        assertEquals(400, ex.getStatus());
        assertEquals("INVALID_OTP", ex.getCode());
        assertEquals(1, otp.getAttempts());
        assertTrue(!otp.isUsed());
    }

    @Test
    void verifyCodeSeBloqueaTras5IntentosInclusoConElCodigoCorrecto() {
        User user = customer();
        givenUserExists(user);
        when(otpRepo.save(any(AuthOtpCode.class))).thenAnswer(inv -> inv.getArgument(0));
        String code = requestAndCaptureCode();
        ArgumentCaptor<AuthOtpCode> saved = ArgumentCaptor.forClass(AuthOtpCode.class);
        verify(otpRepo, atLeastOnce()).save(saved.capture());
        AuthOtpCode otp = saved.getAllValues().get(saved.getAllValues().size() - 1);
        when(otpRepo.findTopByUserIdAndUsedFalseOrderByCreatedAtDesc(user.getId()))
                .thenReturn(Optional.of(otp));
        String wrong = code.equals("000000") ? "111111" : "000000";

        for (int i = 0; i < 5; i++) {
            assertThrows(ApiException.class,
                    () -> service.verifyCode(new VerifyCodeRequest(EMAIL, wrong)));
        }

        ApiException ex = assertThrows(ApiException.class,
                () -> service.verifyCode(new VerifyCodeRequest(EMAIL, code)));
        assertEquals(400, ex.getStatus());
        assertEquals("INVALID_OTP", ex.getCode());
    }

    @Test
    void verifyCodeExpiradoDevuelveInvalidOtp() {
        User user = customer();
        givenUserExists(user);
        when(otpRepo.save(any(AuthOtpCode.class))).thenAnswer(inv -> inv.getArgument(0));
        String code = requestAndCaptureCode();
        ArgumentCaptor<AuthOtpCode> saved = ArgumentCaptor.forClass(AuthOtpCode.class);
        verify(otpRepo, atLeastOnce()).save(saved.capture());
        AuthOtpCode otp = saved.getAllValues().get(saved.getAllValues().size() - 1);
        when(otpRepo.findTopByUserIdAndUsedFalseOrderByCreatedAtDesc(user.getId()))
                .thenReturn(Optional.of(otp));
        clock.advance(Duration.ofMinutes(10));

        ApiException ex = assertThrows(ApiException.class,
                () -> service.verifyCode(new VerifyCodeRequest(EMAIL, code)));

        assertEquals(400, ex.getStatus());
        assertEquals("INVALID_OTP", ex.getCode());
        assertTrue(otp.isUsed());
    }

    @Test
    void verifyCodeDeCorreoInexistenteDevuelveInvalidOtp() {
        when(userRepo.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class,
                () -> service.verifyCode(new VerifyCodeRequest(EMAIL, "123456")));

        assertEquals(400, ex.getStatus());
        assertEquals("INVALID_OTP", ex.getCode());
    }

    @Test
    void verifyCodeSinCodigoPendienteDevuelveInvalidOtp() {
        User user = customer();
        when(userRepo.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(user));
        when(otpRepo.findTopByUserIdAndUsedFalseOrderByCreatedAtDesc(user.getId()))
                .thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class,
                () -> service.verifyCode(new VerifyCodeRequest(EMAIL, "123456")));

        assertEquals(400, ex.getStatus());
        assertEquals("INVALID_OTP", ex.getCode());
    }
}
