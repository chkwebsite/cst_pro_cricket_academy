import pool from "./db.js";

export const EXTERNAL_BOOKING_STATUSES = [
    "Pending",
    "Under Review",
    "Contacting Ground Owner",
    "Availability Confirmed",
    "Confirmed",
    "Rejected",
    "Cancelled",
];

export const ACTIVE_CONFLICT_STATUSES = [
    "Pending",
    "Under Review",
    "Contacting Ground Owner",
    "Availability Confirmed",
    "Confirmed",
];

export const NON_BLOCKING_STATUSES = ["Rejected", "Cancelled"];

let schemaReadyPromise = null;
let menuReadyPromise = null;

async function safeAddColumn(connection, tableName, columnName, columnDef) {
    const [cols] = await connection.query(
        `SHOW COLUMNS FROM \`${tableName}\` LIKE ?`,
        [columnName]
    );
    if (cols.length === 0) {
        await connection.query(`ALTER TABLE \`${tableName}\` ADD COLUMN ${columnDef}`);
    }
}

async function safeAddIndex(connection, tableName, indexName, indexSql) {
    const [idxs] = await connection.query(
        `SHOW INDEX FROM \`${tableName}\` WHERE Key_name = ?`,
        [indexName]
    );
    if (idxs.length === 0) {
        await connection.query(`ALTER TABLE \`${tableName}\` ADD INDEX \`${indexName}\` ${indexSql}`);
    }
}

/**
 * Ensures all External Ground Management tables, cst_matches extensions,
 * and cst_notifications exist idempotently.
 */
export async function ensureExternalGroundSchema(connectionOrPool = pool) {
    if (!schemaReadyPromise) {
        schemaReadyPromise = (async () => {
            await connectionOrPool.query(`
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
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);

            await connectionOrPool.query(`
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
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);

            await connectionOrPool.query(`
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
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);

            await connectionOrPool.query(`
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
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);

            await safeAddColumn(
                connectionOrPool,
                "cst_matches",
                "ground_source",
                "ground_source ENUM('own', 'external') NOT NULL DEFAULT 'own' AFTER booking_id"
            );
            await safeAddColumn(
                connectionOrPool,
                "cst_matches",
                "external_ground_id",
                "external_ground_id INT NULL AFTER ground_source"
            );
            await safeAddColumn(
                connectionOrPool,
                "cst_matches",
                "external_booking_id",
                "external_booking_id INT NULL AFTER external_ground_id"
            );
            await safeAddColumn(
                connectionOrPool,
                "cst_matches",
                "external_booking_status",
                "external_booking_status VARCHAR(64) NULL AFTER external_booking_id"
            );
            await safeAddColumn(
                connectionOrPool,
                "cst_matches",
                "match_end_time",
                "match_end_time TIME NULL AFTER match_time"
            );
            await safeAddIndex(
                connectionOrPool,
                "cst_matches",
                "idx_matches_external_ground",
                "(external_ground_id, match_date)"
            );
            await safeAddIndex(
                connectionOrPool,
                "cst_matches",
                "idx_matches_external_booking",
                "(external_booking_id)"
            );
        })().catch((err) => {
            schemaReadyPromise = null;
            throw err;
        });
    }
    return schemaReadyPromise;
}

/**
 * Seeds the Super Admin-only "External Ground Management" sidebar module and 4 subsections
 * into cst_menu and cst_menu_permissions (strictly linked to super_pawer_all).
 */
