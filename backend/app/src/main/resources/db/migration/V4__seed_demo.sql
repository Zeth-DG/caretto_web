-- V4: datos demo para pruebas locales
-- Credenciales demo: admin@caretto.com / Admin123!
-- Las fechas se calculan en horario de Ciudad de Mexico (America/Mexico_City),
-- no con CURRENT_DATE, porque la sesion de PostgreSQL en Neon corre en UTC.

INSERT INTO users (public_id, email, password_hash, rol)
VALUES (
    gen_random_uuid(),
    'admin@caretto.com',
    '$2a$10$Km3RFyyG6mGcBu7vEr15rOF5HpoNWV9ucG9vmYUwfwEOycuf6NF0.',
    'ADMIN'
)
ON CONFLICT (email) DO NOTHING;

INSERT INTO products (name, description, base_price, is_active)
SELECT v.name, v.description, v.base_price, TRUE
FROM (VALUES
    ('Croissant de chocolate',       'Croissant de mantequilla relleno de chocolate', 35.00),
    ('Nido de manzana con queso',    'Nido de hojaldre con manzana y queso crema',    48.00),
    ('Tarta de frambuesa',           'Tarta de frambuesa con crema pastelera',        55.00),
    ('Tarta de uva',                 'Tarta de uva fresca sobre crema',               55.00)
) AS v(name, description, base_price)
WHERE NOT EXISTS (
    SELECT 1 FROM products p WHERE p.name = v.name
);

INSERT INTO menu_days (menu_date, is_published)
VALUES ((now() AT TIME ZONE 'America/Mexico_City')::date, TRUE)
ON CONFLICT (menu_date) DO UPDATE SET is_published = TRUE;

INSERT INTO daily_menu_items (menu_day_id, product_id, stock_limit)
SELECT md.id, p.id, 20
FROM menu_days md
JOIN products p ON p.name IN (
    'Croissant de chocolate',
    'Nido de manzana con queso',
    'Tarta de frambuesa',
    'Tarta de uva'
)
WHERE md.menu_date = (now() AT TIME ZONE 'America/Mexico_City')::date
ON CONFLICT (menu_day_id, product_id) DO NOTHING;

INSERT INTO pickup_slots (slot_date, slot_time, max_capacity)
VALUES
    ((now() AT TIME ZONE 'America/Mexico_City')::date,     TIME '12:00', 10),
    ((now() AT TIME ZONE 'America/Mexico_City')::date,     TIME '14:00', 10),
    ((now() AT TIME ZONE 'America/Mexico_City')::date + 1, TIME '12:00', 10),
    ((now() AT TIME ZONE 'America/Mexico_City')::date + 1, TIME '14:00', 10)
ON CONFLICT (slot_date, slot_time) DO NOTHING;
