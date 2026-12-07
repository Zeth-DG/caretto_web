package com.caretto.app.menu;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Table(name = "daily_menu_items")
@Getter
@Setter
@NoArgsConstructor
public class DailyMenuItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "menu_day_id", nullable = false)
    private MenuDay menuDay;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(name = "stock_limit", nullable = false)
    private Integer stockLimit = 0;

    @Column(name = "price_override", precision = 10, scale = 2)
    private BigDecimal priceOverride;
}
