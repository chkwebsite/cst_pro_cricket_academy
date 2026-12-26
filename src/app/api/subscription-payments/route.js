import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import {
    formatSubscriptionPaymentModeLabel,
    generateInvoiceNumber,
    generateTransactionId,
    normalizeSubscriptionPaymentMode,
    recordSubscriptionHistory,
} from "@/app/components/lib/subscription-service";
import { notifySubscriptionPayment } from "@/app/components/lib/email";

export const dynamic = "force-dynamic";

/**
 * GET /api/subscription-payments
 * List subscription payment transactions
 */
export async function GET(request) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin && !user.isAcademyAdmin && !user.isBranchAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: You are not authorized to view subscription payments." },
                { status: 403 }
            );
        }

        const { searchParams } = new URL(request.url);
        const academyId = searchParams.get("academy_id");
        const status = searchParams.get("status");
        const paymentMode = searchParams.get("payment_mode");
        const search = searchParams.get("search");

        if (!user.isSuperAdmin && academyId && Number(academyId) !== Number(user.academy_id)) {
            return NextResponse.json(
                { success: false, message: "Forbidden: You cannot access another academy's payment details." },
                { status: 403 }
            );
        }

        let effectiveAcademyId = academyId;
        if (!user.isSuperAdmin) {
            effectiveAcademyId = user.academy_id;
        }

        let sql = `
            SELECT 
                p.*,
                a.academy_name,
                a.academy_code,
                s.subscription_start_date,
                s.subscription_end_date,
                s.subscription_status,
                COALESCE(req_plan.plan_name, sp.plan_name) AS plan_name,
                COALESCE(req_plan.plan_code, sp.plan_code) AS plan_code,
                COALESCE(req_plan.duration_months, sp.duration_months) AS duration_months,
                qr.title AS qr_title,
                qr.upi_id AS qr_upi_id,
                CONCAT_WS(' ', vu.first_name, vu.last_name) AS verified_by_name,
                CONCAT_WS(' ', ru.first_name, ru.last_name) AS requested_by_name
            FROM cst_subscription_payments p
            INNER JOIN cst_academy a ON a.id = p.academy_id
            LEFT JOIN cst_academy_subscriptions s ON s.id = p.subscription_id
            LEFT JOIN cst_subscription_plans sp ON sp.id = s.plan_id
            LEFT JOIN cst_subscription_plans req_plan ON req_plan.id = p.plan_id
            LEFT JOIN cst_saas_payment_qr qr ON qr.id = p.qr_code_id
            LEFT JOIN cst_users vu ON vu.id = p.verified_by
            LEFT JOIN cst_users ru ON ru.id = p.requested_by
            WHERE 1 = 1
        `;
        const params = [];

        if (effectiveAcademyId) {
            sql += ` AND p.academy_id = ?`;
            params.push(Number(effectiveAcademyId));
        }

        if (status) {
            if (status === "approved") {
                sql += ` AND p.payment_status IN ('approved', 'success')`;
            } else {
                sql += ` AND p.payment_status = ?`;
                params.push(status);
            }
        }

        if (paymentMode) {
            sql += ` AND p.payment_mode = ?`;
            params.push(paymentMode);
        }

        if (search) {
            sql += ` AND (p.invoice_number LIKE ? OR p.transaction_id LIKE ? OR p.payment_reference LIKE ? OR a.academy_name LIKE ?)`;
            const q = `%${search.trim()}%`;
            params.push(q, q, q, q);
        }

        sql += ` ORDER BY p.id DESC`;

        const [rows] = await pool.query(sql, params);

        let totalRevenue = 0;
        let successfulCount = 0;
        let pendingCount = 0;
        let rejectedCount = 0;
        let refundedCount = 0;

        const formatted = rows.map((r) => {
            const amt = Number(r.transaction_amount ?? r.amount ?? 0);
            if (r.payment_status === "success" || r.payment_status === "approved") {
                totalRevenue += amt;
                successfulCount++;
            } else if (r.payment_status === "pending") {
                pendingCount++;
            } else if (r.payment_status === "rejected" || r.payment_status === "failed") {
                rejectedCount++;
            } else if (r.payment_status === "refunded") {
                refundedCount++;
            }
            return {
                ...r,
                amount: Number(r.amount ?? 0),
                transaction_amount: amt,
                payment_mode_label: formatSubscriptionPaymentModeLabel(r.payment_mode),
            };
        });

        return NextResponse.json({
            success: true,
            data: formatted,
            summary: {
                total_revenue: totalRevenue,
                total_payments: formatted.length,
                success_count: successfulCount,
                pending_count: pendingCount,
                rejected_count: rejectedCount,
                refunded_count: refundedCount,
            },
            count: formatted.length,
        });
    } catch (error) {
        console.error("GET /api/subscription-payments error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch subscription payments", error: error.message },
            { status: 500 }
        );
    }
}

