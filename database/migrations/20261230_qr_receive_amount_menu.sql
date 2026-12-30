-- Migration: Seed Super Admin "QR Receive Amount" Menu
-- Date: 2026-12-30

INSERT INTO `cst_menu` (
  `parent_id`, `menu_key`, `menu_name`, `menu_title`, `menu_icon`, `menu_url`,
  `menu_type`, `menu_order`, `is_sidebar`, `is_active`, `status`, `is_deleted`
)
SELECT
  NULL,
  'qr-receive-amount',
  'QR Receive Amount',
  'QR Receive Amount',
  'qr-code',
  '/next_panel/qr-receive-amount',
  'link',
  10,
  1,
  1,
  1,
  0
WHERE NOT EXISTS (
  SELECT 1 FROM `cst_menu`
  WHERE `menu_key` = 'qr-receive-amount' OR `menu_url` = '/next_panel/qr-receive-amount'
);

INSERT IGNORE INTO `cst_menu_permissions` (`menu_id`, `permission_id`)
SELECT m.`id`, p.`id`
FROM `cst_menu` m
CROSS JOIN `cst_permissions` p
WHERE m.`menu_url` = '/next_panel/qr-receive-amount' AND p.`status` = 1;
