package com.caretto.app.auth;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * Codigo OTP de un solo uso para login de cliente.
 *
 * `codeHash` guarda el hash BCrypt del codigo (nunca el codigo en claro;
 * la columna se sigue llamando `code` en BD por compatibilidad con V1 y se
 * amplio a VARCHAR(255) en V7).
 */
@Entity
@Table(name = "auth_otp_codes")
@Getter
@Setter
@NoArgsConstructor
public class AuthOtpCode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "code", nullable = false, length = 255)
    private String codeHash;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "is_used", nullable = false)
    private boolean used = false;

    @Column(nullable = false)
    private int attempts = 0;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }
}
