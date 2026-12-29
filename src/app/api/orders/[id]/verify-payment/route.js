import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getAuthenticatedUser, verifyRecordAccess } from "@/app/components/lib/tenant-isolation";
import { notifyOrderPayment } from "@/app/components/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/orders/[id]/verify-payment
 * Confirm or reject an order payment:
 * - UPI_QR (PENDING_VERIFICATION): Super Admin ONLY (confirm or reject with reason).
 * - PAY_AT_BRANCH (PENDING): Super Admin or authorized branch/academy staff (Academy Admin, Branch Admin, Accountant).
 */
export async function POST(request, context) {
    await ensureEcommerceTables();

    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    let connection;
    try {
        const { id } = await context.params;
        const orderId = Number(id);
        if (!Number.isInteger(orderId) || orderId <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid order ID." },
                { status: 400 }
            );
        }

        const body = await request.json().catch(() => ({}));
        const action = String(body.action || "").trim().toLowerCase();
        const rejectionReason = String(body.rejection_reason || body.reason || "").trim();
        const transactionReference = String(
            body.transaction_reference || body.utr_number || body.transaction_no || ""
        ).trim();
        const remarks = String(body.remarks || body.notes || "").trim();

        if (action !== "confirm" && action !== "reject") {
            return NextResponse.json(
                { success: false, message: "action must be 'confirm' or 'reject'." },
                { status: 400 }
            );
        }

        if (action === "reject" && !rejectionReason) {
            return NextResponse.json(
                { success: false, message: "Rejection reason is required when rejecting a payment." },
                { status: 400 }
            );
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [orders] = await connection.execute(
            `SELECT * FROM cst_orders WHERE id = ? FOR UPDATE`,
            [orderId]
        );

        if (!orders || orders.length === 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Order not found." },
                { status: 404 }
            );
        }

        const order = orders[0];
        const methodUpper = String(order.payment_method || "").toUpperCase();
        const statusUpper = String(order.payment_status || "").toUpperCase();

        if (String(order.order_status || "").toLowerCase() === "cancelled") {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Cannot verify payment for a cancelled order." },
                { status: 400 }
            );
        }

        // Authorization rules
        if (methodUpper === "UPI_QR" || statusUpper === "PENDING_VERIFICATION") {
            if (!authUser.isSuperAdmin) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Forbidden: Only Super Admin can confirm or reject UPI / QR payments." },
                    { status: 403 }
                );
            }
        } else {
            const isAuthorizedStaff =
                authUser.isSuperAdmin ||
                authUser.isAcademyAdmin ||
                authUser.isBranchAdmin ||
                authUser.isAccountant;

            if (!isAuthorizedStaff) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Forbidden: Not authorized to confirm branch payments." },
                    { status: 403 }
                );
            }

            if (
                !authUser.isSuperAdmin &&
                !verifyRecordAccess(authUser, {
                    academy_id: order.academy_id,
                    branch_id: order.fulfillment_branch_id,
                })
            ) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Forbidden: Order belongs to another academy or branch." },
                    { status: 403 }
                );
            }

            if (action === "reject" && !authUser.isSuperAdmin) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Forbidden: Only Super Admin can reject payments." },
                    { status: 403 }
                );
            }
        }

        if (statusUpper === "PAID" && action === "confirm") {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Payment for this order is already marked as PAID." },
                { status: 400 }
            );
        }

        const effectiveRef = transactionReference || order.transaction_reference || null;
        const verifiedAtSql = new Date().toISOString().slice(0, 19).replace("T", " ");

        let nextPaymentStatus;
        let nextOrderStatus = order.order_status || "Pending";
        let historyRemark;

        if (action === "confirm") {
            nextPaymentStatus = "PAID";
            if (["Pending", "Processing"].includes(nextOrderStatus)) {
                nextOrderStatus = "Confirmed";
            }

            await connection.execute(
                `UPDATE cst_orders
                 SET payment_status = 'PAID',
                     order_status = ?,
                     transaction_reference = COALESCE(?, transaction_reference),
                     payment_verified_by = ?,
                     payment_verified_at = ?,
                     rejection_reason = NULL
                 WHERE id = ?`,
                [nextOrderStatus, effectiveRef, authUser.id, verifiedAtSql, orderId]
            );

            // Sync or insert into cst_order_payments
            const [existingPayRows] = await connection.execute(
                `SELECT id FROM cst_order_payments WHERE order_id = ? ORDER BY id DESC LIMIT 1`,
                [orderId]
            );
            if (existingPayRows.length > 0) {
                await connection.execute(
                    `UPDATE cst_order_payments
                     SET payment_status = 'PAID',
                         transaction_no = COALESCE(?, transaction_no),
                         utr_number = COALESCE(?, utr_number),
                         payment_verified_by = ?,
                         payment_verified_at = ?,
                         rejection_reason = NULL,
                         payment_date = ?,
                         notes = COALESCE(?, notes)
                     WHERE id = ?`,
                    [
                        effectiveRef,
                        effectiveRef,
                        authUser.id,
                        verifiedAtSql,
                        verifiedAtSql,
                        remarks || null,
                        existingPayRows[0].id,
                    ]
                );
            } else {
                await connection.execute(
                    `INSERT INTO cst_order_payments (
                        order_id, payment_method, payment_status, transaction_no, utr_number,
                        qr_code_id, payment_verified_by, payment_verified_at, amount, payment_date, notes
                     ) VALUES (?, ?, 'PAID', ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        orderId,
                        order.payment_method || "PAY_AT_BRANCH",
                        effectiveRef,
                        effectiveRef,
                        order.qr_code_id || null,
                        authUser.id,
                        verifiedAtSql,
                        Number(order.grand_total || 0),
                        verifiedAtSql,
                        remarks || `Confirmed by user #${authUser.id}`,
                    ]
                );
            }

            historyRemark =
                methodUpper === "UPI_QR"
                    ? `QR Payment confirmed (UTR: ${effectiveRef || "N/A"}). Payment Status: PAID. Order Status: ${nextOrderStatus}.`
                    : `Branch payment (${order.payment_method}) confirmed. Payment Status: PAID. Order Status: ${nextOrderStatus}.`;
        } else {
            nextPaymentStatus = "REJECTED";
            // Keep order_status separate as requested ("Payment Status and Order Status must be maintained separately")
            await connection.execute(
                `UPDATE cst_orders
                 SET payment_status = 'REJECTED',
                     payment_verified_by = ?,
                     payment_verified_at = ?,
                     rejection_reason = ?
                 WHERE id = ?`,
                [authUser.id, verifiedAtSql, rejectionReason, orderId]
            );

            const [existingPayRows] = await connection.execute(
                `SELECT id FROM cst_order_payments WHERE order_id = ? ORDER BY id DESC LIMIT 1`,
                [orderId]
            );
            if (existingPayRows.length > 0) {
                await connection.execute(
                    `UPDATE cst_order_payments
                     SET payment_status = 'REJECTED',
                         payment_verified_by = ?,
                         payment_verified_at = ?,
                         rejection_reason = ?,
                         notes = COALESCE(?, notes)
                     WHERE id = ?`,
                    [
                        authUser.id,
                        verifiedAtSql,
                        rejectionReason,
                        remarks || rejectionReason,
                        existingPayRows[0].id,
                    ]
                );
            } else {
                await connection.execute(
                    `INSERT INTO cst_order_payments (
                        order_id, payment_method, payment_status, transaction_no, utr_number,
                        qr_code_id, payment_verified_by, payment_verified_at, rejection_reason,
                        amount, payment_date, notes
                     ) VALUES (?, ?, 'REJECTED', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        orderId,
                        order.payment_method || "UPI_QR",
                        effectiveRef,
                        effectiveRef,
                        order.qr_code_id || null,
                        authUser.id,
                        verifiedAtSql,
                        rejectionReason,
                        Number(order.grand_total || 0),
                        verifiedAtSql,
                        remarks || rejectionReason,
                    ]
                );
            }

            historyRemark = `Payment REJECTED. Reason: ${rejectionReason}`;
        }

        try {
            await connection.execute(
                `INSERT INTO cst_order_status_history (
                    order_id, old_status, new_status, actor_type, actor_id, notes, remarks, created_at
                 ) VALUES (?, ?, ?, 'Academy User', ?, ?, ?, CURRENT_TIMESTAMP)`,
                [
                    orderId,
                    order.order_status,
                    nextOrderStatus,
                    authUser.id,
                    historyRemark,
                    historyRemark,
                ]
            );
        } catch (histErr) {
            console.warn("verify-payment history insert warning:", histErr?.message);
        }

        await connection.commit();

        if (action === "confirm") {
            try {
                await notifyOrderPayment({
                    orderId,
                    amount: Number(order.grand_total || 0),
                    paymentMethod: order.payment_method,
                    transactionNo: effectiveRef,
                    paymentDate: new Date(),
                    actorUserId: authUser.id,
                });
            } catch (_) {}
        }

        return NextResponse.json({
            success: true,
            message:
                action === "confirm"
                    ? `Payment confirmed for Order #${order.order_no}. Status: PAID / ${nextOrderStatus}.`
                    : `Payment rejected for Order #${order.order_no}.`,
            data: {
                order_id: orderId,
                order_no: order.order_no,
                payment_status: nextPaymentStatus,
                order_status: nextOrderStatus,
                transaction_reference: effectiveRef,
                payment_verified_by: authUser.id,
                payment_verified_at: verifiedAtSql,
                rejection_reason: action === "reject" ? rejectionReason : null,
            },
        });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("POST /api/orders/[id]/verify-payment error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to verify order payment." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
