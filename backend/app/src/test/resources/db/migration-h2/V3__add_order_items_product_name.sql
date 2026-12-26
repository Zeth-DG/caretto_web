-- Copia H2 de V3 (solo tests).
ALTER TABLE order_items
  ADD COLUMN product_name VARCHAR(150) NOT NULL DEFAULT '';
