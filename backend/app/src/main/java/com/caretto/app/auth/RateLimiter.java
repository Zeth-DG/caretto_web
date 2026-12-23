package com.caretto.app.auth;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Rate limit basico en memoria (suficiente para un solo proceso demo).
 *
 * - tryAcquire: cuenta todos los intentos (OTP request-code).
 * - isLimited / recordFailure / reset: cuentan solo fallos (login admin).
 *
 * Si en el futuro hay varias instancias, mover el contador a BD/Redis.
 */
@Component
public class RateLimiter {

    private final Clock clock;
    private final Map<String, Deque<Instant>> events = new ConcurrentHashMap<>();

    public RateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Registra un intento si no se alcanzo el maximo en la ventana. */
    public synchronized boolean tryAcquire(String key, int max, Duration window) {
        Deque<Instant> hits = events.computeIfAbsent(key, k -> new ArrayDeque<>());
        prune(hits, window);
        if (hits.size() >= max) {
            return false;
        }
        hits.addLast(clock.instant());
        return true;
    }

    public synchronized boolean isLimited(String key, int max, Duration window) {
        Deque<Instant> hits = events.get(key);
        if (hits == null) return false;
        prune(hits, window);
        return hits.size() >= max;
    }

    public synchronized void recordFailure(String key) {
        events.computeIfAbsent(key, k -> new ArrayDeque<>()).addLast(clock.instant());
    }

    public synchronized void reset(String key) {
        events.remove(key);
    }

    private void prune(Deque<Instant> hits, Duration window) {
        Instant cutoff = clock.instant().minus(window);
        while (!hits.isEmpty() && hits.peekFirst().isBefore(cutoff)) {
            hits.removeFirst();
        }
    }
}
