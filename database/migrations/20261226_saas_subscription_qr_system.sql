-- ==============================================================================
-- Migration: 20261226_saas_subscription_qr_system.sql
-- Description: SaaS QR Code Management & Payment Verification System
--   1. Create cst_saas_payment_qr with DB-enforced single active QR constraint
--   2. Create cst_saas_payment_qr_history for upload/activation audit trail
--   3. Safely alter cst_subscription_payments for payment modes, QR link & verification
--   4. Seed Super Admin sidebar menu item: SaaS Subscriptions -> QR Code Management
-- ==============================================================================

-- 1. Encrypted SaaS Payment QR Codes Table
CREATE TABLE IF NOT EXISTS `cst_saas_payment_qr` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `title` VARCHAR(150) NOT NULL,
    `account_name` VARCHAR(150) NULL,
    `upi_id` VARCHAR(150) NULL,
    `mime_type` VARCHAR(80) NOT NULL,
    `original_filename` VARCHAR(255) NULL,
    `file_size_bytes` INT UNSIGNED NOT NULL DEFAULT 0,
    `encrypted_image_data` LONGBLOB NOT NULL,
    `encryption_version` VARCHAR(40) NOT NULL DEFAULT 'aes-256-gcm-v1',
    `is_active` TINYINT(1) NOT NULL DEFAULT 0,
    `active_singleton` TINYINT(1) AS (IF(`is_active` = 1 AND `is_deleted` = 0, 1, NULL)) PERSISTENT,
    `created_by` INT NULL,
    `updated_by` INT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
    UNIQUE KEY `uk_single_active_saas_qr` (`active_singleton`),
    INDEX `idx_saas_qr_active_deleted` (`is_active`, `is_deleted`),
    INDEX `idx_saas_qr_created_at` (`created_at`),
    CONSTRAINT `fk_saas_qr_created_by` FOREIGN KEY (`created_by`) REFERENCES `cst_users` (`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_saas_qr_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `cst_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. QR Code Upload & Activation Audit History Table
CREATE TABLE IF NOT EXISTS `cst_saas_payment_qr_history` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `qr_code_id` INT NOT NULL,
    `action` VARCHAR(50) NOT NULL COMMENT 'uploaded, activated, deactivated, updated, replaced, deleted',
    `actor_id` INT NULL,
    `remarks` TEXT NULL,
    `metadata` LONGTEXT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_saas_qr_hist_qr` (`qr_code_id`),
    INDEX `idx_saas_qr_hist_created` (`created_at`),
    CONSTRAINT `fk_saas_qr_hist_qr` FOREIGN KEY (`qr_code_id`) REFERENCES `cst_saas_payment_qr` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_saas_qr_hist_actor` FOREIGN KEY (`actor_id`) REFERENCES `cst_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Safely upgrade cst_subscription_payments (preserving all existing records & FKs)
ALTER TABLE `cst_subscription_payments`
    MODIFY COLUMN `subscription_id` INT NULL,
    MODIFY COLUMN `payment_status` ENUM('pending', 'approved', 'rejected', 'success', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS `plan_id` INT NULL AFTER `subscription_id`,
    ADD COLUMN IF NOT EXISTS `request_type` VARCHAR(30) NOT NULL DEFAULT 'manual' AFTER `plan_id`,
    ADD COLUMN IF NOT EXISTS `payment_reference` VARCHAR(150) NULL AFTER `payment_mode`,
    ADD COLUMN IF NOT EXISTS `qr_code_id` INT NULL AFTER `payment_reference`,
    ADD COLUMN IF NOT EXISTS `verified_by` INT NULL AFTER `payment_status`,
    ADD COLUMN IF NOT EXISTS `verified_at` DATETIME NULL AFTER `verified_by`,
    ADD COLUMN IF NOT EXISTS `transaction_amount` DECIMAL(10, 2) NULL AFTER `amount`,
    ADD COLUMN IF NOT EXISTS `transaction_date` DATETIME NULL AFTER `payment_date`,
    ADD COLUMN IF NOT EXISTS `requested_by` INT NULL AFTER `verified_at`,
    ADD COLUMN IF NOT EXISTS `branch_id` INT NULL AFTER `requested_by`,
    ADD COLUMN IF NOT EXISTS `extension_days` INT NULL AFTER `branch_id`,
    ADD COLUMN IF NOT EXISTS `rejection_reason` TEXT NULL AFTER `remarks`;

-- Add supporting indexes on cst_subscription_payments (idempotent in MariaDB 10.5+)
ALTER TABLE `cst_subscription_payments`
    ADD INDEX IF NOT EXISTS `idx_sub_pay_qr_id` (`qr_code_id`),
    ADD INDEX IF NOT EXISTS `idx_sub_pay_plan_id` (`plan_id`),
    ADD INDEX IF NOT EXISTS `idx_sub_pay_verified_by` (`verified_by`);

-- Backfill transaction_amount / transaction_date cleanly where null without touching existing statuses
UPDATE `cst_subscription_payments`
SET
    `transaction_amount` = COALESCE(`transaction_amount`, `amount`),
    `transaction_date` = COALESCE(`transaction_date`, `payment_date`)
WHERE `transaction_amount` IS NULL OR `transaction_date` IS NULL;

-- Add foreign keys safely if not already present
SET @fk_qr_exists := (
    SELECT COUNT(*)
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cst_subscription_payments'
      AND CONSTRAINT_NAME = 'fk_sub_pay_qr_code'
);
SET @sql_fk_qr := IF(
    @fk_qr_exists = 0,
    'ALTER TABLE `cst_subscription_payments` ADD CONSTRAINT `fk_sub_pay_qr_code` FOREIGN KEY (`qr_code_id`) REFERENCES `cst_saas_payment_qr` (`id`) ON DELETE SET NULL',
    'SELECT 1'
);
PREPARE stmt_fk_qr FROM @sql_fk_qr;
EXECUTE stmt_fk_qr;
DEALLOCATE PREPARE stmt_fk_qr;

SET @fk_plan_exists := (
    SELECT COUNT(*)
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cst_subscription_payments'
      AND CONSTRAINT_NAME = 'fk_sub_pay_plan_id'
);
SET @sql_fk_plan := IF(
    @fk_plan_exists = 0,
    'ALTER TABLE `cst_subscription_payments` ADD CONSTRAINT `fk_sub_pay_plan_id` FOREIGN KEY (`plan_id`) REFERENCES `cst_subscription_plans` (`id`) ON DELETE SET NULL',
    'SELECT 1'
);
PREPARE stmt_fk_plan FROM @sql_fk_plan;
EXECUTE stmt_fk_plan;
DEALLOCATE PREPARE stmt_fk_plan;

-- 4. Seed Sidebar Menu Item: SaaS Subscriptions -> QR Code Management
INSERT INTO `cst_menu` (
    `parent_id`, `menu_key`, `menu_name`, `menu_title`, `menu_icon`, `menu_url`,
    `menu_type`, `menu_order`, `is_sidebar`, `is_active`, `status`, `is_deleted`
)
SELECT
    parent_row.`id`,
    'saas-qr-management',
    'QR Code Management',
    'QR Code Management',
    'qr-code',
    '/next_panel/saas-subscriptions/qr-management',
    'link',
    6,
    1,
    1,
    1,
    0
FROM (
    SELECT `id`
    FROM `cst_menu`
    WHERE `menu_key` = 'subscriptions' AND `is_deleted` = 0
    ORDER BY `id` ASC
    LIMIT 1
) AS parent_row
WHERE NOT EXISTS (
    SELECT 1 FROM `cst_menu`
    WHERE (`menu_key` = 'saas-qr-management' OR `menu_url` = '/next_panel/saas-subscriptions/qr-management')
      AND `is_deleted` = 0
);
