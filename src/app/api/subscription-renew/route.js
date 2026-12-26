import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import {
    isPaidSubscriptionPlan,
    normalizeSubscriptionPaymentMode,
    renewSubscription,
    submitSubscriptionPaymentRequest,
} from "@/app/components/lib/subscription-service";
import { notifySubscriptionRenewal } from "@/app/components/lib/email";

export const dynamic = "force-dynamic";

/**
 * POST /api/subscription-renew
 * Renew an academy's SaaS subscription:
 * - Super Admin: Executes direct renewal & immediate activation
 * - Academy Admin / Branch Admin: Submits pending payment request for verification (no auto-activation)
 */
export async function POST(request) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin && !user.isAcademyAdmin && !user.isBranchAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin, Academy Admin, or Branch Admin can renew subscriptions" },
                { status: 403 }
            );
        }

        const body = await request.json();
        const {
            academy_id,
            plan_id,
            payment_mode = "manual",
            payment_reference = null,
            transaction_id = null,
            qr_code_id = null,
            amount = null,
            remarks = "Subscription renewal",
            force_start_date = null,
        } = body;

        const targetAcademyId = user.isSuperAdmin ? Number(academy_id) : Number(user.academy_id);

        if (!targetAcademyId) {
            return NextResponse.json(
                { success: false, message: "Target Academy ID is required" },
                { status: 400 }
            );
        }

        if (!user.isSuperAdmin && academy_id && Number(academy_id) !== Number(user.academy_id)) {
            return NextResponse.json(
                { success: false, message: "Forbidden: You cannot renew other academies" },
                { status: 403 }
            );
        }

        if (!plan_id) {
            return NextResponse.json(
                { success: false, message: "Subscription Plan ID is required" },
                { status: 400 }
            );
        }

        const normalizedMode = normalizeSubscriptionPaymentMode(payment_mode);
        if (!normalizedMode) {
            return NextResponse.json(
                { success: false, message: "Invalid payment mode. Choose Manual/Cash or QR Code." },
                { status: 400 }
            );
        }

        const [planRows] = await pool.query(
            "SELECT * FROM cst_subscription_plans WHERE id = ? AND is_deleted = 0 AND status = 1 LIMIT 1",
            [Number(plan_id)]
        );
        if (!planRows || planRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Invalid or inactive subscription plan selected." },
                { status: 400 }
            );
        }
        if (!isPaidSubscriptionPlan(planRows[0])) {
            return NextResponse.json(
                { success: false, message: "Free plans cannot be used for subscription renewal." },
                { status: 400 }
            );
        }

        const refValue = payment_reference || transaction_id || null;

        if (user.isSuperAdmin) {
            if (normalizedMode === "qr_code" && qr_code_id) {
                const [qrCheck] = await pool.query(
                    "SELECT id FROM cst_saas_payment_qr WHERE id = ? AND is_active = 1 AND is_deleted = 0 LIMIT 1",
                    [Number(qr_code_id)]
                );
                if (qrCheck.length === 0) {
                    return NextResponse.json(
                        { success: false, message: "Selected QR code is inactive or invalid." },
                        { status: 400 }
                    );
                }
            }

            const effectiveAmount = amount !== null && amount !== undefined ? Number(amount) : null;
            const result = await renewSubscription({
                academyId: targetAcademyId,
                planId: Number(plan_id),
                paymentMode: normalizedMode,
                transactionId: refValue,
                paymentReference: refValue,
                qrCodeId: qr_code_id ? Number(qr_code_id) : null,
                amount: effectiveAmount,
                remarks,
                createdBy: user.id,
                branchId: user.branch_id || null,
                forceStartDate: force_start_date,
                requestType: "renewal",
            });

            const emailNotification = await notifySubscriptionRenewal({
                academyId: targetAcademyId,
                planName: result.plan_name,
                amountPaid: result.amount,
                paymentMode: normalizedMode,
                paymentStatus: "Approved",
                paymentDate: new Date(),
                invoiceNo: result.invoice_number,
                transactionId: result.transaction_id,
                validUntil: result.end_date,
                actorUserId: user.id,
            });

            return NextResponse.json({
                success: true,
                message: `Subscription successfully renewed for ${result.plan_name}`,
                data: result,
                email_notification: emailNotification,
            });
        }

        // Academy Admin / Branch Admin -> Submit as Pending Verification (No Auto-Activation)
        const pendingResult = await submitSubscriptionPaymentRequest({
            academyId: targetAcademyId,
            planId: Number(plan_id),
            paymentMode: normalizedMode,
            paymentReference: refValue,
            qrCodeId: qr_code_id ? Number(qr_code_id) : null,
            requestType: "renewal",
            remarks,
            requestedBy: user.id,
            branchId: user.branch_id || null,
        });

        return NextResponse.json(
            {
                success: true,
                message: `Renewal payment request submitted (${pendingResult.invoice_number}). Subscription will activate after Super Admin verification.`,
                data: pendingResult,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("POST /api/subscription-renew error:", error);
        const status = error?.statusCode || 500;
        return NextResponse.json(
            { success: false, message: status < 500 ? error.message : "Failed to renew subscription" },
            { status }
        );
    }
}
