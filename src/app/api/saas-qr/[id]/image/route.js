import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { decryptQrImageBuffer } from "@/app/components/lib/qr-crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/saas-qr/[id]/image
 * Server-side authenticated decryption endpoint:
 * - Super Admin can preview any non-deleted QR (active or inactive in QR Management).
 * - Academy Admin / Branch Admin can ONLY view if the specified QR is currently active.
 */
export async function GET(request, { params }) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin && !user.isAcademyAdmin && !user.isBranchAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Not authorized to access QR images." },
                { status: 403 }
            );
        }

        const { id } = await params;
        const qrId = Number(id);
        if (!Number.isInteger(qrId) || qrId <= 0) {
            return NextResponse.json({ success: false, message: "Invalid QR ID." }, { status: 400 });
        }

        const [rows] = await pool.query(
            `SELECT id, mime_type, encrypted_image_data, is_active, is_deleted
             FROM cst_saas_payment_qr
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [qrId]
        );

        if (!rows || rows.length === 0) {
            return NextResponse.json({ success: false, message: "QR code not found." }, { status: 404 });
        }

        const row = rows[0];
        if (!user.isSuperAdmin && Number(row.is_active) !== 1) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Inactive QR codes cannot be displayed." },
                { status: 403 }
            );
        }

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
        console.error("GET /api/saas-qr/[id]/image error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to decrypt QR image." },
            { status: 500 }
        );
    }
}
