-- Copia H2 de V4 (solo tests). Mismos datos demo, sin ON CONFLICT
-- (la BD de test siempre arranca vacia).

INSERT INTO users (public_id, email, password_hash, rol)
VALUES (
    gen_random_uuid(),
    'admin@caretto.com',
    '$2a$10$Km3RFyyG6mGcBu7vEr15rOF5HpoNWV9ucG9vmYUwfwEOycuf6NF0.',
    'ADMIN'
);

INSERT INTO products (name, description, base_price, is_active)
VALUES
    ('Croissant de chocolate',    'Croissant de mantequilla relleno de chocolate', 35.00, TRUE),
    ('Nido de manzana con queso', 'Nido de hojaldre con manzana y queso crema',    48.00, TRUE),
    ('Tarta de frambuesa',        'Tarta de frambuesa con crema pastelera',        55.00, TRUE),
    ('Tarta de uva',              'Tarta de uva fresca sobre crema',               55.00, TRUE);

INSERT INTO menu_days (menu_date, is_published)
VALUES ((now() AT TIME ZONE 'America/Mexico_City')::date, TRUE);

INSERT INTO daily_menu_items (menu_day_id, product_id, stock_limit)
SELECT md.id, p.id, 20
FROM menu_days md
JOIN products p ON p.name IN (
    'Croissant de chocolate',
    'Nido de manzana con queso',
    'Tarta de frambuesa',
    'Tarta de uva'
)
WHERE md.menu_date = (now() AT TIME ZONE 'America/Mexico_City')::date;

INSERT INTO pickup_slots (slot_date, slot_time, max_capacity)
VALUES
    ((now() AT TIME ZONE 'America/Mexico_City')::date,     CAST('12:00:00' AS TIME), 10),
    ((now() AT TIME ZONE 'America/Mexico_City')::date,     CAST('14:00:00' AS TIME), 10),
    ((now() AT TIME ZONE 'America/Mexico_City')::date + 1, CAST('12:00:00' AS TIME), 10),
    ((now() AT TIME ZONE 'America/Mexico_City')::date + 1, CAST('14:00:00' AS TIME), 10);
