import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { encryptQrImageBuffer, validateQrUploadFile } from "@/app/components/lib/qr-crypto";
import { recordQrAuditHistory } from "@/app/components/lib/subscription-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PUT /api/saas-qr/[id]
 * Super Admin ONLY: Update QR metadata or replace an inactive QR code's encrypted image.
 */
export async function PUT(request, { params }) {
    let conn;
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin can modify QR codes." },
                { status: 403 }
            );
        }

        const { id } = await params;
        const qrId = Number(id);
        if (!Number.isInteger(qrId) || qrId <= 0) {
            return NextResponse.json({ success: false, message: "Invalid QR code ID." }, { status: 400 });
        }

        const contentType = String(request.headers.get("content-type") || "").toLowerCase();
        let title;
        let accountName;
        let upiId;
        let replacementFile = null;

        if (contentType.includes("multipart/form-data")) {
            const fd = await request.formData();
            title = fd.has("title") ? String(fd.get("title") || "").trim() : undefined;
            accountName = fd.has("account_name") ? String(fd.get("account_name") || "").trim() : undefined;
            upiId = fd.has("upi_id") ? String(fd.get("upi_id") || "").trim() : undefined;
            const f = fd.get("qr_image");
            if (f && typeof f === "object" && f.size > 0) {
                replacementFile = f;
            }
        } else {
            const body = await request.json();
            title = body.title !== undefined ? String(body.title || "").trim() : undefined;
            accountName = body.account_name !== undefined ? String(body.account_name || "").trim() : undefined;
            upiId = body.upi_id !== undefined ? String(body.upi_id || "").trim() : undefined;
        }

        conn = await pool.getConnection();
        await conn.beginTransaction();

        const [rows] = await conn.query(
            "SELECT id, title, account_name, upi_id, is_active FROM cst_saas_payment_qr WHERE id = ? AND is_deleted = 0 LIMIT 1 FOR UPDATE",
            [qrId]
        );
        if (!rows || rows.length === 0) {
            await conn.rollback();
            return NextResponse.json({ success: false, message: "QR code not found." }, { status: 404 });
        }

        const existing = rows[0];
        const nextTitle = title !== undefined ? title : existing.title;
        if (!nextTitle) {
            await conn.rollback();
            return NextResponse.json({ success: false, message: "QR Code Title/Name is required." }, { status: 400 });
        }

        const nextAccount = accountName !== undefined ? (accountName || null) : existing.account_name;
        const nextUpi = upiId !== undefined ? (upiId || null) : existing.upi_id;

        if (replacementFile) {
            if (Number(existing.is_active) === 1) {
                await conn.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: "Cannot replace image of the currently active QR code. Upload a new QR code and activate it, or deactivate this QR first.",
                    },
                    { status: 400 }
                );
            }

            const validated = await validateQrUploadFile(replacementFile);
            if (!validated.ok) {
                await conn.rollback();
                return NextResponse.json({ success: false, message: validated.message }, { status: 400 });
            }

            const { encryptedBuffer, encryptionVersion } = encryptQrImageBuffer(validated.buffer, {
                mimeType: validated.mimeType,
            });

            await conn.query(
                `UPDATE cst_saas_payment_qr
                 SET title = ?, account_name = ?, upi_id = ?, mime_type = ?, original_filename = ?, file_size_bytes = ?, encrypted_image_data = ?, encryption_version = ?, updated_by = ?, updated_at = NOW()
                 WHERE id = ?`,
                [
                    nextTitle,
                    nextAccount,
                    nextUpi,
                    validated.mimeType,
                    validated.originalFilename,
                    validated.sizeBytes,
                    encryptedBuffer,
                    encryptionVersion,
                    user.id,
                    qrId,
                ]
            );

            await recordQrAuditHistory({
                connection: conn,
                qrCodeId: qrId,
                action: "replaced",
                actorId: user.id,
                remarks: `Replaced inactive QR image & details for "${nextTitle}"`,
                metadata: { mime_type: validated.mimeType, size_bytes: validated.sizeBytes },
            });
        } else {
            await conn.query(
                `UPDATE cst_saas_payment_qr
                 SET title = ?, account_name = ?, upi_id = ?, updated_by = ?, updated_at = NOW()
                 WHERE id = ?`,
                [nextTitle, nextAccount, nextUpi, user.id, qrId]
            );

            await recordQrAuditHistory({
                connection: conn,
                qrCodeId: qrId,
                action: "updated",
                actorId: user.id,
                remarks: `Updated QR metadata for "${nextTitle}"`,
            });
        }

        await conn.commit();
        return NextResponse.json({
            success: true,
            message: replacementFile ? "Inactive QR code replaced successfully." : "QR code updated successfully.",
        });
    } catch (error) {
        if (conn) {
            try {
                await conn.rollback();
            } catch (_) {}
        }
        console.error("PUT /api/saas-qr/[id] error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update QR code." },
            { status: 500 }
        );
    } finally {
        if (conn) conn.release();
    }
}

/**
 * PATCH /api/saas-qr/[id]
 * Super Admin ONLY: Activate or Deactivate a QR code.
 * Enforces single-active-QR business rule transactionally AND via DB unique singleton constraint.
 */
