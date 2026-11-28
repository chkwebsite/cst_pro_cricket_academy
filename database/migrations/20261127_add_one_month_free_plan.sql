-- ==============================================================================
-- Migration: 20261127_add_one_month_free_plan.sql
-- Description: Seed "One Month Free" trial subscription plan in cst_subscription_plans
-- ==============================================================================

INSERT INTO `cst_subscription_plans` (
    `plan_name`,
    `plan_code`,
    `duration_months`,
    `price`,
    `description`,
    `features`,
    `status`,
    `is_deleted`
)
VALUES (
    'One Month Free',
    'PLAN_ONE_MONTH_FREE',
    1,
    0.00,
    '1-month free trial with full academy management access — no payment required.',
    JSON_ARRAY(
        'Full Player Management',
        'Branch & Batch Management',
        'Player Attendance & Performance Tracking',
        'Fee Collection & Status Matrix',
        'Ground Booking & Schedule Management',
        'Matches & Tournament Scorecard',
        '5-Day Grace Period on Expiry'
    ),
    1,
    0
)
ON DUPLICATE KEY UPDATE
    `plan_name` = VALUES(`plan_name`),
    `duration_months` = VALUES(`duration_months`),
    `price` = VALUES(`price`),
    `description` = VALUES(`description`),
    `features` = VALUES(`features`),
    `status` = 1,
    `is_deleted` = 0;
