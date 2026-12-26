package com.caretto.app.auth;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AuthOtpCodeRepository extends JpaRepository<AuthOtpCode, Long> {

    Optional<AuthOtpCode> findTopByUserIdAndUsedFalseOrderByCreatedAtDesc(Long userId);

    List<AuthOtpCode> findByUserIdAndUsedFalse(Long userId);
}
