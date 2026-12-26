-- ==============================================================================
-- Rollback Script: 20261226_saas_subscription_qr_system.rollback.sql
-- Safe rollback preserving existing subscription records and payment history
-- ==============================================================================

-- Remove QR Code Management menu item if seeded
DELETE FROM `cst_menu`
WHERE `menu_key` = 'saas-qr-management'
   OR `menu_url` = '/next_panel/saas-subscriptions/qr-management';

-- Drop newly added foreign keys on cst_subscription_payments
SET @fk_qr := (
    SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'cst_subscription_payments' AND CONSTRAINT_NAME = 'fk_sub_pay_qr_code'
);
SET @sql_drop_qr := IF(@fk_qr > 0, 'ALTER TABLE `cst_subscription_payments` DROP FOREIGN KEY `fk_sub_pay_qr_code`', 'SELECT 1');
PREPARE s1 FROM @sql_drop_qr; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @fk_pl := (
    SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'cst_subscription_payments' AND CONSTRAINT_NAME = 'fk_sub_pay_plan_id'
);
SET @sql_drop_pl := IF(@fk_pl > 0, 'ALTER TABLE `cst_subscription_payments` DROP FOREIGN KEY `fk_sub_pay_plan_id`', 'SELECT 1');
PREPARE s2 FROM @sql_drop_pl; EXECUTE s2; DEALLOCATE PREPARE s2;

-- Normalize approved/rejected statuses back before restoring previous ENUM (only if safe)
UPDATE `cst_subscription_payments` SET `payment_status` = 'success' WHERE `payment_status` = 'approved';
UPDATE `cst_subscription_payments` SET `payment_status` = 'failed' WHERE `payment_status` = 'rejected';

ALTER TABLE `cst_subscription_payments`
    DROP COLUMN IF EXISTS `rejection_reason`,
    DROP COLUMN IF EXISTS `extension_days`,
    DROP COLUMN IF EXISTS `branch_id`,
    DROP COLUMN IF EXISTS `requested_by`,
    DROP COLUMN IF EXISTS `transaction_date`,
    DROP COLUMN IF EXISTS `transaction_amount`,
    DROP COLUMN IF EXISTS `verified_at`,
    DROP COLUMN IF EXISTS `verified_by`,
    DROP COLUMN IF EXISTS `qr_code_id`,
    DROP COLUMN IF EXISTS `payment_reference`,
    DROP COLUMN IF EXISTS `request_type`,
    DROP COLUMN IF EXISTS `plan_id`,
    MODIFY COLUMN `payment_status` ENUM('pending', 'success', 'failed', 'refunded') NOT NULL DEFAULT 'pending';

DROP TABLE IF EXISTS `cst_saas_payment_qr_history`;
DROP TABLE IF EXISTS `cst_saas_payment_qr`;
