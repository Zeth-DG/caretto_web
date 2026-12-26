package com.caretto.app.auth;

import com.caretto.app.common.ApiException;
import com.caretto.app.common.MessageResponse;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Endpoints de auth (docs/openapi.yaml -> Auth):
 *   POST /auth/customer/request-code
 *   POST /auth/customer/verify-code
 *   POST /auth/admin/login
 *   GET  /auth/me
 *   POST /auth/logout
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final OtpService otpService;

    public AuthController(AuthService authService, OtpService otpService) {
        this.authService = authService;
        this.otpService = otpService;
    }

    @PostMapping("/customer/request-code")
    public MessageResponse requestCode(@Valid @RequestBody EmailRequest request) {
        return otpService.requestCode(request.email());
    }

    @PostMapping("/customer/verify-code")
    public AuthResponse verifyCode(@Valid @RequestBody VerifyCodeRequest request) {
        return otpService.verifyCode(request);
    }

    @PostMapping("/admin/login")
    public AuthResponse adminLogin(@Valid @RequestBody AdminLoginRequest request) {
        return authService.login(request);
    }

    @GetMapping("/me")
    public UserDto me(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof AuthUser user)) {
            throw new ApiException("UNAUTHORIZED", "Token ausente o expirado.", 401);
        }
        return new UserDto(user.publicId(), user.email(), user.role().name());
    }

    @PostMapping("/logout")
    public MessageResponse logout() {
        return new MessageResponse("Sesi\u00f3n cerrada");
    }
}
