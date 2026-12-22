import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

const ADMIN_RECIPIENT_WHERE = `(
    u.user_type IN ('2', '3')
    OR LOWER(REPLACE(REPLACE(REPLACE(u.user_type, '_', ''), ' ', ''), '-', '')) LIKE '%academyadmin%'
    OR LOWER(REPLACE(REPLACE(REPLACE(u.user_type, '_', ''), ' ', ''), '-', '')) LIKE '%branchadmin%'
    OR EXISTS (
        SELECT 1
        FROM cst_user_roles ur
        INNER JOIN cst_roles r ON r.id = ur.role_id
        WHERE ur.user_id = u.id
          AND (
              r.id IN (2, 3)
              OR LOWER(REPLACE(REPLACE(REPLACE(r.role_name, '_', ''), ' ', ''), '-', '')) LIKE '%academyadmin%'
              OR LOWER(REPLACE(REPLACE(REPLACE(r.role_name, '_', ''), ' ', ''), '-', '')) LIKE '%branchadmin%'
          )
    )
)`;

export async function GET(request) {
    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin can list academy and branch admins." },
                { status: 403 }
            );
        }

        const [rows] = await pool.query(
            `SELECT
                u.id,
                u.first_name,
                u.last_name,
                u.email,
                u.phone,
                u.user_type,
                u.academy_id,
                a.academy_name,
                u.branch_id,
                b.branch_name,
                CASE
                    WHEN LOWER(REPLACE(REPLACE(REPLACE(u.user_type, '_', ''), ' ', ''), '-', '')) LIKE '%branchadmin%'
                      OR u.user_type = '3'
                      OR EXISTS (
                          SELECT 1
                          FROM cst_user_roles ur
                          INNER JOIN cst_roles r ON r.id = ur.role_id
                          WHERE ur.user_id = u.id
                            AND (
                                r.id = 3
                                OR LOWER(REPLACE(REPLACE(REPLACE(r.role_name, '_', ''), ' ', ''), '-', '')) LIKE '%branchadmin%'
                            )
                      )
                    THEN 'Branch Admin'
                    ELSE 'Academy Admin'
                END AS admin_role
             FROM cst_users u
             LEFT JOIN cst_academy a ON a.id = u.academy_id
             LEFT JOIN cst_branch b ON b.id = u.branch_id
             WHERE u.status = 1
               AND u.is_deleted = 0
               AND ${ADMIN_RECIPIENT_WHERE}
             ORDER BY a.academy_name ASC, b.branch_name ASC, u.first_name ASC, u.last_name ASC`
        );

        return NextResponse.json({ success: true, data: rows });
    } catch (error) {
        console.error("GET /api/message-center/admin-recipients error:", error);
        return NextResponse.json(
            { success: false, message: error.message || "Failed to fetch admin recipients." },
            { status: 500 }
        );
    }
}
