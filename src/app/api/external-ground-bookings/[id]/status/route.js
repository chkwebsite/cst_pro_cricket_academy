import { NextResponse } from "next/server";
import { getAuthUser } from "@/app/components/lib/rbac";
import { transitionExternalGroundBookingStatus } from "@/app/components/lib/external-ground-bookings-service";

/**
 * POST /api/external-ground-bookings/[id]/status
 * Super Admin ONLY: updates booking status, logs transition, syncs linked match,
 * and sends academy notifications.
 */
export async function POST(request, { params }) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { message: "Forbidden: Only Super Admin can update booking status." },
                { status: 403 }
            );
        }

        const { id } = await params;
        const bookingId = Number(id);
        if (!bookingId) {
            return NextResponse.json({ message: "Invalid booking ID" }, { status: 400 });
        }

        const body = await request.json().catch(() => ({}));
        const res = await transitionExternalGroundBookingStatus({
            bookingId,
            user,
            newStatus: body?.booking_status || body?.status,
            remarks: body?.management_remarks ?? body?.remarks,
            rejectionReason: body?.rejection_reason,
        });

        if (!res.ok) {
            return NextResponse.json(
                { message: res.message, conflicts: res.conflicts || undefined },
                { status: res.status }
            );
        }

        return NextResponse.json({
            message: `Booking status updated to ${res.booking.booking_status}.`,
            booking: res.booking,
            data: res.booking,
            logs: res.logs,
            notifications: res.notifications,
        });
    } catch (error) {
        console.error("POST /api/external-ground-bookings/[id]/status error:", error);
        return NextResponse.json(
            { message: "Failed to update booking status", error: error.message },
            { status: 500 }
        );
    }
}
