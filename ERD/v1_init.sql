--V1__init.sql 
-- -----------------------------------------------------
-- 1. Tabla 
-- -----------------------------------------------------
CREATE SCHEMA IF NOT EXISTS `mydb` DEFAULT CHARACTER SET utf8 ;
USE `mydb` ;

-- -----------------------------------------------------
-- Table products
-- -----------------------------------------------------
CREATE TABLE products (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  base_price NUMERIC(10,2) NOT NULL,
  image_url VARCHAR(512),
  attributes JSONB, 
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
);


-- -----------------------------------------------------
-- Table users
-- -----------------------------------------------------
CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255),
  rol VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER',
  preferences JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);


-- -----------------------------------------------------
-- Table orders
-- -----------------------------------------------------
CREATE TABLE orders (
  id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL UNIQUE,
  user_id BIGINT NOT NULL,
  slot_id BIGINT NOT NULL, 
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  total NUMERIC(10,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_order_user
  FOREIGN KEY (user_id)
  REFERENCES user(id)
  ON DELETE RESTRICT,
  CONSTRAINT fk_order_slot
  FOREIGN KEY (slot_id)
  REFERENCES pickup_slots(id)
  ON DELETE RESTRICT  
);


-- -----------------------------------------------------
-- Table order_items
-- -----------------------------------------------------
CREATE TABLE order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10,2) NOT NULL,
  subtotal NUMERIC(10,2) NOT NULL,
  CONSTRAINT fk_order_item_product
    FOREIGN KEY (products_id)
    REFERENCES products(id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_order_item_order
    FOREIGN KEY (order_id)
    REFERENCES order(id)
    ON DELETE CASCADE
);

-- -----------------------------------------------------
-- Table pickup_slots
-- -----------------------------------------------------
CREATE TABLE pickup_slots (
  id BIGSERIAL PRIMARY KEY,
  slot_date DATE NOT NULL,
  slot_time TIME NOT NULL,
  max_capacity INTEGER NOT NULL,
  current_orders INTEGER NOT NULL DEFAULT 0,
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT uq_slot_date_time UNIQUE (slot_date, slot_time)
);


-- -----------------------------------------------------
-- Table menu_days
-- -----------------------------------------------------
CREATE TABLE menu_days (
  id BIGSERIAL PRIMARY KEY,
  menu_date DATE NOT NULL UNIQUE,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- -----------------------------------------------------
-- Table daily_menu_items
-- -----------------------------------------------------
CREATE TABLE daily_menu_items (
  id BIGSERIAL PRIMARY KEY,
  menu_day_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL
  stock_limit INTEGER NOT NULL DEFAULT 0,
  price_override NUMERIC(10,2),
  CONSTRAINT fk_daily_menu_day 
  FOREIGN KEY (menu_day_id)
  REFERENCES menu_days(id) ON DELETE CASCADE, 
  CONSTRAINT fk_daily_menu_product 
  FOREIGN KEY (product_id)
  REFERENCES products(id) ON DELETE CASCADE,  
  CONSTRAINT uq_menu_day_product UNIQUE (menu_day_id, product_id)
);


-- -----------------------------------------------------
-- Table auth_otp_codes
-- -----------------------------------------------------
CREATE TABLE auth_otp_codes (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL, 
  code VARCHAR(6) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  is_used BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_otp_user
    FOREIGN KEY (user_id)
    REFERENCES users(id)
    ON DELETE CASCADE
  );

-- Índices adicionales para mejorar el rendimiento de las búsquedas
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_daily_menu_items_day ON daily_menu_items(menu_day_id);
CREATE INDEX idx_pickup_slots_date ON pickup_slots(slot_date);
CREATE INDEX idx_pickup_slots_date_blocked ON pickup_slots(slot_date, is_blocked);