-- Migration: Shared Global Product Stock Pool & Monthly Stock/Sales Ledger
-- Date: 2026-12-30
-- Purpose:
--   1. Maintain a single shared global stock quantity per product (not multiplied per branch).
--   2. Track monthly stock additions (+50 today, +20 later) and order sales/returns in cst_product_stock_ledger.
--   3. Register "Stock & Sales Ledger" (/next_panel/product-stock-ledger) under Product Master for Super Admin.

SET @db_name = DATABASE();

-- 1. Add shared stock columns to cst_products
SET @sql = IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'cst_products' AND COLUMN_NAME = 'stock_quantity') = 0,
  'ALTER TABLE `cst_products` ADD COLUMN `stock_quantity` INT NOT NULL DEFAULT 0 AFTER `tax_percent`',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql = IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'cst_products' AND COLUMN_NAME = 'reserved_quantity') = 0,
  'ALTER TABLE `cst_products` ADD COLUMN `reserved_quantity` INT NOT NULL DEFAULT 0 AFTER `stock_quantity`',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql = IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'cst_products' AND COLUMN_NAME = 'low_stock_alert') = 0,
  'ALTER TABLE `cst_products` ADD COLUMN `low_stock_alert` INT NOT NULL DEFAULT 5 AFTER `reserved_quantity`',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Backfill cst_products.stock_quantity using MAX(cst_product_stock.quantity) (not SUM across branches)
UPDATE `cst_products` p
SET
  p.`stock_quantity` = COALESCE(
    (SELECT MAX(s.`quantity`) FROM `cst_product_stock` s WHERE s.`product_id` = p.`id`),
    p.`stock_quantity`,
    0
  ),
  p.`low_stock_alert` = COALESCE(
    (SELECT MAX(s.`low_stock_alert`) FROM `cst_product_stock` s WHERE s.`product_id` = p.`id`),
    p.`low_stock_alert`,
    5
  )
WHERE p.`is_deleted` = 0;

-- 3. Create cst_product_stock_ledger for monthly restock + sales tracking
CREATE TABLE IF NOT EXISTS `cst_product_stock_ledger` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `product_id` INT NOT NULL,
  `entry_type` ENUM('INITIAL', 'ADD_STOCK', 'ADJUSTMENT', 'SALE', 'CANCEL_RESTORE') NOT NULL,
  `quantity_change` INT NOT NULL,
  `previous_quantity` INT NOT NULL DEFAULT 0,
  `balance_after` INT NOT NULL DEFAULT 0,
  `low_stock_alert` INT DEFAULT NULL,
  `stock_month` VARCHAR(7) NOT NULL,
  `academy_id` INT DEFAULT NULL,
  `branch_id` INT DEFAULT NULL,
  `order_id` INT DEFAULT NULL,
  `order_no` VARCHAR(60) DEFAULT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_by` INT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ledger_product_month` (`product_id`, `stock_month`),
  KEY `idx_ledger_academy` (`academy_id`),
  KEY `idx_ledger_branch` (`branch_id`),
  KEY `idx_ledger_order` (`order_id`),
  KEY `idx_ledger_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Seed initial ledger entry for any existing product that already has stock > 0 and no ledger rows
INSERT INTO `cst_product_stock_ledger` (
  `product_id`, `entry_type`, `quantity_change`, `previous_quantity`, `balance_after`,
  `low_stock_alert`, `stock_month`, `notes`, `created_by`
)
SELECT
  p.`id`,
  'INITIAL',
  p.`stock_quantity`,
  0,
  p.`stock_quantity`,
  p.`low_stock_alert`,
  DATE_FORMAT(COALESCE(p.`updated_at`, NOW()), '%Y-%m'),
  'Initial shared global stock balance',
  p.`updated_by`
FROM `cst_products` p
WHERE p.`is_deleted` = 0
  AND p.`stock_quantity` > 0
  AND NOT EXISTS (
    SELECT 1 FROM `cst_product_stock_ledger` l WHERE l.`product_id` = p.`id`
  );

-- 5. Seed Sidebar Menu item: Stock & Sales Ledger under Product Master
INSERT INTO `cst_menu` (
  `parent_id`, `menu_key`, `menu_name`, `menu_title`, `menu_icon`, `menu_url`,
  `menu_type`, `menu_order`, `is_sidebar`, `is_active`, `status`, `is_deleted`
)
SELECT
  pm.`id`,
  'product-stock-ledger',
  'Stock & Sales Ledger',
  'Stock & Sales Ledger',
  'bar-chart-3',
  '/next_panel/product-stock-ledger',
  'link',
  5,
  1,
  1,
  1,
  0
FROM (
  SELECT `id` FROM `cst_menu`
  WHERE `menu_key` IN ('Product_Master', 'store-management') AND `is_deleted` = 0
  ORDER BY FIELD(`menu_key`, 'Product_Master', 'store-management')
  LIMIT 1
) pm
WHERE NOT EXISTS (
  SELECT 1 FROM `cst_menu`
  WHERE `menu_key` = 'product-stock-ledger' OR `menu_url` = '/next_panel/product-stock-ledger'
);

INSERT IGNORE INTO `cst_menu_permissions` (`menu_id`, `permission_id`)
SELECT m.`id`, perm.`id`
FROM `cst_menu` m
CROSS JOIN `cst_permissions` perm
WHERE m.`menu_url` = '/next_panel/product-stock-ledger' AND perm.`status` = 1;
