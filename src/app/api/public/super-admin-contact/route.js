import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";

export const dynamic = "force-dynamic";

const DEFAULT_PRIMARY_PHONE = "8285831503";
const ALTERNATE_PHONE = "9971109868";

/**
 * GET /api/public/super-admin-contact
 * Public endpoint returning the registered Super Admin phone number and
 * alternate onboarding helpline for paid subscription inquiries.
 */
export async function GET() {
    let connection;
    try {
        connection = await pool.getConnection();

        const [rows] = await connection.query(
            `SELECT
                u.phone,
                u.first_name,
                u.last_name
             FROM cst_users u
             LEFT JOIN cst_user_roles ur ON ur.user_id = u.id
             LEFT JOIN cst_roles r ON r.id = ur.role_id
             WHERE u.is_deleted = 0
               AND u.status = 1
               AND u.phone IS NOT NULL
               AND TRIM(u.phone) != ''
               AND (
                   LOWER(TRIM(COALESCE(u.user_type, ''))) LIKE '%super%'
                   OR LOWER(TRIM(COALESCE(r.role_name, ''))) LIKE '%super%'
                   OR r.id = 1
               )
             ORDER BY
               (LOWER(TRIM(COALESCE(u.user_type, ''))) = 'super admin') DESC,
               (r.id = 1) DESC,
               u.id ASC
             LIMIT 1`
        );

        const primaryPhone = rows.length > 0 && rows[0].phone
            ? String(rows[0].phone).trim()
            : DEFAULT_PRIMARY_PHONE;

        return NextResponse.json({
            success: true,
            data: {
                phone: primaryPhone,
                alternate_phone: ALTERNATE_PHONE,
            },
        });
    } catch (error) {
        console.error("GET /api/public/super-admin-contact error:", error);
        return NextResponse.json({
            success: true,
            data: {
                phone: DEFAULT_PRIMARY_PHONE,
                alternate_phone: ALTERNATE_PHONE,
            },
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
}