/**
 * POST /api/subscription-payments
 * Record a payment manually (Super Admin only)
 */
export async function POST(request) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin can record subscription payments" },
                { status: 403 }
            );
        }

        const body = await request.json();
        const {
            academy_id,
            subscription_id,
            plan_id = null,
            amount,
            payment_mode = "manual",
            payment_status = "approved",
            transaction_id = null,
            payment_reference = null,
            qr_code_id = null,
            remarks = "Manual payment recorded",
        } = body;

        if (!academy_id) {
            return NextResponse.json(
                { success: false, message: "Academy ID is required" },
                { status: 400 }
            );
        }

        if (amount === undefined || amount === null || isNaN(Number(amount)) || Number(amount) < 0) {
            return NextResponse.json(
                { success: false, message: "Valid payment amount is required" },
                { status: 400 }
            );
        }

        const normalizedMode = normalizeSubscriptionPaymentMode(payment_mode) || "manual";
        const invoiceNo = generateInvoiceNumber(academy_id);
        const refVal = payment_reference || transaction_id || null;
        const txnId = refVal || generateTransactionId();
        const isImmediateApproved = ["approved", "success"].includes(String(payment_status).toLowerCase());

        const [result] = await pool.query(
            `INSERT INTO cst_subscription_payments
             (academy_id, subscription_id, plan_id, request_type, transaction_id, invoice_number, amount, transaction_amount, payment_mode, payment_reference, qr_code_id, payment_date, transaction_date, payment_status, verified_by, verified_at, requested_by, remarks, created_at, updated_at)
             VALUES (?, ?, ?, 'manual', ?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), ?, ?, ?, ?, ?, NOW(), NOW())`,
            [
                academy_id,
                subscription_id || null,
                plan_id ? Number(plan_id) : null,
                txnId,
                invoiceNo,
                Number(amount),
                Number(amount),
                normalizedMode,
                refVal,
                qr_code_id ? Number(qr_code_id) : null,
                payment_status,
                isImmediateApproved ? user.id : null,
                isImmediateApproved ? new Date() : null,
                user.id,
                remarks,
            ]
        );

        await recordSubscriptionHistory({
            academyId: Number(academy_id),
            subscriptionId: subscription_id ? Number(subscription_id) : null,
            eventType: "payment_recorded",
            planId: null,
            previousValues: null,
            newValues: {
                payment_id: result.insertId,
                invoice_number: invoiceNo,
                amount: Number(amount),
                payment_mode,
                payment_status,
            },
            changedBy: user.id,
            remarks: `Recorded manual payment of ₹${Number(amount)} for academy #${academy_id}`,
        });

        let emailNotification = null;
        if (["success", "approved"].includes(String(payment_status).toLowerCase())) {
            emailNotification = await notifySubscriptionPayment({
                academyId: Number(academy_id),
                subscriptionId: subscription_id ? Number(subscription_id) : null,
                amount: Number(amount),
                paymentMode: payment_mode,
                paymentStatus: payment_status,
                invoiceNo,
                transactionId: txnId,
                actorUserId: user.id,
            });
        }

        return NextResponse.json(
            {
                success: true,
                message: "Payment successfully recorded",
                email_notification: emailNotification,
                data: {
                    id: result.insertId,
                    invoice_number: invoiceNo,
                    transaction_id: txnId,
                    amount: Number(amount),
                    payment_status,
                },
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("POST /api/subscription-payments error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to record payment", error: error.message },
            { status: 500 }
        );
    }
}
