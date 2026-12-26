-- V3: snapshot del nombre del producto en el detalle del pedido
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS product_name VARCHAR(150) NOT NULL DEFAULT '';

-- Opcional cuando ya no existan filas viejas:
-- ALTER TABLE order_items ALTER COLUMN product_name DROP DEFAULT;
