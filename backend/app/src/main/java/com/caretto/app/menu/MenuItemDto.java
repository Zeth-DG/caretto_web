package com.caretto.app.menu;

public record MenuItemDto(
        Long id,
        Long productId,
        String name,
        String description,
        Integer priceCents,
        boolean available,
        String imageUrl
) {}