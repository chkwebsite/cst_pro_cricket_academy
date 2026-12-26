import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import {
    addDays,
    formatDateToYMD,
    generateInvoiceNumber,
    generateTransactionId,
    isPaidSubscriptionPlan,
    normalizeSubscriptionPaymentMode,
    recordSubscriptionHistory,
    renewSubscription,
    submitSubscriptionPaymentRequest,
} from "@/app/components/lib/subscription-service";

export const dynamic = "force-dynamic";

/**
 * POST /api/subscription-extend
 * Extend an academy subscription (preserving days extension OR paid plan + payment mode recording):
 * - Super Admin: Applies extension immediately and saves payment mode / record
 * - Academy Admin / Branch Admin: Submits pending extension payment request (no auto-activation)
 */
export async function POST(request) {
    let conn;
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin && !user.isAcademyAdmin && !user.isBranchAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin, Academy Admin, or Branch Admin can extend subscriptions." },
                { status: 403 }
            );
        }

        const body = await request.json();
        const {
            academy_id,
            plan_id = null,
            extension_days = 0,
            payment_mode = "manual",
            payment_reference = null,
            transaction_id = null,
            qr_code_id = null,
            amount = null,
            remarks = "Subscription extension",
        } = body;

        const targetAcademyId = user.isSuperAdmin ? Number(academy_id) : Number(user.academy_id);
        if (!targetAcademyId) {
            return NextResponse.json({ success: false, message: "Target Academy ID is required." }, { status: 400 });
        }

        if (!user.isSuperAdmin && academy_id && Number(academy_id) !== Number(user.academy_id)) {
            return NextResponse.json(
                { success: false, message: "Forbidden: You cannot extend other academies." },
                { status: 403 }
            );
        }

        const normalizedMode = normalizeSubscriptionPaymentMode(payment_mode);
        if (!normalizedMode) {
            return NextResponse.json(
                { success: false, message: "Invalid payment mode. Choose Manual/Cash or QR Code." },
                { status: 400 }
            );
        }

        const daysNum = Number(extension_days || 0);
        const hasPlan = Boolean(plan_id);
        if (!hasPlan && (!Number.isFinite(daysNum) || daysNum <= 0)) {
            return NextResponse.json(
                { success: false, message: "Select a paid subscription plan or enter valid extension days (> 0)." },
                { status: 400 }
            );
        }

        if (hasPlan) {
            const [planRows] = await pool.query(
                "SELECT * FROM cst_subscription_plans WHERE id = ? AND is_deleted = 0 AND status = 1 LIMIT 1",
                [Number(plan_id)]
            );
            if (!planRows || planRows.length === 0) {
                return NextResponse.json({ success: false, message: "Subscription plan not found or inactive." }, { status: 400 });
            }
            if (!isPaidSubscriptionPlan(planRows[0])) {
                return NextResponse.json({ success: false, message: "Free plans cannot be used for subscription extension." }, { status: 400 });
            }
        }

        const refValue = payment_reference || transaction_id || null;

        if (!user.isSuperAdmin) {
            const pendingResult = await submitSubscriptionPaymentRequest({
                academyId: targetAcademyId,
                planId: hasPlan ? Number(plan_id) : null,
                paymentMode: normalizedMode,
                paymentReference: refValue,
                qrCodeId: qr_code_id ? Number(qr_code_id) : null,
                requestType: "extension",
                extensionDays: daysNum > 0 ? daysNum : null,
                remarks,
                requestedBy: user.id,
                branchId: user.branch_id || null,
            });

            return NextResponse.json(
                {
                    success: true,
                    message: `Extension payment request submitted (${pendingResult.invoice_number}). Pending Super Admin verification.`,
                    data: pendingResult,
                },
                { status: 201 }
            );
        }

        // Super Admin: if a paid plan was chosen without custom days-only override, extend via plan cycle + optional extra days
        if (hasPlan && daysNum <= 0) {
            const result = await renewSubscription({
                academyId: targetAcademyId,
                planId: Number(plan_id),
                paymentMode: normalizedMode,
                transactionId: refValue,
                paymentReference: refValue,
                qrCodeId: qr_code_id ? Number(qr_code_id) : null,
                amount: amount !== null && amount !== undefined ? Number(amount) : null,
                remarks,
                createdBy: user.id,
                branchId: user.branch_id || null,
                requestType: "extension",
            });

            return NextResponse.json({
                success: true,
                message: `Subscription extended successfully using ${result.plan_name}.`,
                data: result,
            });
        }

        // Super Admin custom days extension (+ optional payment record)
        conn = await pool.getConnection();
        await conn.beginTransaction();

        const [subs] = await conn.query(
            "SELECT * FROM cst_academy_subscriptions WHERE academy_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE",
            [targetAcademyId]
        );
        if (!subs || subs.length === 0) {
            await conn.rollback();
            return NextResponse.json(
                { success: false, message: "No existing subscription found for this academy. Assign a paid plan first." },
                { status: 400 }
            );
        }
        const prev = subs[0];
        const todayStr = formatDateToYMD(new Date());
        const baseEnd = formatDateToYMD(prev.subscription_end_date) >= todayStr
            ? formatDateToYMD(prev.subscription_end_date)
            : todayStr;
        const newEndDate = addDays(baseEnd, daysNum);
        const newGraceEndDate = addDays(newEndDate, prev.grace_period_days || 5);

        await conn.query(
            `UPDATE cst_academy_subscriptions
             SET subscription_status = 'active', subscription_end_date = ?, grace_end_date = ?,
                 remarks = CONCAT(IFNULL(remarks, ''), ' | ', ?), updated_at = NOW()
             WHERE id = ?`,
            [newEndDate, newGraceEndDate, remarks || `Extended by ${daysNum} days`, prev.id]
        );

        await conn.query("UPDATE cst_academy SET status = 1, updated_at = NOW() WHERE id = ?", [targetAcademyId]);

        const finalAmount = amount !== null && amount !== undefined ? Number(amount) : 0;
        const invoiceNo = generateInvoiceNumber(targetAcademyId);
        const txnId = refValue || generateTransactionId();

        await conn.query(
            `INSERT INTO cst_subscription_payments
             (academy_id, subscription_id, plan_id, request_type, transaction_id, invoice_number, amount, transaction_amount, payment_mode, payment_reference, qr_code_id, payment_date, transaction_date, payment_status, verified_by, verified_at, requested_by, branch_id, extension_days, remarks, created_at, updated_at)
             VALUES (?, ?, ?, 'extension', ?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), 'approved', ?, NOW(), ?, ?, ?, ?, NOW(), NOW())`,
            [
                targetAcademyId,
                prev.id,
                hasPlan ? Number(plan_id) : prev.plan_id,
                txnId,
                invoiceNo,
                finalAmount,
                finalAmount,
                normalizedMode,
                refValue,
                qr_code_id ? Number(qr_code_id) : null,
                user.id,
                user.id,
                user.branch_id || null,
                daysNum,
                remarks || `Extended subscription by ${daysNum} days`,
            ]
        );

        await recordSubscriptionHistory({
            connection: conn,
            academyId: targetAcademyId,
            subscriptionId: prev.id,
            eventType: "expiry_extended",
            planId: hasPlan ? Number(plan_id) : prev.plan_id,
            previousValues: {
                subscription_status: prev.subscription_status,
                subscription_end_date: formatDateToYMD(prev.subscription_end_date),
            },
            newValues: {
                subscription_status: "active",
                subscription_end_date: newEndDate,
                grace_end_date: newGraceEndDate,
                payment_mode: normalizedMode,
                extension_days: daysNum,
                amount: finalAmount,
                invoice_number: invoiceNo,
            },
            changedBy: user.id,
            remarks: remarks || `Extended subscription by ${daysNum} days (${normalizedMode})`,
        });

        await conn.commit();

        return NextResponse.json({
            success: true,
            message: `Extended subscription by ${daysNum} day(s) until ${newEndDate}.`,
            data: {
                subscription_id: prev.id,
                subscription_end_date: newEndDate,
                grace_end_date: newGraceEndDate,
                payment_mode: normalizedMode,
                invoice_number: invoiceNo,
            },
        });
    } catch (error) {
        if (conn) {
            try {
                await conn.rollback();
            } catch (_) {}
        }
        console.error("POST /api/subscription-extend error:", error);
        const status = error?.statusCode || 500;
        return NextResponse.json(
            { success: false, message: status < 500 ? error.message : "Failed to extend subscription." },
            { status }
        );
    } finally {
        if (conn) conn.release();
    }
}