export async function ensureExternalGroundMenus(connectionOrPool = pool) {
    if (!menuReadyPromise) {
        menuReadyPromise = (async () => {
            const [parentRows] = await connectionOrPool.query(
                `SELECT id FROM cst_menu WHERE menu_key = 'external-ground-management' LIMIT 1`
            );
            let parentId;
            if (parentRows.length > 0) {
                parentId = parentRows[0].id;
                await connectionOrPool.query(
                    `UPDATE cst_menu
                     SET parent_id = NULL,
                         menu_name = 'External Ground Management',
                         menu_title = 'External Ground Management',
                         menu_icon = 'external-ground-management',
                         menu_url = NULL,
                         menu_type = 'module',
                         menu_order = 5,
                         is_sidebar = 1,
                         is_active = 1,
                         status = 1,
                         is_deleted = 0
                     WHERE id = ?`,
                    [parentId]
                );
            } else {
                const [ins] = await connectionOrPool.query(
                    `INSERT INTO cst_menu (
                        parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                        menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                    ) VALUES (
                        NULL, 'external-ground-management', 'External Ground Management', 'External Ground Management',
                        'external-ground-management', NULL, 'module', 5, 1, 1, 1, 0
                    )`
                );
                parentId = ins.insertId;
            }

            const children = [
                {
                    menu_key: "external-grounds",
                    menu_name: "External Ground Master",
                    menu_title: "External Ground Master",
                    menu_icon: "external-grounds",
                    menu_url: "/next_panel/external-grounds",
                    menu_order: 1,
                },
                {
                    menu_key: "external-ground-bookings",
                    menu_name: "Booking Requests",
                    menu_title: "Booking Requests",
                    menu_icon: "external-ground-bookings",
                    menu_url: "/next_panel/external-ground-bookings",
                    menu_order: 2,
                },
                {
                    menu_key: "external-ground-history",
                    menu_name: "Booking History",
                    menu_title: "Booking History",
                    menu_icon: "external-ground-history",
                    menu_url: "/next_panel/external-ground-history",
                    menu_order: 3,
                },
                {
                    menu_key: "external-ground-reports",
                    menu_name: "Booking Reports",
                    menu_title: "Booking Reports",
                    menu_icon: "external-ground-reports",
                    menu_url: "/next_panel/external-ground-reports",
                    menu_order: 4,
                },
            ];

            const menuIds = [parentId];
            for (const item of children) {
                const [existing] = await connectionOrPool.query(
                    `SELECT id FROM cst_menu WHERE menu_key = ? OR menu_url = ? LIMIT 1`,
                    [item.menu_key, item.menu_url]
                );
                let childId;
                if (existing.length > 0) {
                    childId = existing[0].id;
                    await connectionOrPool.query(
                        `UPDATE cst_menu
                         SET parent_id = ?,
                             menu_key = ?,
                             menu_name = ?,
                             menu_title = ?,
                             menu_icon = ?,
                             menu_url = ?,
                             menu_type = 'link',
                             menu_order = ?,
                             is_sidebar = 1,
                             is_active = 1,
                             status = 1,
                             is_deleted = 0
                         WHERE id = ?`,
                        [
                            parentId,
                            item.menu_key,
                            item.menu_name,
                            item.menu_title,
                            item.menu_icon,
                            item.menu_url,
                            item.menu_order,
                            childId,
                        ]
                    );
                } else {
                    const [ins] = await connectionOrPool.query(
                        `INSERT INTO cst_menu (
                            parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                            menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                        ) VALUES (?, ?, ?, ?, ?, ?, 'link', ?, 1, 1, 1, 0)`,
                        [
                            parentId,
                            item.menu_key,
                            item.menu_name,
                            item.menu_title,
                            item.menu_icon,
                            item.menu_url,
                            item.menu_order,
                        ]
                    );
                    childId = ins.insertId;
                }
                menuIds.push(childId);
            }

            // Strictly allow ONLY super_pawer_all
            for (const mid of menuIds) {
                await connectionOrPool.query(
                    `DELETE mp FROM cst_menu_permissions mp
                     INNER JOIN cst_permissions p ON p.id = mp.permission_id
                     WHERE mp.menu_id = ?
                       AND p.permission_name != 'super_pawer_all'`,
                    [mid]
                );
                await connectionOrPool.query(
                    `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                     SELECT ?, id FROM cst_permissions
                     WHERE status = 1 AND permission_name = 'super_pawer_all'`,
                    [mid]
                );
            }
        })().catch((err) => {
            menuReadyPromise = null;
            throw err;
        });
    }
    return menuReadyPromise;
}

export function normalizeTimeString(value) {
    if (!value) return null;
    const s = String(value).trim();
    const match = s.match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
    if (!match) return null;
    return `${match[1]}:${match[2]}:${match[3] || "00"}`;
}

export function isValidTimeRange(startTime, endTime) {
    const start = normalizeTimeString(startTime);
    const end = normalizeTimeString(endTime);
    if (!start || !end) return false;
    return start < end;
}

