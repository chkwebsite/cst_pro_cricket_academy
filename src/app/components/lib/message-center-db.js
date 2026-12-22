import pool from "./db.js";

let tablesReadyPromise = null;

/**
 * Ensures cst_message_center and cst_message_center_recipients exist.
 * Caches the promise in-process so repeated API calls avoid redundant DDL.
 */
export async function ensureMessageCenterTables(connectionOrPool = pool) {
    if (!tablesReadyPromise) {
        tablesReadyPromise = (async () => {
            await connectionOrPool.query(`
                CREATE TABLE IF NOT EXISTS cst_message_center (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    message TEXT NOT NULL,
                    \`date\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    academy_id INT NULL,
                    branch_id INT NULL,
                    user_name VARCHAR(191) NOT NULL,
                    sender_user_id INT NULL,
                    resend_of_id INT NULL,
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    INDEX idx_mc_academy_branch (academy_id, branch_id),
                    INDEX idx_mc_date (\`date\`),
                    INDEX idx_mc_sender (sender_user_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);

            await connectionOrPool.query(`
                CREATE TABLE IF NOT EXISTS cst_message_center_recipients (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    message_id INT NOT NULL,
                    admission_player_id INT NOT NULL,
                    player_user_id INT NULL,
                    player_name VARCHAR(191) NULL,
                    admission_no VARCHAR(64) NULL,
                    is_read TINYINT(1) NOT NULL DEFAULT 0,
                    read_at DATETIME NULL,
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_mcr_message (message_id),
                    INDEX idx_mcr_player_user (player_user_id, is_read),
                    INDEX idx_mcr_admission_player (admission_player_id),
                    CONSTRAINT fk_mcr_message FOREIGN KEY (message_id)
                        REFERENCES cst_message_center(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);

            await connectionOrPool.query(`
                CREATE TABLE IF NOT EXISTS cst_message_center_admin_recipients (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    message_id INT NOT NULL,
                    user_id INT NOT NULL,
                    is_read TINYINT(1) NOT NULL DEFAULT 0,
                    read_at DATETIME NULL,
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE KEY uq_mcar_message_user (message_id, user_id),
                    INDEX idx_mcar_user_read (user_id, is_read),
                    CONSTRAINT fk_mcar_message FOREIGN KEY (message_id)
                        REFERENCES cst_message_center(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
        })().catch((err) => {
            tablesReadyPromise = null;
            throw err;
        });
    }

    return tablesReadyPromise;
}

/**
 * Ensures the "Message Center" menu exists in cst_menu and is linked
 * strictly to Super Admin, Academy Admin, and Branch Admin permissions.
 */
export async function ensureMessageCenterMenu(connection = pool) {
    const [existing] = await connection.query(
        `SELECT id, is_sidebar, is_active, status, is_deleted
         FROM cst_menu
         WHERE menu_url = '/next_panel/message-center' OR menu_key = 'message-center'
         LIMIT 1`
    );

    let menuId;
    if (existing.length > 0) {
        menuId = existing[0].id;
        await connection.query(
            `UPDATE cst_menu
             SET parent_id = NULL,
                 menu_key = 'message-center',
                 menu_name = 'Message Center',
                 menu_title = 'Message Center',
                 menu_icon = 'message-center',
                 menu_url = '/next_panel/message-center',
                 menu_type = 'link',
                 is_sidebar = 1,
                 is_active = 1,
                 status = 1,
                 is_deleted = 0
             WHERE id = ?`,
            [menuId]
        );
    } else {
        const [ins] = await connection.query(
            `INSERT INTO cst_menu (
                parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                menu_type, menu_order, is_sidebar, is_active, status, is_deleted
            ) VALUES (
                NULL, 'message-center', 'Message Center', 'Message Center', 'message-center', '/next_panel/message-center',
                'link', 9, 1, 1, 1, 0
            )`
        );
        menuId = ins.insertId;
    }

    if (menuId) {
        // Strictly allow ONLY super_pawer_all, academy_admin, branch_admin
        await connection.query(
            `DELETE mp FROM cst_menu_permissions mp
             INNER JOIN cst_permissions p ON p.id = mp.permission_id
             WHERE mp.menu_id = ?
               AND p.permission_name NOT IN ('super_pawer_all', 'academy_admin', 'branch_admin')`,
            [menuId]
        );

        await connection.query(
            `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
             SELECT ?, id
             FROM cst_permissions
             WHERE status = 1
               AND permission_name IN ('super_pawer_all', 'academy_admin', 'branch_admin')`,
            [menuId]
        );
    }

    // Also ensure "My Messages" menu exists for Players
    const [existingPlayerMenu] = await connection.query(
        `SELECT id
         FROM cst_menu
         WHERE menu_url = '/next_panel/player-messages' OR menu_key = 'player-messages'
         LIMIT 1`
    );

    let playerMenuId;
    if (existingPlayerMenu.length > 0) {
        playerMenuId = existingPlayerMenu[0].id;
        await connection.query(
            `UPDATE cst_menu
             SET parent_id = NULL,
                 menu_key = 'player-messages',
                 menu_name = 'My Messages',
                 menu_title = 'My Messages',
                 menu_icon = 'message-center',
                 menu_url = '/next_panel/player-messages',
                 menu_type = 'link',
                 is_sidebar = 1,
                 is_active = 1,
                 status = 1,
                 is_deleted = 0
             WHERE id = ?`,
            [playerMenuId]
        );
    } else {
        const [insPlayer] = await connection.query(
            `INSERT INTO cst_menu (
                parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                menu_type, menu_order, is_sidebar, is_active, status, is_deleted
            ) VALUES (
                NULL, 'player-messages', 'My Messages', 'My Messages', 'message-center', '/next_panel/player-messages',
                'link', 16, 1, 1, 1, 0
            )`
        );
        playerMenuId = insPlayer.insertId;
    }

    if (playerMenuId) {
        await connection.query(
            `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
             SELECT ?, id
             FROM cst_permissions
             WHERE status = 1
               AND permission_name IN ('view_player_dashboard', 'academy_players')`,
            [playerMenuId]
        );
    }

    return menuId;
}
