package com.caretto.app.admin;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.UUID;

/**
 * Cliente embebido en AdminOrderSummary (schema CustomerRef).
 */
public record AdminCustomerRef(
        @JsonProperty("public_id") UUID publicId,
        String email
) {
}