export function parseExternalGroundImages(row) {
    let list = [];
    if (row?.ground_images_json) {
        try {
            const parsed = JSON.parse(row.ground_images_json);
            if (Array.isArray(parsed)) {
                list = parsed.filter((x) => typeof x === "string" && x.trim());
            }
        } catch {
            list = [];
        }
    }
    if (row?.ground_image && !list.includes(row.ground_image)) {
        list.unshift(row.ground_image);
    }
    return list;
}

export async function getNextExternalGroundCode(connectionOrPool = pool) {
    const [rows] = await connectionOrPool.query(
        `SELECT ground_code FROM cst_external_grounds WHERE is_deleted = 0 ORDER BY id DESC LIMIT 500`
    );
    let maxNum = 0;
    for (const r of rows) {
        const m = String(r.ground_code || "").match(/(\d+)/);
        if (m) {
            const n = parseInt(m[1], 10);
            if (Number.isFinite(n) && n > maxNum) maxNum = n;
        }
    }
    return `EXT-GD-${String(maxNum + 1).padStart(3, "0")}`;
}

export async function generateUniqueBookingReference(connection) {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    for (let attempt = 0; attempt < 5; attempt++) {
        const rand = Math.floor(1000 + Math.random() * 9000);
        const ref = `EGB-${datePart}-${rand}`;
        const [exists] = await connection.query(
            `SELECT id FROM cst_external_ground_bookings WHERE booking_reference = ? LIMIT 1`,
            [ref]
        );
        if (exists.length === 0) return ref;
    }
    return `EGB-${datePart}-${Date.now().toString().slice(-6)}`;
}

/**
 * Checks whether an external ground has an overlapping active booking
 * across ALL academies and branches.
 * Note: Pending/Under Review/Contacting Ground Owner/Availability Confirmed/Confirmed
 * all count as active slot-holding reservations; Rejected/Cancelled are excluded.
 */
export async function checkExternalGroundAvailability(
    connection,
    {
        externalGroundId,
        bookingDate,
        startTime,
        endTime,
        excludeMatchId = null,
        excludeBookingId = null,
        forUpdate = false,
    }
) {
    const normStart = normalizeTimeString(startTime);
    const normEnd = normalizeTimeString(endTime);
    const cleanDate = String(bookingDate || "").slice(0, 10);

    const lockClause = forUpdate ? " FOR UPDATE" : "";
    const [groundRows] = await connection.query(
        `SELECT * FROM cst_external_grounds WHERE id = ? AND is_deleted = 0 LIMIT 1${lockClause}`,
        [Number(externalGroundId)]
    );
    if (groundRows.length === 0) {
        return { found: false, ground: null, available: false, conflicts: [] };
    }
    const ground = groundRows[0];

    let sql = `
        SELECT
            b.id,
            b.booking_reference,
            b.academy_id,
            b.branch_id,
            b.match_id,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i:%s') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i:%s') AS end_time,
            b.booking_status,
            a.academy_name,
            br.branch_name,
            m.match_no
        FROM cst_external_ground_bookings b
        LEFT JOIN cst_academy a ON a.id = b.academy_id
        LEFT JOIN cst_branch br ON br.id = b.branch_id
        LEFT JOIN cst_matches m ON m.id = b.match_id
        WHERE b.external_ground_id = ?
          AND b.booking_date = ?
          AND b.booking_status IN (?)
          AND b.start_time < ?
          AND b.end_time > ?
    `;
    const params = [
        Number(externalGroundId),
        cleanDate,
        ACTIVE_CONFLICT_STATUSES,
        normEnd,
        normStart,
    ];

    if (excludeBookingId && Number(excludeBookingId) > 0) {
        sql += ` AND b.id <> ?`;
        params.push(Number(excludeBookingId));
    }
    if (excludeMatchId && Number(excludeMatchId) > 0) {
        sql += ` AND (b.match_id IS NULL OR b.match_id <> ?)`;
        params.push(Number(excludeMatchId));
    }

    sql += ` ORDER BY CASE WHEN b.booking_status = 'Confirmed' THEN 0 ELSE 1 END, b.start_time ASC${lockClause}`;

    const [conflicts] = await connection.query(sql, params);

    const hasConfirmedConflict = conflicts.some((c) => c.booking_status === "Confirmed");
    const hasPendingConflict = conflicts.some((c) => c.booking_status !== "Confirmed");

    return {
        found: true,
        ground,
        available: conflicts.length === 0,
        hasConfirmedConflict,
        hasPendingConflict,
        conflicts,
    };
}
