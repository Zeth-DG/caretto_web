--V1__init.sql 
-- -----------------------------------------------------
-- Schema mydb
-- -----------------------------------------------------
CREATE SCHEMA IF NOT EXISTS `mydb` DEFAULT CHARACTER SET utf8 ;
USE `mydb` ;

-- -----------------------------------------------------
-- Table `mydb`.`products`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `mydb`.`products` ;

CREATE TABLE IF NOT EXISTS `mydb`.`products` (
  `id` INT NOT NULL,
  `name` VARCHAR(150) NULL,
  `description` TEXT NULL,
  `base_price` DECIMAL NULL,
  `image_url` VARCHAR(512) NULL,
  `is_active` TINYINT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `mydb`.`users`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `mydb`.`users` ;

CREATE TABLE IF NOT EXISTS `mydb`.`users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `public_id` VARCHAR(45) NULL,
  `email` VARCHAR(255) NULL,
  `password_hash` VARCHAR(255) NULL,
  `rol` VARCHAR(20) NOT NULL,
  `created_at` TIMESTAMP NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE,
  UNIQUE INDEX `public_id_UNIQUE` (`public_id` ASC) VISIBLE,
  UNIQUE INDEX `email_UNIQUE` (`email` ASC) VISIBLE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `mydb`.`orders`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `mydb`.`orders` ;

CREATE TABLE IF NOT EXISTS `mydb`.`orders` (
  `id` INT NOT NULL,
  `public_id` INT NULL,
  `status` VARCHAR(30) NULL,
  `total` DOUBLE NULL,
  `created_at` TIMESTAMP NULL,
  `users_id` INT NOT NULL,
  PRIMARY KEY (`id`, `users_id`),
  UNIQUE INDEX `public_id_UNIQUE` (`public_id` ASC) VISIBLE,
  INDEX `fk_orders_users_idx` (`users_id` ASC) VISIBLE,
  CONSTRAINT `fk_orders_users`
    FOREIGN KEY (`users_id`)
    REFERENCES `mydb`.`users` (`id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `mydb`.`order_items`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `mydb`.`order_items` ;

CREATE TABLE IF NOT EXISTS `mydb`.`order_items` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `quantity` INT NULL,
  `unit_price` DECIMAL NULL,
  `subtotal` DECIMAL NULL,
  `products_id` INT NOT NULL,
  `orders_id` INT NOT NULL,
  `orders_users_id` INT NOT NULL,
  PRIMARY KEY (`id`, `products_id`, `orders_id`, `orders_users_id`),
  INDEX `fk_order_items_products1_idx` (`products_id` ASC) VISIBLE,
  INDEX `fk_order_items_orders1_idx` (`orders_id` ASC, `orders_users_id` ASC) VISIBLE,
  CONSTRAINT `fk_order_items_products1`
    FOREIGN KEY (`products_id`)
    REFERENCES `mydb`.`products` (`id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION,
  CONSTRAINT `fk_order_items_orders1`
    FOREIGN KEY (`orders_id` , `orders_users_id`)
    REFERENCES `mydb`.`orders` (`id` , `users_id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `mydb`.`pickup_slots`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `mydb`.`pickup_slots` ;

CREATE TABLE IF NOT EXISTS `mydb`.`pickup_slots` (
  `id` INT NOT NULL,
  `slot_date` DATE NULL,
  `slot_time` TIME NULL,
  `max_capacity` INT NULL,
  `current_orders` INT NULL,
  `is_blocked` TINYINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `mydb`.`menu_days`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `mydb`.`menu_days` ;

CREATE TABLE IF NOT EXISTS `mydb`.`menu_days` (
  `id` INT NOT NULL,
  `menu_date` DATE NULL,
  `is_published` TINYINT NULL,
  `` VARCHAR(45) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE,
  UNIQUE INDEX `menu_date_UNIQUE` (`menu_date` ASC) VISIBLE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `mydb`.`daily_menu_items`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `mydb`.`daily_menu_items` ;

CREATE TABLE IF NOT EXISTS `mydb`.`daily_menu_items` (
  `id` INT NOT NULL,
  `stock_limit` INT NULL,
  `price_override` DOUBLE NULL,
  `products_id` INT NOT NULL,
  `menu_days_id` INT NOT NULL,
  PRIMARY KEY (`id`, `products_id`, `menu_days_id`),
  INDEX `fk_daily_menu_items_products1_idx` (`products_id` ASC) VISIBLE,
  INDEX `fk_daily_menu_items_menu_days1_idx` (`menu_days_id` ASC) VISIBLE,
  CONSTRAINT `fk_daily_menu_items_products1`
    FOREIGN KEY (`products_id`)
    REFERENCES `mydb`.`products` (`id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION,
  CONSTRAINT `fk_daily_menu_items_menu_days1`
    FOREIGN KEY (`menu_days_id`)
    REFERENCES `mydb`.`menu_days` (`id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `mydb`.`auth_otp_codes`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `mydb`.`auth_otp_codes` ;

CREATE TABLE IF NOT EXISTS `mydb`.`auth_otp_codes` (
  `id` INT NOT NULL,
  `code` VARCHAR(6) NULL,
  `expires_at` TIMESTAMP NULL,
  `is_used` TINYINT NULL,
  `users_id` INT NOT NULL,
  PRIMARY KEY (`id`, `users_id`),
  INDEX `fk_auth_otp_codes_users1_idx` (`users_id` ASC) VISIBLE,
  CONSTRAINT `fk_auth_otp_codes_users1`
    FOREIGN KEY (`users_id`)
    REFERENCES `mydb`.`users` (`id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION)
ENGINE = InnoDB;


SET SQL_MODE=@OLD_SQL_MODE;
SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS;
SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS;
