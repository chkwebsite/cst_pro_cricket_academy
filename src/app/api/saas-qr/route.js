import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { encryptQrImageBuffer, validateQrUploadFile } from "@/app/components/lib/qr-crypto";
import { recordQrAuditHistory } from "@/app/components/lib/subscription-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function mapQrRow(row) {
    return {
        id: Number(row.id),
        title: row.title,
        account_name: row.account_name || "",
        upi_id: row.upi_id || "",
        mime_type: row.mime_type,
        original_filename: row.original_filename || "",
        file_size_bytes: Number(row.file_size_bytes || 0),
        is_active: Number(row.is_active) === 1,
        created_by: row.created_by ? Number(row.created_by) : null,
        updated_by: row.updated_by ? Number(row.updated_by) : null,
        created_by_name: [row.created_by_first, row.created_by_last].filter(Boolean).join(" ") || "Super Admin",
        updated_by_name: [row.updated_by_first, row.updated_by_last].filter(Boolean).join(" ") || null,
        created_at: row.created_at,
        updated_at: row.updated_at,
        image_url: `/api/saas-qr/${row.id}/image?v=${encodeURIComponent(String(row.updated_at || row.id))}`,
    };
}

/**
 * GET /api/saas-qr
 * Super Admin ONLY: List all QR codes (metadata only, never ciphertext/keys) and audit history.
 */
export async function GET(request) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin can access QR Code Management." },
                { status: 403 }
            );
        }

        const [rows] = await pool.query(
            `SELECT
                q.id, q.title, q.account_name, q.upi_id, q.mime_type,
                q.original_filename, q.file_size_bytes, q.is_active,
                q.created_by, q.updated_by, q.created_at, q.updated_at,
                cu.first_name AS created_by_first, cu.last_name AS created_by_last,
                uu.first_name AS updated_by_first, uu.last_name AS updated_by_last
             FROM cst_saas_payment_qr q
             LEFT JOIN cst_users cu ON cu.id = q.created_by
             LEFT JOIN cst_users uu ON uu.id = q.updated_by
             WHERE q.is_deleted = 0
             ORDER BY q.is_active DESC, q.id DESC`
        );

        const [historyRows] = await pool.query(
            `SELECT
                h.id, h.qr_code_id, h.action, h.actor_id, h.remarks, h.metadata, h.created_at,
                q.title AS qr_title,
                u.first_name AS actor_first, u.last_name AS actor_last
             FROM cst_saas_payment_qr_history h
             LEFT JOIN cst_saas_payment_qr q ON q.id = h.qr_code_id
             LEFT JOIN cst_users u ON u.id = h.actor_id
             ORDER BY h.id DESC
             LIMIT 100`
        );

        const qrCodes = rows.map(mapQrRow);
        const activeQr = qrCodes.find((q) => q.is_active) || null;
        const history = historyRows.map((h) => {
            let meta = h.metadata;
            if (typeof meta === "string") {
                try {
                    meta = JSON.parse(meta);
                } catch {
                    meta = null;
                }
            }
            return {
                id: Number(h.id),
                qr_code_id: Number(h.qr_code_id),
                qr_title: h.qr_title || `QR #${h.qr_code_id}`,
                action: h.action,
                actor_name: [h.actor_first, h.actor_last].filter(Boolean).join(" ") || "Super Admin",
                remarks: h.remarks || "",
                metadata: meta,
                created_at: h.created_at,
            };
        });

        return NextResponse.json({
            success: true,
            data: qrCodes,
            active_qr: activeQr,
            history,
            count: qrCodes.length,
        });
    } catch (error) {
        console.error("GET /api/saas-qr error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to load QR codes." },
            { status: 500 }
        );
    }
}

/**
 * POST /api/saas-qr
 * Super Admin ONLY: Upload & encrypt a new SaaS Payment QR Code image (AES-256-GCM).
 */
