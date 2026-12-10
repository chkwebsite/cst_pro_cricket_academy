import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { renewSubscription } from "@/app/components/lib/subscription-service";
import { notifySubscriptionRenewal } from "@/app/components/lib/email";

export const dynamic = "force-dynamic";

/**
 * POST /api/subscription-renew
 * Renew an academy's SaaS subscription
 */
export async function POST(request) {
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
        if (errorResponse) return errorResponse;

        if (!user.isSuperAdmin && !user.isAcademyAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin or Academy Admin can renew subscriptions" },
                { status: 403 }
            );
        }

        const body = await request.json();
        const {
            academy_id,
            plan_id,
            payment_mode = "manual",
            transaction_id = null,
            amount = null,
            remarks = "Subscription renewal",
            force_start_date = null,
        } = body;

        const targetAcademyId = user.isSuperAdmin ? academy_id : user.academy_id;

        if (!targetAcademyId) {
            return NextResponse.json(
                { success: false, message: "Target Academy ID is required" },
                { status: 400 }
            );
        }

        if (!user.isSuperAdmin && Number(user.academy_id) !== Number(targetAcademyId)) {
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

        const effectiveAmount =
            user.isSuperAdmin && amount !== null && amount !== undefined ? Number(amount) : null;
        const effectiveForceStart = user.isSuperAdmin ? force_start_date : null;

        const result = await renewSubscription({
            academyId: Number(targetAcademyId),
            planId: Number(plan_id),
            paymentMode: payment_mode,
            transactionId: transaction_id,
            amount: effectiveAmount,
            remarks,
            createdBy: user.id,
            forceStartDate: effectiveForceStart,
        });

        const emailNotification = await notifySubscriptionRenewal({
            academyId: Number(targetAcademyId),
            planName: result.plan_name,
            amountPaid: result.amount,
            paymentMode: payment_mode,
            paymentStatus: "Success",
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
    } catch (error) {
        console.error("POST /api/subscription-renew error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to renew subscription" },
            { status: 500 }
        );
    }
}
