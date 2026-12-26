package com.caretto.app.email;

import com.caretto.app.common.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

/**
 * Proveedor real via API HTTP de Resend (https://resend.com).
 * Config: EMAIL_PROVIDER=resend, EMAIL_API_KEY, EMAIL_FROM.
 */
@Service
@ConditionalOnProperty(name = "app.email.provider", havingValue = "resend")
public class ResendEmailService implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(ResendEmailService.class);

    private final RestClient client = RestClient.create("https://api.resend.com");
    private final String apiKey;
    private final String from;

    public ResendEmailService(@Value("${app.email.resend.api-key:}") String apiKey,
                              @Value("${app.email.resend.from:}") String from) {
        this.apiKey = apiKey;
        this.from = from;
    }

    @Override
    public void sendOtpCode(String toEmail, String code) {
        if (apiKey.isBlank() || from.isBlank()) {
            log.error("EMAIL_PROVIDER=resend sin EMAIL_API_KEY/EMAIL_FROM configurados");
            throw new ApiException("INTERNAL_ERROR", "No se pudo enviar el correo.", 500);
        }
        try {
            client.post()
                    .uri("/emails")
                    .header("Authorization", "Bearer " + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "from", from,
                            "to", List.of(toEmail),
                            "subject", "Tu codigo de verificacion de Caretto",
                            "text", "Tu codigo es " + code
                                    + ". Expira en 10 minutos. Si no lo solicitaste, ignora este correo."))
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception e) {
            // Nunca loguear el codigo ni la respuesta con datos sensibles.
            log.error("Fallo al enviar OTP por Resend: {}", e.getClass().getSimpleName());
            throw new ApiException("INTERNAL_ERROR", "No se pudo enviar el correo.", 500);
        }
    }
}
