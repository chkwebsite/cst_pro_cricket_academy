-- ============================================================================
-- CST Sports: External Ground Management Module Migration
-- Date: 2026-12-24
-- Tables:
--   1. cst_external_grounds
--   2. cst_external_ground_bookings
--   3. cst_external_ground_booking_logs
--   4. cst_notifications
--   5. Alter cst_matches (ground_source, external_ground_id, external_booking_id, external_booking_status, match_end_time)
--   6. Seed Super Admin Sidebar Menu items in cst_menu & cst_menu_permissions
-- ============================================================================

CREATE TABLE IF NOT EXISTS cst_external_grounds (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ground_code VARCHAR(80) NOT NULL,
    ground_name VARCHAR(150) NOT NULL,
    owner_name VARCHAR(150) NOT NULL,
    owner_mobile VARCHAR(20) NOT NULL,
    alternate_mobile VARCHAR(20) NULL,
    owner_email VARCHAR(150) NULL,
    address TEXT NOT NULL,
    city VARCHAR(100) NULL,
    state VARCHAR(100) NULL,
    pincode VARCHAR(15) NULL,
    ground_type VARCHAR(80) NOT NULL DEFAULT 'Turf',
    pitch_type VARCHAR(80) NULL,
    facilities TEXT NULL,
    ground_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    hourly_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    match_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    ground_image VARCHAR(512) NULL,
    ground_images_json TEXT NULL,
    description TEXT NULL,
    status TINYINT(4) NOT NULL DEFAULT 1,
    is_deleted TINYINT(4) NOT NULL DEFAULT 0,
    created_by INT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_eg_status_deleted (status, is_deleted),
    INDEX idx_eg_code (ground_code),
    INDEX idx_eg_name (ground_name),
    INDEX idx_eg_city (city),
    CONSTRAINT fk_eg_created_by FOREIGN KEY (created_by) REFERENCES cst_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cst_external_ground_bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    booking_reference VARCHAR(64) NOT NULL,
    academy_id INT NOT NULL,
    branch_id INT NULL,
    external_ground_id INT NOT NULL,
    match_id INT NULL,
    tournament_id INT NULL,
    booking_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    requested_by INT NULL,
    booking_status ENUM(
        'Pending',
        'Under Review',
        'Contacting Ground Owner',
        'Availability Confirmed',
        'Confirmed',
        'Rejected',
        'Cancelled'
    ) NOT NULL DEFAULT 'Pending',
    management_remarks TEXT NULL,
    rejection_reason TEXT NULL,
    managed_by INT NULL,
    managed_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_egb_reference (booking_reference),
    INDEX idx_egb_ground_date_status (external_ground_id, booking_date, booking_status),
    INDEX idx_egb_academy_branch (academy_id, branch_id),
    INDEX idx_egb_match (match_id),
    INDEX idx_egb_status (booking_status),
    CONSTRAINT fk_egb_academy FOREIGN KEY (academy_id) REFERENCES cst_academy(id),
    CONSTRAINT fk_egb_branch FOREIGN KEY (branch_id) REFERENCES cst_branch(id) ON DELETE SET NULL,
    CONSTRAINT fk_egb_ground FOREIGN KEY (external_ground_id) REFERENCES cst_external_grounds(id),
    CONSTRAINT fk_egb_match FOREIGN KEY (match_id) REFERENCES cst_matches(id) ON DELETE SET NULL,
    CONSTRAINT fk_egb_tournament FOREIGN KEY (tournament_id) REFERENCES cst_tournaments(id) ON DELETE SET NULL,
    CONSTRAINT fk_egb_requested_by FOREIGN KEY (requested_by) REFERENCES cst_users(id) ON DELETE SET NULL,
    CONSTRAINT fk_egb_managed_by FOREIGN KEY (managed_by) REFERENCES cst_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cst_external_ground_booking_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT NOT NULL,
    old_status VARCHAR(64) NULL,
    new_status VARCHAR(64) NOT NULL,
    remarks TEXT NULL,
    updated_by INT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_egbl_booking (booking_id, created_at),
    CONSTRAINT fk_egbl_booking FOREIGN KEY (booking_id) REFERENCES cst_external_ground_bookings(id) ON DELETE CASCADE,
    CONSTRAINT fk_egbl_updated_by FOREIGN KEY (updated_by) REFERENCES cst_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cst_notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    recipient_user_id INT NOT NULL,
    academy_id INT NULL,
    branch_id INT NULL,
    title VARCHAR(191) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(64) NOT NULL DEFAULT 'external_ground_booking',
    reference_type VARCHAR(64) NULL,
    reference_id INT NULL,
    action_url VARCHAR(255) NULL,
    dedup_key VARCHAR(150) NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    read_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_cst_notif_dedup (recipient_user_id, dedup_key),
    INDEX idx_cst_notif_user_read (recipient_user_id, is_read, created_at),
    CONSTRAINT fk_cst_notif_recipient FOREIGN KEY (recipient_user_id) REFERENCES cst_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Extend cst_matches safely (idempotent checks handled in application migration runner too)
ALTER TABLE cst_matches
    ADD COLUMN IF NOT EXISTS ground_source ENUM('own', 'external') NOT NULL DEFAULT 'own' AFTER booking_id,
    ADD COLUMN IF NOT EXISTS external_ground_id INT NULL AFTER ground_source,
    ADD COLUMN IF NOT EXISTS external_booking_id INT NULL AFTER external_ground_id,
    ADD COLUMN IF NOT EXISTS external_booking_status VARCHAR(64) NULL AFTER external_booking_id,
    ADD COLUMN IF NOT EXISTS match_end_time TIME NULL AFTER match_time;
