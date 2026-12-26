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
 * POST /api/subscription-recharge
 * Submit a paid subscription recharge request:
 * - Academy Admin / Branch Admin: Creates a PENDING payment transaction (no automatic activation)
 * - Super Admin: Executes direct recharge or submits for verification
 */
export async function POST(request) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin && !user.isAcademyAdmin && !user.isBranchAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin, Academy Admin, or Branch Admin can recharge subscriptions." },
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
            remarks = "Subscription recharge request",
        } = body;

        const targetAcademyId = user.isSuperAdmin ? Number(academy_id || user.academy_id || 0) : Number(user.academy_id);

        if (!targetAcademyId) {
            return NextResponse.json(
                { success: false, message: "Target Academy ID is required." },
                { status: 400 }
            );
        }

        if (!user.isSuperAdmin && academy_id && Number(academy_id) !== Number(user.academy_id)) {
            return NextResponse.json(
                { success: false, message: "Forbidden: You cannot submit recharge requests for another academy." },
                { status: 403 }
            );
        }

        if (!plan_id) {
            return NextResponse.json(
                { success: false, message: "Paid subscription plan is required." },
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
                { success: false, message: "Selected subscription plan not found or inactive." },
                { status: 400 }
            );
        }
        if (!isPaidSubscriptionPlan(planRows[0])) {
            return NextResponse.json(
                { success: false, message: "Free plans are not available for paid subscription recharge." },
                { status: 400 }
            );
        }

        const refValue = payment_reference || transaction_id || null;

        if (user.isSuperAdmin) {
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
                requestType: "recharge",
            });

            await notifySubscriptionRenewal({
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

            return NextResponse.json(
                {
                    success: true,
                    message: `Subscription recharged and activated for ${result.plan_name}`,
                    data: result,
                },
                { status: 201 }
            );
        }

        const pendingResult = await submitSubscriptionPaymentRequest({
            academyId: targetAcademyId,
            planId: Number(plan_id),
            paymentMode: normalizedMode,
            paymentReference: refValue,
            qrCodeId: qr_code_id ? Number(qr_code_id) : null,
            requestType: "recharge",
            remarks,
            requestedBy: user.id,
            branchId: user.branch_id || null,
        });

        return NextResponse.json(
            {
                success: true,
                message: `Recharge payment submitted (${pendingResult.invoice_number}). Awaiting Super Admin verification & activation.`,
                data: pendingResult,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("POST /api/subscription-recharge error:", error);
        const status = error?.statusCode || 500;
        return NextResponse.json(
            { success: false, message: status < 500 ? error.message : "Failed to submit recharge request." },
            { status }
        );
    }
}
