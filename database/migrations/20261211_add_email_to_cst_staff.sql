-- Migration: Add nullable/active-unique email column to cst_staff and backfill linked user emails
-- Date: 2026-12-11

ALTER TABLE `cst_staff`
  ADD COLUMN IF NOT EXISTS `email` VARCHAR(191) DEFAULT NULL AFTER `last_name`,
  ADD COLUMN IF NOT EXISTS `active_email` VARCHAR(191)
    GENERATED ALWAYS AS (
      CASE
        WHEN `is_deleted` = 0 AND `email` IS NOT NULL AND `email` <> '' THEN LOWER(TRIM(`email`))
        ELSE NULL
      END
    ) VIRTUAL AFTER `email`;

ALTER TABLE `cst_staff`
  ADD UNIQUE KEY `uq_staff_active_email` (`active_email`);

-- Safe backfill from linked active cst_users rows (skipping duplicates)
UPDATE `cst_staff` s
INNER JOIN `cst_users` u ON u.id = s.user_id AND u.is_deleted = 0
SET s.email = LOWER(TRIM(u.email))
WHERE (s.email IS NULL OR TRIM(s.email) = '')
  AND u.email IS NOT NULL
  AND TRIM(u.email) <> ''
  AND NOT EXISTS (
    SELECT 1
    FROM (SELECT id, email, is_deleted FROM `cst_staff`) s2
    WHERE s2.id <> s.id
      AND s2.is_deleted = 0
      AND LOWER(TRIM(s2.email)) = LOWER(TRIM(u.email))
  );
