package com.caretto.app.orders;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderRepository extends JpaRepository<Order, Long> {
    List<Order> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<Order> findByPublicId(UUID publicId);
    List<Order> findByStatusOrderByCreatedAtAsc(OrderStatus status);
}
