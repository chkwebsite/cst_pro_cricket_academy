import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/saas-qr/active
 * Protected endpoint for Super Admin, Academy Admin, and Branch Admin
 * to fetch metadata and protected image delivery URL for ONLY the currently active QR code.
 */
export async function GET(request) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin && !user.isAcademyAdmin && !user.isBranchAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: You are not authorized to access SaaS payment QR details." },
                { status: 403 }
            );
        }

        const [rows] = await pool.query(
            `SELECT id, title, account_name, upi_id, updated_at
             FROM cst_saas_payment_qr
             WHERE is_active = 1 AND is_deleted = 0
             ORDER BY id DESC
             LIMIT 1`
        );

        if (!rows || rows.length === 0) {
            return NextResponse.json({
                success: true,
                active: false,
                data: null,
                message: "No active QR payment code is currently available.",
            });
        }

        const qr = rows[0];
        const versionTag = encodeURIComponent(String(qr.updated_at || qr.id));

        return NextResponse.json({
            success: true,
            active: true,
            data: {
                id: Number(qr.id),
                title: qr.title,
                account_name: qr.account_name || "",
                upi_id: qr.upi_id || "",
                updated_at: qr.updated_at,
                image_url: `/api/saas-qr/active/image?v=${versionTag}`,
            },
        });
    } catch (error) {
        console.error("GET /api/saas-qr/active error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch active QR code." },
            { status: 500 }
        );
    }
}
