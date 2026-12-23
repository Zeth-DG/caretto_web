package com.caretto.app.email;

/**
 * Envio de correo transaccional. Implementaciones seleccionadas por
 * app.email.provider: mock (dev/test) o resend (prod).
 */
public interface EmailService {

    /**
     * Envia el codigo OTP al correo. No debe registrar el codigo en logs
     * salvo el mock explicito de desarrollo (app.email.log-code=true).
     */
    void sendOtpCode(String toEmail, String code);
}
