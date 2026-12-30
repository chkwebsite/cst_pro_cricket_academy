-- Migration: Global Super Admin Product Master
-- Date: 2026-12-30
-- Purpose: Only Super Admin manages Product Categories, Products, Product Images, and Inventory Catalog globally.
--          All active categories and products belong to the global catalog (academy_id = NULL, is_global = 1)
--          and are displayed across the Web Portal and Flutter App for all users/academies.

SET @db = DATABASE();

-- 1. Add global catalog & audit columns to cst_product_categories
SET @sql = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE `cst_product_categories` ADD COLUMN `is_global` TINYINT(1) NOT NULL DEFAULT 1 AFTER `academy_id`',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_product_categories' AND COLUMN_NAME = 'is_global'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE `cst_product_categories` ADD COLUMN `created_by` INT DEFAULT NULL AFTER `status`, ADD COLUMN `updated_by` INT DEFAULT NULL AFTER `created_by`',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_product_categories' AND COLUMN_NAME = 'created_by'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Add global catalog & audit columns to cst_products
SET @sql = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE `cst_products` ADD COLUMN `is_global` TINYINT(1) NOT NULL DEFAULT 1 AFTER `academy_id`',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_products' AND COLUMN_NAME = 'is_global'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE `cst_products` ADD COLUMN `created_by` INT DEFAULT NULL AFTER `status`, ADD COLUMN `updated_by` INT DEFAULT NULL AFTER `created_by`',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'cst_products' AND COLUMN_NAME = 'created_by'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Convert existing academy-scoped categories & products to Global Super Admin catalog
UPDATE `cst_product_categories`
SET `academy_id` = NULL, `is_global` = 1
WHERE `is_deleted` = 0;

UPDATE `cst_products`
SET `academy_id` = NULL, `is_global` = 1
WHERE `is_deleted` = 0;
