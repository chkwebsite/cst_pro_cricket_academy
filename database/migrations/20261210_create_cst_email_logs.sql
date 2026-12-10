-- Migration: Create cst_email_logs table for centralized email history & error auditing
-- Date: 2026-12-10

CREATE TABLE IF NOT EXISTS `cst_email_logs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `academy_id` INT DEFAULT NULL,
  `user_id` INT DEFAULT NULL,
  `recipient` VARCHAR(500) NOT NULL,
  `cc_recipients` VARCHAR(500) DEFAULT NULL,
  `bcc_recipients` VARCHAR(500) DEFAULT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `email_type` VARCHAR(80) NOT NULL DEFAULT 'custom',
  `status` ENUM('pending', 'sent', 'failed') NOT NULL DEFAULT 'pending',
  `message_id` VARCHAR(255) DEFAULT NULL,
  `provider` VARCHAR(50) NOT NULL DEFAULT 'gmail_smtp',
  `error_details` TEXT DEFAULT NULL,
  `meta_json` JSON DEFAULT NULL,
  `sent_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_email_logs_academy` (`academy_id`),
  KEY `idx_email_logs_user` (`user_id`),
  KEY `idx_email_logs_type_status` (`email_type`, `status`),
  KEY `idx_email_logs_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
