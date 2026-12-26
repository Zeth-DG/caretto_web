package com.caretto.app.email;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Mock de desarrollo: no envia correo. En dev (app.email.log-code=true) el
 * codigo se imprime en consola para poder probar el flujo OTP sin proveedor.
 * En prod este bean ni siquiera se crea (EMAIL_PROVIDER=resend).
 */
@Service
@ConditionalOnProperty(name = "app.email.provider", havingValue = "mock", matchIfMissing = true)
public class LoggingEmailService implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(LoggingEmailService.class);

    private final boolean logCode;

    public LoggingEmailService(@Value("${app.email.log-code:false}") boolean logCode) {
        this.logCode = logCode;
    }

    @Override
    public void sendOtpCode(String toEmail, String code) {
        if (logCode) {
            log.info("[email mock] Codigo OTP para {}: {}", toEmail, code);
        } else {
            log.info("[email mock] Codigo OTP generado para {} (no se registra el codigo)", toEmail);
        }
    }
}