export async function PATCH(request, { params }) {
    let conn;
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin can activate or deactivate QR codes." },
                { status: 403 }
            );
        }

        const { id } = await params;
        const qrId = Number(id);
        if (!Number.isInteger(qrId) || qrId <= 0) {
            return NextResponse.json({ success: false, message: "Invalid QR code ID." }, { status: 400 });
        }

        const body = await request.json();
        const action = String(body.action || "").trim().toLowerCase();
        const remarks = String(body.remarks || "").trim();

        if (!["activate", "deactivate"].includes(action)) {
            return NextResponse.json(
                { success: false, message: "Action must be 'activate' or 'deactivate'." },
                { status: 400 }
            );
        }

        conn = await pool.getConnection();
        await conn.beginTransaction();

        const [targetRows] = await conn.query(
            "SELECT id, title, is_active FROM cst_saas_payment_qr WHERE id = ? AND is_deleted = 0 LIMIT 1 FOR UPDATE",
            [qrId]
        );
        if (!targetRows || targetRows.length === 0) {
            await conn.rollback();
            return NextResponse.json({ success: false, message: "QR code not found." }, { status: 404 });
        }
        const target = targetRows[0];

        if (action === "deactivate") {
            if (Number(target.is_active) === 0) {
                await conn.rollback();
                return NextResponse.json({
                    success: true,
                    message: `QR code "${target.title}" is already inactive.`,
                });
            }

            await conn.query(
                "UPDATE cst_saas_payment_qr SET is_active = 0, updated_by = ?, updated_at = NOW() WHERE id = ?",
                [user.id, qrId]
            );
            await recordQrAuditHistory({
                connection: conn,
                qrCodeId: qrId,
                action: "deactivated",
                actorId: user.id,
                remarks: remarks || `Deactivated QR "${target.title}"`,
            });

            await conn.commit();
            return NextResponse.json({
                success: true,
                message: `QR code "${target.title}" deactivated.`,
            });
        }

        // action === "activate": lock & deactivate any currently active QR first
        const [prevActives] = await conn.query(
            "SELECT id, title FROM cst_saas_payment_qr WHERE is_active = 1 AND is_deleted = 0 AND id != ? FOR UPDATE",
            [qrId]
        );

        if (prevActives.length > 0) {
            await conn.query(
                "UPDATE cst_saas_payment_qr SET is_active = 0, updated_by = ?, updated_at = NOW() WHERE is_active = 1 AND is_deleted = 0 AND id != ?",
                [user.id, qrId]
            );
            for (const prev of prevActives) {
                await recordQrAuditHistory({
                    connection: conn,
                    qrCodeId: prev.id,
                    action: "deactivated",
                    actorId: user.id,
                    remarks: `Auto-deactivated upon activating "${target.title}"`,
                });
            }
        }

        await conn.query(
            "UPDATE cst_saas_payment_qr SET is_active = 1, updated_by = ?, updated_at = NOW() WHERE id = ?",
            [user.id, qrId]
        );

        await recordQrAuditHistory({
            connection: conn,
            qrCodeId: qrId,
            action: "activated",
            actorId: user.id,
            remarks: remarks || `Activated QR "${target.title}"`,
        });

        await conn.commit();
        return NextResponse.json({
            success: true,
            message: `QR code "${target.title}" is now the single active payment QR across the platform.`,
        });
    } catch (error) {
        if (conn) {
            try {
                await conn.rollback();
            } catch (_) {}
        }
        console.error("PATCH /api/saas-qr/[id] error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update QR activation status." },
            { status: 500 }
        );
    } finally {
        if (conn) conn.release();
    }
}

/**
 * DELETE /api/saas-qr/[id]
 * Super Admin ONLY: Soft delete an INACTIVE QR code. Active QR cannot be deleted directly.
 */
export async function DELETE(request, { params }) {
    let conn;
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin can delete QR codes." },
                { status: 403 }
            );
        }

        const { id } = await params;
        const qrId = Number(id);
        if (!Number.isInteger(qrId) || qrId <= 0) {
            return NextResponse.json({ success: false, message: "Invalid QR code ID." }, { status: 400 });
        }

        conn = await pool.getConnection();
        await conn.beginTransaction();

        const [rows] = await conn.query(
            "SELECT id, title, is_active FROM cst_saas_payment_qr WHERE id = ? AND is_deleted = 0 LIMIT 1 FOR UPDATE",
            [qrId]
        );
        if (!rows || rows.length === 0) {
            await conn.rollback();
            return NextResponse.json({ success: false, message: "QR code not found." }, { status: 404 });
        }
        const qr = rows[0];

        if (Number(qr.is_active) === 1) {
            await conn.rollback();
            return NextResponse.json(
                { success: false, message: "Cannot delete the currently active QR code. Please deactivate it first." },
                { status: 400 }
            );
        }

        await conn.query(
            "UPDATE cst_saas_payment_qr SET is_deleted = 1, is_active = 0, updated_by = ?, updated_at = NOW() WHERE id = ?",
            [user.id, qrId]
        );

        await recordQrAuditHistory({
            connection: conn,
            qrCodeId: qrId,
            action: "deleted",
            actorId: user.id,
            remarks: `Deleted inactive QR "${qr.title}"`,
        });

        await conn.commit();
        return NextResponse.json({
            success: true,
            message: `QR code "${qr.title}" deleted successfully.`,
        });
    } catch (error) {
        if (conn) {
            try {
                await conn.rollback();
            } catch (_) {}
        }
        console.error("DELETE /api/saas-qr/[id] error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to delete QR code." },
            { status: 500 }
        );
    } finally {
        if (conn) conn.release();
    }
}
