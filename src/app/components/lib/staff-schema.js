let staffEmailReady = false;

/**
 * Ensures cst_staff has the `email` column and active-only unique index (`is_deleted = 0`).
 * Runs at most once per process after verification.
 */
export async function ensureStaffEmailSchema(connection) {
    if (staffEmailReady) return;

    try {
        const [emailCols] = await connection.query("SHOW COLUMNS FROM cst_staff LIKE 'email'");
        if (emailCols.length === 0) {
            await connection.query(
                "ALTER TABLE cst_staff ADD COLUMN email VARCHAR(191) DEFAULT NULL AFTER last_name"
            );
        }

        const [activeCols] = await connection.query("SHOW COLUMNS FROM cst_staff LIKE 'active_email'");
        if (activeCols.length === 0) {
            await connection.query(
                `ALTER TABLE cst_staff
                 ADD COLUMN active_email VARCHAR(191)
                 GENERATED ALWAYS AS (
                    CASE
                        WHEN is_deleted = 0 AND email IS NOT NULL AND email <> '' THEN LOWER(TRIM(email))
                        ELSE NULL
                    END
                 ) VIRTUAL AFTER email`
            );
        }

        const [idxRows] = await connection.query(
            "SHOW INDEX FROM cst_staff WHERE Key_name = 'uq_staff_active_email'"
        );
        if (idxRows.length === 0) {
            await connection.query(
                "ALTER TABLE cst_staff ADD UNIQUE KEY uq_staff_active_email (active_email)"
            );
        }

        staffEmailReady = true;
    } catch (err) {
        console.warn("[StaffSchema] Non-fatal schema check warning:", err.message);
    }
}
