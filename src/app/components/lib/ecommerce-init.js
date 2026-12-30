import pool from "./db";

async function safeAddColumn(connection, tableName, columnName, columnDefSql) {
    try {
        const [cols] = await connection.query(
            `SHOW COLUMNS FROM \`${tableName}\` LIKE ?`,
            [columnName]
        );
        if (!Array.isArray(cols) || cols.length === 0) {
            await connection.query(
                `ALTER TABLE \`${tableName}\` ADD COLUMN ${columnDefSql}`
            );
        }
    } catch (err) {
        console.warn(`safeAddColumn ${tableName}.${columnName}:`, err?.message);
    }
}

export async function ensureEcommerceTables() {
    if (globalThis._ecommerceInitializedV5) return;
    globalThis._ecommerceInitializedV5 = true;

    let connection;
    try {
        connection = await pool.getConnection();

        // 1. Categories
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_product_categories\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`academy_id\` INT DEFAULT NULL,
              \`category_name\` VARCHAR(150) NOT NULL,
              \`slug\` VARCHAR(180) NOT NULL,
              \`description\` TEXT DEFAULT NULL,
              \`category_image\` VARCHAR(255) DEFAULT NULL,
              \`sort_order\` INT NOT NULL DEFAULT 0,
              \`status\` TINYINT NOT NULL DEFAULT 1,
              \`is_deleted\` TINYINT NOT NULL DEFAULT 0,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              UNIQUE KEY \`uniq_category_slug\` (\`slug\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        await safeAddColumn(connection, "cst_product_categories", "is_global", "`is_global` TINYINT(1) NOT NULL DEFAULT 1 AFTER `academy_id`");
        await safeAddColumn(connection, "cst_product_categories", "created_by", "`created_by` INT DEFAULT NULL AFTER `status`");
        await safeAddColumn(connection, "cst_product_categories", "updated_by", "`updated_by` INT DEFAULT NULL AFTER `created_by`");

        // 2. Products
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_products\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`academy_id\` INT DEFAULT NULL,
              \`is_global\` TINYINT(1) NOT NULL DEFAULT 1,
              \`category_id\` INT DEFAULT NULL,
              \`product_name\` VARCHAR(200) NOT NULL,
              \`slug\` VARCHAR(220) NOT NULL,
              \`product_code\` VARCHAR(50) DEFAULT NULL,
              \`description\` TEXT DEFAULT NULL,
              \`price\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`sale_price\` DECIMAL(10,2) DEFAULT NULL,
              \`tax_percent\` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
              \`available_sizes\` VARCHAR(255) DEFAULT NULL,
              \`available_colors\` VARCHAR(255) DEFAULT NULL,
              \`status\` TINYINT NOT NULL DEFAULT 1,
              \`created_by\` INT DEFAULT NULL,
              \`updated_by\` INT DEFAULT NULL,
              \`is_deleted\` TINYINT NOT NULL DEFAULT 0,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              UNIQUE KEY \`uniq_product_slug\` (\`slug\`),
              KEY \`idx_category_id\` (\`category_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        await safeAddColumn(connection, "cst_products", "is_global", "`is_global` TINYINT(1) NOT NULL DEFAULT 1 AFTER `academy_id`");
        await safeAddColumn(connection, "cst_products", "available_sizes", "`available_sizes` VARCHAR(255) DEFAULT NULL AFTER `tax_percent`");
        await safeAddColumn(connection, "cst_products", "available_colors", "`available_colors` VARCHAR(255) DEFAULT NULL AFTER `available_sizes`");
        await safeAddColumn(connection, "cst_products", "stock_quantity", "`stock_quantity` INT NOT NULL DEFAULT 0 AFTER `tax_percent`");
        await safeAddColumn(connection, "cst_products", "reserved_quantity", "`reserved_quantity` INT NOT NULL DEFAULT 0 AFTER `stock_quantity`");
        await safeAddColumn(connection, "cst_products", "low_stock_alert", "`low_stock_alert` INT NOT NULL DEFAULT 5 AFTER `reserved_quantity`");
        await safeAddColumn(connection, "cst_products", "created_by", "`created_by` INT DEFAULT NULL AFTER `status`");
        await safeAddColumn(connection, "cst_products", "updated_by", "`updated_by` INT DEFAULT NULL AFTER `created_by`");

        // Normalize existing categories and products to global Super Admin catalog
        try {
            await connection.query(
                "UPDATE `cst_product_categories` SET `academy_id` = NULL, `is_global` = 1 WHERE `is_deleted` = 0 AND (`academy_id` IS NOT NULL OR `is_global` = 0)"
            );
            await connection.query(
                "UPDATE `cst_products` SET `academy_id` = NULL, `is_global` = 1 WHERE `is_deleted` = 0 AND (`academy_id` IS NOT NULL OR `is_global` = 0)"
            );
        } catch (normErr) {
            console.warn("Global product catalog normalization warning:", normErr?.message);
        }

        // 3. Images
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_product_images\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`product_id\` INT NOT NULL,
              \`image_path\` VARCHAR(255) NOT NULL,
              \`image_alt\` VARCHAR(150) DEFAULT NULL,
              \`is_primary\` TINYINT NOT NULL DEFAULT 0,
              \`sort_order\` INT NOT NULL DEFAULT 0,
              \`status\` TINYINT NOT NULL DEFAULT 1,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              KEY \`idx_product_images_pid\` (\`product_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // 4. Stock
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_product_stock\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`product_id\` INT NOT NULL,
              \`branch_id\` INT NOT NULL,
              \`quantity\` INT NOT NULL DEFAULT 0,
              \`reserved_quantity\` INT NOT NULL DEFAULT 0,
              \`low_stock_alert\` INT NOT NULL DEFAULT 5,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              UNIQUE KEY \`uniq_product_branch\` (\`product_id\`, \`branch_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // 5. Orders
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_orders\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`order_no\` VARCHAR(60) NOT NULL,
              \`academy_id\` INT DEFAULT NULL,
              \`customer_user_id\` INT DEFAULT NULL,
              \`public_user_id\` INT DEFAULT NULL,
              \`fulfillment_branch_id\` INT NOT NULL,
              \`fulfillment_type\` ENUM('Delivery','Pickup') NOT NULL DEFAULT 'Pickup',
              \`customer_name\` VARCHAR(150) NOT NULL,
              \`customer_phone\` VARCHAR(25) NOT NULL,
              \`customer_email\` VARCHAR(150) DEFAULT NULL,
              \`delivery_address\` TEXT DEFAULT NULL,
              \`delivery_city\` VARCHAR(100) DEFAULT NULL,
              \`delivery_state\` VARCHAR(100) DEFAULT NULL,
              \`delivery_pincode\` VARCHAR(20) DEFAULT NULL,
              \`subtotal\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`tax_amount\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`delivery_charge\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`discount_amount\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`grand_total\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`payment_method\` VARCHAR(40) NOT NULL DEFAULT 'PAY_AT_BRANCH',
              \`payment_status\` VARCHAR(40) NOT NULL DEFAULT 'PENDING',
              \`transaction_reference\` VARCHAR(120) DEFAULT NULL,
              \`qr_code_id\` INT DEFAULT NULL,
              \`payment_verified_by\` INT DEFAULT NULL,
              \`payment_verified_at\` DATETIME DEFAULT NULL,
              \`rejection_reason\` TEXT DEFAULT NULL,
              \`order_status\` ENUM('Pending','Confirmed','Processing','Ready','Dispatched','Delivered','Cancelled','Returned') NOT NULL DEFAULT 'Pending',
              \`notes\` TEXT DEFAULT NULL,
              \`estimated_delivery_date\` DATE DEFAULT NULL,
              \`estimated_delivery_min_date\` DATE DEFAULT NULL,
              \`estimated_delivery_max_date\` DATE DEFAULT NULL,
              \`estimated_delivery_label\` VARCHAR(150) DEFAULT NULL,
              \`cancelled_at\` DATETIME DEFAULT NULL,
              \`delivered_at\` DATETIME DEFAULT NULL,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              UNIQUE KEY \`uniq_order_no\` (\`order_no\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // Safe column expansions & additions on existing cst_orders
        try {
            await connection.query(`
                ALTER TABLE \`cst_orders\`
                MODIFY COLUMN \`payment_method\` VARCHAR(40) NOT NULL DEFAULT 'PAY_AT_BRANCH',
                MODIFY COLUMN \`payment_status\` VARCHAR(40) NOT NULL DEFAULT 'PENDING'
            `);
        } catch (err) {
            console.warn("cst_orders modify payment columns warning:", err?.message);
        }

        await safeAddColumn(connection, "cst_orders", "transaction_reference", "`transaction_reference` VARCHAR(120) DEFAULT NULL AFTER `payment_status`");
        await safeAddColumn(connection, "cst_orders", "qr_code_id", "`qr_code_id` INT DEFAULT NULL AFTER `transaction_reference`");
        await safeAddColumn(connection, "cst_orders", "payment_verified_by", "`payment_verified_by` INT DEFAULT NULL AFTER `qr_code_id`");
        await safeAddColumn(connection, "cst_orders", "payment_verified_at", "`payment_verified_at` DATETIME DEFAULT NULL AFTER `payment_verified_by`");
        await safeAddColumn(connection, "cst_orders", "rejection_reason", "`rejection_reason` TEXT DEFAULT NULL AFTER `payment_verified_at`");
        await safeAddColumn(connection, "cst_orders", "estimated_delivery_date", "`estimated_delivery_date` DATE DEFAULT NULL AFTER `notes`");
        await safeAddColumn(connection, "cst_orders", "estimated_delivery_min_date", "`estimated_delivery_min_date` DATE DEFAULT NULL AFTER `estimated_delivery_date`");
        await safeAddColumn(connection, "cst_orders", "estimated_delivery_max_date", "`estimated_delivery_max_date` DATE DEFAULT NULL AFTER `estimated_delivery_min_date`");
        await safeAddColumn(connection, "cst_orders", "estimated_delivery_label", "`estimated_delivery_label` VARCHAR(150) DEFAULT NULL AFTER `estimated_delivery_max_date`");
        await safeAddColumn(connection, "cst_orders", "cancelled_at", "`cancelled_at` DATETIME DEFAULT NULL AFTER `estimated_delivery_label`");
        await safeAddColumn(connection, "cst_orders", "delivered_at", "`delivered_at` DATETIME DEFAULT NULL AFTER `cancelled_at`");

        // 6. Order Items
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_order_items\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`order_id\` INT NOT NULL,
              \`product_id\` INT DEFAULT NULL,
              \`product_name\` VARCHAR(200) NOT NULL,
              \`product_code\` VARCHAR(50) DEFAULT NULL,
              \`selected_size\` VARCHAR(50) DEFAULT NULL,
              \`selected_variant\` VARCHAR(100) DEFAULT NULL,
              \`unit_price\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`quantity\` INT NOT NULL DEFAULT 1,
              \`tax_percent\` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
              \`tax_amount\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`discount_amount\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`line_total\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              KEY \`idx_order_items_oid\` (\`order_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        await safeAddColumn(connection, "cst_order_items", "selected_size", "`selected_size` VARCHAR(50) DEFAULT NULL AFTER `product_code`");
        await safeAddColumn(connection, "cst_order_items", "selected_variant", "`selected_variant` VARCHAR(100) DEFAULT NULL AFTER `selected_size`");

        // 7. Order Payments
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_order_payments\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`order_id\` INT NOT NULL,
              \`payment_method\` VARCHAR(40) NOT NULL,
              \`payment_status\` VARCHAR(40) NOT NULL DEFAULT 'PENDING',
              \`payment_provider\` VARCHAR(50) DEFAULT NULL,
              \`transaction_no\` VARCHAR(100) DEFAULT NULL,
              \`utr_number\` VARCHAR(120) DEFAULT NULL,
              \`qr_code_id\` INT DEFAULT NULL,
              \`payment_verified_by\` INT DEFAULT NULL,
              \`payment_verified_at\` DATETIME DEFAULT NULL,
              \`rejection_reason\` TEXT DEFAULT NULL,
              \`gateway_order_id\` VARCHAR(100) DEFAULT NULL,
              \`gateway_transaction_id\` VARCHAR(100) DEFAULT NULL,
              \`amount\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              \`payment_date\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`response_payload\` LONGTEXT DEFAULT NULL,
              \`notes\` TEXT DEFAULT NULL,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              KEY \`idx_order_payments_oid\` (\`order_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        try {
            await connection.query(`
                ALTER TABLE \`cst_order_payments\`
                MODIFY COLUMN \`payment_method\` VARCHAR(40) NOT NULL,
                MODIFY COLUMN \`payment_status\` VARCHAR(40) NOT NULL DEFAULT 'PENDING'
            `);
        } catch (err) {
            console.warn("cst_order_payments modify payment columns warning:", err?.message);
        }

        await safeAddColumn(connection, "cst_order_payments", "utr_number", "`utr_number` VARCHAR(120) DEFAULT NULL AFTER `transaction_no`");
        await safeAddColumn(connection, "cst_order_payments", "qr_code_id", "`qr_code_id` INT DEFAULT NULL AFTER `utr_number`");
        await safeAddColumn(connection, "cst_order_payments", "payment_verified_by", "`payment_verified_by` INT DEFAULT NULL AFTER `qr_code_id`");
        await safeAddColumn(connection, "cst_order_payments", "payment_verified_at", "`payment_verified_at` DATETIME DEFAULT NULL AFTER `payment_verified_by`");
        await safeAddColumn(connection, "cst_order_payments", "rejection_reason", "`rejection_reason` TEXT DEFAULT NULL AFTER `payment_verified_at`");

        // 8. Order Status History
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_order_status_history\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`order_id\` INT NOT NULL,
              \`old_status\` VARCHAR(50) DEFAULT NULL,
              \`new_status\` VARCHAR(50) NOT NULL,
              \`actor_type\` ENUM('Public User','Academy User','System') NOT NULL DEFAULT 'System',
              \`actor_id\` INT DEFAULT NULL,
              \`notes\` TEXT DEFAULT NULL,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              KEY \`idx_status_history_oid\` (\`order_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        await safeAddColumn(connection, "cst_order_status_history", "remarks", "`remarks` TEXT DEFAULT NULL AFTER `actor_id`");

        // 9. Cart
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_cart\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`public_user_id\` INT DEFAULT NULL,
              \`customer_user_id\` INT DEFAULT NULL,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              KEY \`idx_cart_puid\` (\`public_user_id\`),
              KEY \`idx_cart_cuid\` (\`customer_user_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // 10. Cart Items
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_cart_items\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`cart_id\` INT NOT NULL,
              \`product_id\` INT NOT NULL,
              \`quantity\` INT NOT NULL DEFAULT 1,
              \`selected_size\` VARCHAR(50) DEFAULT NULL,
              \`selected_variant\` VARCHAR(100) DEFAULT NULL,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              UNIQUE KEY \`uniq_cart_product\` (\`cart_id\`, \`product_id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        await safeAddColumn(connection, "cst_cart_items", "selected_size", "`selected_size` VARCHAR(50) DEFAULT NULL AFTER `quantity`");
        await safeAddColumn(connection, "cst_cart_items", "selected_variant", "`selected_variant` VARCHAR(100) DEFAULT NULL AFTER `selected_size`");

        await safeAddColumn(connection, "cst_products", "available_sizes", "`available_sizes` VARCHAR(255) DEFAULT NULL AFTER `tax_percent`");
        await safeAddColumn(connection, "cst_products", "available_colors", "`available_colors` VARCHAR(255) DEFAULT NULL AFTER `available_sizes`");

        // Optional address column on public users if table exists
        try {
            const [puTables] = await connection.query("SHOW TABLES LIKE 'cst_public_users'");
            if (Array.isArray(puTables) && puTables.length > 0) {
                await safeAddColumn(connection, "cst_public_users", "address", "`address` TEXT DEFAULT NULL AFTER `phone`");
            }
        } catch (_) {}

        // 11. Academy Holidays table for working-day delivery calculation
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_academy_holidays\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`academy_id\` INT DEFAULT NULL,
              \`holiday_date\` DATE NOT NULL,
              \`title\` VARCHAR(150) NOT NULL,
              \`status\` TINYINT NOT NULL DEFAULT 1,
              \`is_deleted\` TINYINT NOT NULL DEFAULT 0,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              UNIQUE KEY \`uniq_academy_holiday\` (\`academy_id\`, \`holiday_date\`),
              KEY \`idx_holiday_date\` (\`holiday_date\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // 11b. Shared Global Stock Ledger (monthly restocks & academy-wise sales tracking)
        await connection.query(`
            CREATE TABLE IF NOT EXISTS \`cst_product_stock_ledger\` (
              \`id\` INT NOT NULL AUTO_INCREMENT,
              \`product_id\` INT NOT NULL,
              \`entry_type\` ENUM('INITIAL','ADD_STOCK','ADJUSTMENT','SALE','CANCEL_RESTORE') NOT NULL,
              \`quantity_change\` INT NOT NULL,
              \`previous_quantity\` INT NOT NULL DEFAULT 0,
              \`balance_after\` INT NOT NULL DEFAULT 0,
              \`low_stock_alert\` INT DEFAULT NULL,
              \`stock_month\` VARCHAR(7) NOT NULL,
              \`academy_id\` INT DEFAULT NULL,
              \`branch_id\` INT DEFAULT NULL,
              \`order_id\` INT DEFAULT NULL,
              \`order_no\` VARCHAR(60) DEFAULT NULL,
              \`notes\` VARCHAR(255) DEFAULT NULL,
              \`created_by\` INT DEFAULT NULL,
              \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              PRIMARY KEY (\`id\`),
              KEY \`idx_ledger_product_month\` (\`product_id\`, \`stock_month\`),
              KEY \`idx_ledger_academy\` (\`academy_id\`),
              KEY \`idx_ledger_branch\` (\`branch_id\`),
              KEY \`idx_ledger_order\` (\`order_id\`),
              KEY \`idx_ledger_created_at\` (\`created_at\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // Backfill shared stock_quantity from cst_product_stock (MAX instead of SUM across branches) and seed initial ledger
        try {
            await connection.query(`
                UPDATE cst_products p
                SET
                  p.stock_quantity = COALESCE(
                    (SELECT MAX(s.quantity) FROM cst_product_stock s WHERE s.product_id = p.id),
                    p.stock_quantity,
                    0
                  ),
                  p.low_stock_alert = COALESCE(
                    (SELECT MAX(s.low_stock_alert) FROM cst_product_stock s WHERE s.product_id = p.id),
                    p.low_stock_alert,
                    5
                  )
                WHERE p.is_deleted = 0
                  AND p.stock_quantity = 0
                  AND EXISTS (SELECT 1 FROM cst_product_stock s WHERE s.product_id = p.id AND s.quantity > 0)
            `);
            await connection.query(`
                INSERT INTO cst_product_stock_ledger (
                  product_id, entry_type, quantity_change, previous_quantity, balance_after,
                  low_stock_alert, stock_month, notes, created_by
                )
                SELECT
                  p.id,
                  'INITIAL',
                  p.stock_quantity,
                  0,
                  p.stock_quantity,
                  p.low_stock_alert,
                  DATE_FORMAT(COALESCE(p.updated_at, NOW()), '%Y-%m'),
                  'Initial shared global stock balance',
                  p.updated_by
                FROM cst_products p
                WHERE p.is_deleted = 0
                  AND p.stock_quantity > 0
                  AND NOT EXISTS (
                    SELECT 1 FROM cst_product_stock_ledger l WHERE l.product_id = p.id
                  )
            `);
        } catch (stockSyncErr) {
            console.warn("Shared stock ledger backfill warning:", stockSyncErr?.message);
        }

        // 12. Ensure Menus in cst_menu
        try {
            const [existingProductMaster] = await connection.query(
                "SELECT id FROM cst_menu WHERE menu_key = 'Product_Master' LIMIT 1"
            );
            const [existingParent] = await connection.query(
                "SELECT id FROM cst_menu WHERE menu_key = 'store-management' LIMIT 1"
            );
            let parentId = existingProductMaster?.[0]?.id || existingParent?.[0]?.id;

            if (!parentId) {
                const [insP] = await connection.query(`
                    INSERT INTO cst_menu (
                      parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                      menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                    ) VALUES (NULL, 'Product_Master', 'Product Master', 'Product Master', 'shopping-bag', '/next_panel/products', 'header', 9, 1, 1, 1, 0)
                `);
                parentId = insP.insertId;
            }

            if (parentId) {
                const children = [
                    { key: "product-categories", name: "Product categories", title: "Product categories", icon: "folder-tree", url: "/next_panel/product-categories", order: 1 },
                    { key: "products", name: "Products", title: "Products", icon: "package", url: "/next_panel/products", order: 2 },
                    { key: "product-images", name: "Product Images", title: "Product Images", icon: "images", url: "/next_panel/product-images", order: 3 },
                    { key: "product-stock", name: "Inventory / Stock", title: "Inventory", icon: "layers", url: "/next_panel/product-stock", order: 4 },
                    { key: "product-stock-ledger", name: "Stock & Sales Ledger", title: "Stock & Sales Ledger", icon: "bar-chart-3", url: "/next_panel/product-stock-ledger", order: 5 },
                    { key: "orders", name: "Orders", title: "Orders", icon: "shopping-cart", url: "/next_panel/orders", order: 6 },
                    { key: "order-payments", name: "Order Payments", title: "Order Payments", icon: "credit-card", url: "/next_panel/order-payments", order: 7 },
                ];

                for (const child of children) {
                    const [cExists] = await connection.query(
                        "SELECT id FROM cst_menu WHERE menu_key = ? OR menu_url = ? OR menu_url = ? LIMIT 1",
                        [child.key, child.url, child.url.replace(/^\//, "")]
                    );

                    let childMenuId = cExists?.[0]?.id;
                    if (!childMenuId) {
                        const [insC] = await connection.query(`
                            INSERT INTO cst_menu (
                              parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                              menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                            ) VALUES (?, ?, ?, ?, ?, ?, 'link', ?, 1, 1, 1, 0)
                        `, [parentId, child.key, child.name, child.title, child.icon, child.url, child.order]);
                        childMenuId = insC.insertId;
                    }

                    if (childMenuId) {
                        await connection.query(`
                            INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                            SELECT ?, id FROM cst_permissions WHERE status = 1
                        `, [childMenuId]);
                    }
                }
            }

            // Ensure top-level Super Admin menu: QR Receive Amount
            const [qrMenuExists] = await connection.query(
                "SELECT id FROM cst_menu WHERE menu_key = 'qr-receive-amount' OR menu_url = '/next_panel/qr-receive-amount' LIMIT 1"
            );
            let qrMenuId = qrMenuExists?.[0]?.id;
            if (!qrMenuId) {
                const [insQr] = await connection.query(`
                    INSERT INTO cst_menu (
                      parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                      menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                    ) VALUES (NULL, 'qr-receive-amount', 'QR Receive Amount', 'QR Receive Amount', 'qr-code', '/next_panel/qr-receive-amount', 'link', 10, 1, 1, 1, 0)
                `);
                qrMenuId = insQr.insertId;
            }
            if (qrMenuId) {
                await connection.query(`
                    INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                    SELECT ?, id FROM cst_permissions WHERE status = 1
                `, [qrMenuId]);
            }
        } catch (menuErr) {
            console.warn("ensureEcommerceTables menu warning:", menuErr?.message);
        }

    } catch (err) {
        globalThis._ecommerceInitializedV5 = false;
        console.error("ensureEcommerceTables error:", err);
    } finally {
        if (connection) connection.release();
    }
}
