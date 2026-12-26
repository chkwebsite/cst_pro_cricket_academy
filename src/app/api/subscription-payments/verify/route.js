import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { verifySubscriptionPayment } from "@/app/components/lib/subscription-service";
import { notifySubscriptionRenewal } from "@/app/components/lib/email";

export const dynamic = "force-dynamic";

/**
 * POST /api/subscription-payments/verify
 * Super Admin ONLY: Approve or reject a pending subscription recharge/renewal/extension payment.
 */
export async function POST(request) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin can verify subscription payments." },
                { status: 403 }
            );
        }

        const body = await request.json();
        const { payment_id, action, remarks = "", rejection_reason = "" } = body;

        if (!payment_id) {
            return NextResponse.json(
                { success: false, message: "payment_id is required." },
                { status: 400 }
            );
        }

        const result = await verifySubscriptionPayment({
            paymentId: Number(payment_id),
            action,
            verifierId: user.id,
            remarks,
            rejectionReason: rejection_reason,
        });

        let emailNotification = null;
        if (result.action === "approve") {
            emailNotification = await notifySubscriptionRenewal({
                academyId: result.academy_id,
                planName: result.plan_name,
                amountPaid: result.amount,
                paymentMode: result.payment_mode,
                paymentStatus: "Approved",
                paymentDate: new Date(),
                invoiceNo: result.invoice_number,
                transactionId: result.transaction_id,
                validUntil: result.end_date,
                actorUserId: user.id,
            });
        }

        return NextResponse.json({
            success: true,
            message:
                result.action === "approve"
                    ? `Payment ${result.invoice_number} approved and subscription activated until ${result.end_date}.`
                    : `Payment ${result.invoice_number} marked as rejected.`,
            data: result,
            email_notification: emailNotification,
        });
    } catch (error) {
        console.error("POST /api/subscription-payments/verify error:", error);
        const status = error?.statusCode || 500;
        return NextResponse.json(
            { success: false, message: status < 500 ? error.message : "Failed to verify subscription payment." },
            { status }
        );
    }
}
