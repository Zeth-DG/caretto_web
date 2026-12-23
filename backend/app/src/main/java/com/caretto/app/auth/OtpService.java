package com.caretto.app.auth;

import com.caretto.app.common.ApiException;
import com.caretto.app.common.MessageResponse;
import com.caretto.app.email.EmailService;
import com.caretto.app.security.JwtService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Locale;

/**
 * OTP de cliente (passwordless):
 * - request-code: respuesta generica exista o no la cuenta; el usuario
 *   CUSTOMER se crea la primera vez. Codigo de 6 digitos hasheado con BCrypt,
 *   TTL 10 min, un solo uso, intentos max 5, cooldown 60 s y max 5 cada 15 min.
 * - verify-code: valida ultimo OTP sin usar; si es correcto emite JWT.
 */
@Service
public class OtpService {

    private static final Duration OTP_TTL = Duration.ofMinutes(10);
    private static final int MAX_ATTEMPTS = 5;
    private static final Duration REQUEST_COOLDOWN = Duration.ofSeconds(60);
    private static final int MAX_REQUESTS = 5;
    private static final Duration REQUEST_WINDOW = Duration.ofMinutes(15);
    private static final String GENERIC_MESSAGE =
            "Si el correo est\u00e1 registrado, recibir\u00e1s un c\u00f3digo.";
    private static final String INVALID_OTP_MESSAGE =
            "El c\u00f3digo no es v\u00e1lido o expir\u00f3.";

    private final UserRepository userRepo;
    private final AuthOtpCodeRepository otpRepo;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final JwtService jwtService;
    private final RateLimiter rateLimiter;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public OtpService(UserRepository userRepo,
                      AuthOtpCodeRepository otpRepo,
                      PasswordEncoder passwordEncoder,
                      EmailService emailService,
                      JwtService jwtService,
                      RateLimiter rateLimiter,
                      Clock clock) {
        this.userRepo = userRepo;
        this.otpRepo = otpRepo;
        this.passwordEncoder = passwordEncoder;
        this.emailService = emailService;
        this.jwtService = jwtService;
        this.rateLimiter = rateLimiter;
        this.clock = clock;
    }

    @Transactional(rollbackFor = Exception.class)
    public MessageResponse requestCode(String rawEmail) {
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);

        boolean cooldownOk = rateLimiter.tryAcquire("otp-cooldown:" + email, 1, REQUEST_COOLDOWN);
        boolean windowOk = rateLimiter.tryAcquire("otp-window:" + email, MAX_REQUESTS, REQUEST_WINDOW);
        if (!cooldownOk || !windowOk) {
            throw new ApiException("RATE_LIMITED", "Demasiadas solicitudes. Espera un momento.", 429);
        }

        User user = userRepo.findByEmailIgnoreCase(email).orElseGet(() -> {
            User created = new User();
            created.setEmail(email);
            created.setRol(Role.CUSTOMER);
            return userRepo.save(created);
        });

        // Un codigo nuevo invalida los anteriores sin usar.
        List<AuthOtpCode> previous = otpRepo.findByUserIdAndUsedFalse(user.getId());
        if (!previous.isEmpty()) {
            previous.forEach(otp -> otp.setUsed(true));
            otpRepo.saveAll(previous);
        }

        String code = String.format("%06d", random.nextInt(1_000_000));
        AuthOtpCode otp = new AuthOtpCode();
        otp.setUser(user);
        otp.setCodeHash(passwordEncoder.encode(code));
        otp.setExpiresAt(clock.instant().plus(OTP_TTL));
        otp.setUsed(false);
        otp.setAttempts(0);
        otp.setCreatedAt(clock.instant());
        otpRepo.save(otp);

        try {
            emailService.sendOtpCode(email, code);
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw new ApiException("INTERNAL_ERROR", "No se pudo enviar el correo.", 500);
        }

        return new MessageResponse(GENERIC_MESSAGE);
    }

    /**
     * noRollbackFor esta ApiException: cuando el codigo es incorrecto se
     * guarda el intento fallido antes de responder 400; sin esto el throw
     * haria rollback y los intentos nunca subirian.
     */
    @Transactional(noRollbackFor = ApiException.class)
    public AuthResponse verifyCode(VerifyCodeRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);

        User user = userRepo.findByEmailIgnoreCase(email).orElse(null);
        if (user == null) {
            throw invalidOtp();
        }

        AuthOtpCode otp = otpRepo
                .findTopByUserIdAndUsedFalseOrderByCreatedAtDesc(user.getId())
                .orElseThrow(this::invalidOtp);

        if (otp.getAttempts() >= MAX_ATTEMPTS) {
            throw invalidOtp();
        }

        if (!clock.instant().isBefore(otp.getExpiresAt())) {
            otp.setUsed(true);
            otpRepo.save(otp);
            throw invalidOtp();
        }

        otp.setAttempts(otp.getAttempts() + 1);

        if (!passwordEncoder.matches(request.code(), otp.getCodeHash())) {
            otpRepo.save(otp);
            throw invalidOtp();
        }

        otp.setUsed(true);
        otpRepo.save(otp);

        return new AuthResponse(jwtService.issue(user), UserDto.from(user));
    }

    private ApiException invalidOtp() {
        return new ApiException("INVALID_OTP", INVALID_OTP_MESSAGE, 400);
    }
}
