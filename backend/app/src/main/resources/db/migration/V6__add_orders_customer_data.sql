-- V6: datos de contacto del cliente guardados en el pedido
-- Base: PostgreSQL (Neon)
--
-- Son un snapshot al momento de la compra (igual que order_items.product_name):
-- si el cliente cambia sus datos después, el pedido conserva los originales.
--
-- customer_email es el identificador temporal del cliente: mientras no exista
-- login de cliente (OTP, tarea de Vanya), POST /orders no recibe sesión y el
-- backend resuelve o crea el usuario a partir de ese correo.

ALTER TABLE orders ADD COLUMN customer_name  VARCHAR(120);
ALTER TABLE orders ADD COLUMN customer_phone VARCHAR(20);
ALTER TABLE orders ADD COLUMN customer_email VARCHAR(255);