export async function POST(request) {
    let conn;
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin can upload payment QR codes." },
                { status: 403 }
            );
        }

        const formData = await request.formData();
        const title = String(formData.get("title") || "").trim();
        const accountName = String(formData.get("account_name") || "").trim();
        const upiId = String(formData.get("upi_id") || "").trim();
        const activateRaw = String(formData.get("activate_now") || "0").trim().toLowerCase();
        const activateNow = activateRaw === "1" || activateRaw === "true" || activateRaw === "yes";
        const file = formData.get("qr_image");

        if (!title) {
            return NextResponse.json(
                { success: false, message: "QR Code Title/Name is required." },
                { status: 400 }
            );
        }

        if (title.length > 150) {
            return NextResponse.json(
                { success: false, message: "QR Code Title must not exceed 150 characters." },
                { status: 400 }
            );
        }

        const validated = await validateQrUploadFile(file);
        if (!validated.ok) {
            return NextResponse.json(
                { success: false, message: validated.message },
                { status: 400 }
            );
        }

        const { encryptedBuffer, encryptionVersion } = encryptQrImageBuffer(validated.buffer, {
            mimeType: validated.mimeType,
        });

        conn = await pool.getConnection();
        await conn.beginTransaction();

        if (activateNow) {
            const [prevActive] = await conn.query(
                "SELECT id, title FROM cst_saas_payment_qr WHERE is_active = 1 AND is_deleted = 0 FOR UPDATE"
            );
            if (prevActive.length > 0) {
                await conn.query(
                    "UPDATE cst_saas_payment_qr SET is_active = 0, updated_by = ?, updated_at = NOW() WHERE is_active = 1 AND is_deleted = 0",
                    [user.id]
                );
                for (const prev of prevActive) {
                    await recordQrAuditHistory({
                        connection: conn,
                        qrCodeId: prev.id,
                        action: "deactivated",
                        actorId: user.id,
                        remarks: `Automatically deactivated when "${title}" was uploaded and activated`,
                    });
                }
            }
        }

        const [insertRes] = await conn.query(
            `INSERT INTO cst_saas_payment_qr
             (title, account_name, upi_id, mime_type, original_filename, file_size_bytes, encrypted_image_data, encryption_version, is_active, created_by, updated_by, created_at, updated_at, is_deleted)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), 0)`,
            [
                title,
                accountName || null,
                upiId || null,
                validated.mimeType,
                validated.originalFilename,
                validated.sizeBytes,
                encryptedBuffer,
                encryptionVersion,
                activateNow ? 1 : 0,
                user.id,
                user.id,
            ]
        );

        const newId = insertRes.insertId;

        await recordQrAuditHistory({
            connection: conn,
            qrCodeId: newId,
            action: "uploaded",
            actorId: user.id,
            remarks: `Uploaded encrypted QR "${title}" (${validated.mimeType}, ${validated.sizeBytes} bytes)`,
            metadata: { account_name: accountName || null, upi_id: upiId || null },
        });

        if (activateNow) {
            await recordQrAuditHistory({
                connection: conn,
                qrCodeId: newId,
                action: "activated",
                actorId: user.id,
                remarks: `Activated QR "${title}" immediately on upload`,
            });
        }

        await conn.commit();

        return NextResponse.json(
            {
                success: true,
                message: activateNow
                    ? `QR code "${title}" uploaded, encrypted, and activated successfully.`
                    : `QR code "${title}" uploaded and encrypted securely.`,
                data: {
                    id: newId,
                    title,
                    account_name: accountName,
                    upi_id: upiId,
                    mime_type: validated.mimeType,
                    file_size_bytes: validated.sizeBytes,
                    is_active: activateNow,
                    image_url: `/api/saas-qr/${newId}/image?v=${Date.now()}`,
                },
            },
            { status: 201 }
        );
    } catch (error) {
        if (conn) {
            try {
                await conn.rollback();
            } catch (_) {}
        }
        console.error("POST /api/saas-qr error:", error);
        return NextResponse.json(
            { success: false, message: error?.message || "Failed to upload QR code." },
            { status: 500 }
        );
    } finally {
        if (conn) conn.release();
    }
}
