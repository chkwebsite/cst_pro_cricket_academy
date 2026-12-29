-- ============================================================================
-- CST Sports MIS — Shop Checkout, Payment Verification & Delivery Estimate
-- Safe Idempotent Migration Script (MySQL 5.7 / 8.0 compatible)
-- ============================================================================

-- 1. Expand cst_orders payment_method & payment_status and add verification/delivery columns
ALTER TABLE cst_orders
  MODIFY COLUMN payment_method VARCHAR(40) NOT NULL DEFAULT 'PAY_AT_BRANCH',
  MODIFY COLUMN payment_status VARCHAR(40) NOT NULL DEFAULT 'PENDING';

-- Add missing columns safely (run via migration script or check INFORMATION_SCHEMA)
SET @db := DATABASE();

-- cst_orders.transaction_reference
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'transaction_reference') = 0,
  'ALTER TABLE cst_orders ADD COLUMN transaction_reference VARCHAR(120) DEFAULT NULL AFTER payment_status',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.qr_code_id
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'qr_code_id') = 0,
  'ALTER TABLE cst_orders ADD COLUMN qr_code_id INT DEFAULT NULL AFTER transaction_reference',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.payment_verified_by
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'payment_verified_by') = 0,
  'ALTER TABLE cst_orders ADD COLUMN payment_verified_by INT DEFAULT NULL AFTER qr_code_id',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.payment_verified_at
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'payment_verified_at') = 0,
  'ALTER TABLE cst_orders ADD COLUMN payment_verified_at DATETIME DEFAULT NULL AFTER payment_verified_by',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.rejection_reason
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'rejection_reason') = 0,
  'ALTER TABLE cst_orders ADD COLUMN rejection_reason TEXT DEFAULT NULL AFTER payment_verified_at',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.estimated_delivery_date
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'estimated_delivery_date') = 0,
  'ALTER TABLE cst_orders ADD COLUMN estimated_delivery_date DATE DEFAULT NULL AFTER notes',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.estimated_delivery_min_date
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'estimated_delivery_min_date') = 0,
  'ALTER TABLE cst_orders ADD COLUMN estimated_delivery_min_date DATE DEFAULT NULL AFTER estimated_delivery_date',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.estimated_delivery_max_date
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'estimated_delivery_max_date') = 0,
  'ALTER TABLE cst_orders ADD COLUMN estimated_delivery_max_date DATE DEFAULT NULL AFTER estimated_delivery_min_date',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.estimated_delivery_label
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'estimated_delivery_label') = 0,
  'ALTER TABLE cst_orders ADD COLUMN estimated_delivery_label VARCHAR(150) DEFAULT NULL AFTER estimated_delivery_max_date',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.cancelled_at
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'cancelled_at') = 0,
  'ALTER TABLE cst_orders ADD COLUMN cancelled_at DATETIME DEFAULT NULL AFTER estimated_delivery_label',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- cst_orders.delivered_at
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_orders' AND COLUMN_NAME = 'delivered_at') = 0,
  'ALTER TABLE cst_orders ADD COLUMN delivered_at DATETIME DEFAULT NULL AFTER cancelled_at',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Expand cst_order_payments columns
ALTER TABLE cst_order_payments
  MODIFY COLUMN payment_method VARCHAR(40) NOT NULL,
  MODIFY COLUMN payment_status VARCHAR(40) NOT NULL DEFAULT 'PENDING';

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_order_payments' AND COLUMN_NAME = 'utr_number') = 0,
  'ALTER TABLE cst_order_payments ADD COLUMN utr_number VARCHAR(120) DEFAULT NULL AFTER transaction_no',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_order_payments' AND COLUMN_NAME = 'qr_code_id') = 0,
  'ALTER TABLE cst_order_payments ADD COLUMN qr_code_id INT DEFAULT NULL AFTER utr_number',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_order_payments' AND COLUMN_NAME = 'payment_verified_by') = 0,
  'ALTER TABLE cst_order_payments ADD COLUMN payment_verified_by INT DEFAULT NULL AFTER qr_code_id',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_order_payments' AND COLUMN_NAME = 'payment_verified_at') = 0,
  'ALTER TABLE cst_order_payments ADD COLUMN payment_verified_at DATETIME DEFAULT NULL AFTER payment_verified_by',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_order_payments' AND COLUMN_NAME = 'rejection_reason') = 0,
  'ALTER TABLE cst_order_payments ADD COLUMN rejection_reason TEXT DEFAULT NULL AFTER payment_verified_at',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Variant/Size columns on cst_order_items, cst_cart_items, cst_products
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_order_items' AND COLUMN_NAME = 'selected_size') = 0,
  'ALTER TABLE cst_order_items ADD COLUMN selected_size VARCHAR(50) DEFAULT NULL AFTER product_code',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_order_items' AND COLUMN_NAME = 'selected_variant') = 0,
  'ALTER TABLE cst_order_items ADD COLUMN selected_variant VARCHAR(100) DEFAULT NULL AFTER selected_size',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_cart_items' AND COLUMN_NAME = 'selected_size') = 0,
  'ALTER TABLE cst_cart_items ADD COLUMN selected_size VARCHAR(50) DEFAULT NULL AFTER quantity',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_cart_items' AND COLUMN_NAME = 'selected_variant') = 0,
  'ALTER TABLE cst_cart_items ADD COLUMN selected_variant VARCHAR(100) DEFAULT NULL AFTER selected_size',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_products' AND COLUMN_NAME = 'available_sizes') = 0,
  'ALTER TABLE cst_products ADD COLUMN available_sizes VARCHAR(255) DEFAULT NULL AFTER tax_percent',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_products' AND COLUMN_NAME = 'available_colors') = 0,
  'ALTER TABLE cst_products ADD COLUMN available_colors VARCHAR(255) DEFAULT NULL AFTER available_sizes',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Public user address support (optional profile address for public shoppers)
SET @sql := (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_public_users' AND COLUMN_NAME = 'address') = 0,
  'ALTER TABLE cst_public_users ADD COLUMN address TEXT DEFAULT NULL AFTER phone',
  'SELECT 1'
));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Academy Holidays table for 3-5 working-day delivery calculation
CREATE TABLE IF NOT EXISTS cst_academy_holidays (
  id INT NOT NULL AUTO_INCREMENT,
  academy_id INT DEFAULT NULL,
  holiday_date DATE NOT NULL,
  title VARCHAR(150) NOT NULL,
  status TINYINT NOT NULL DEFAULT 1,
  is_deleted TINYINT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_academy_holiday (academy_id, holiday_date),
  KEY idx_holiday_date (holiday_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
