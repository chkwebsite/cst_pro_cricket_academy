import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { decryptQrImageBuffer } from "@/app/components/lib/qr-crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/saas-qr/active/image
 * Decrypts the single active QR code server-side and streams it only to authorized users.
 * Never returns inactive or deleted QR codes.
 */
export async function GET(request) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin && !user.isAcademyAdmin && !user.isBranchAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Not authorized to view SaaS payment QR image." },
                { status: 403 }
            );
        }

        const [rows] = await pool.query(
            `SELECT id, mime_type, encrypted_image_data
             FROM cst_saas_payment_qr
             WHERE is_active = 1 AND is_deleted = 0
             ORDER BY id DESC
             LIMIT 1`
        );

        if (!rows || rows.length === 0 || !rows[0].encrypted_image_data) {
            return NextResponse.json(
                { success: false, message: "Active payment QR image not found." },
                { status: 404 }
            );
        }

        const row = rows[0];
        const plainBuffer = decryptQrImageBuffer(Buffer.from(row.encrypted_image_data), {
            mimeType: row.mime_type,
        });

        return new NextResponse(plainBuffer, {
            status: 200,
            headers: {
                "Content-Type": row.mime_type || "image/png",
                "Content-Length": String(plainBuffer.length),
                "Cache-Control": "no-store, no-cache, must-revalidate, private",
                "Pragma": "no-cache",
                "X-Content-Type-Options": "nosniff",
            },
        });
    } catch (error) {
        console.error("GET /api/saas-qr/active/image error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to decrypt or deliver active QR image." },
            { status: 500 }
        );
    }
}
