package com.caretto.app.auth;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AuthOtpCodeRepository extends JpaRepository<AuthOtpCode, Long> {
    Optional<AuthOtpCode> findTopByUserIdAndUsedFalseOrderByExpiresAtDesc(Long userId);
}
