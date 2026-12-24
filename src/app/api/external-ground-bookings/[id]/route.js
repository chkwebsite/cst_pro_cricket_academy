import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import { checkExternalGroundAvailability } from "@/app/components/lib/external-grounds";
import {
    fetchExternalBookingById,
    fetchExternalBookingLogs,
    transitionExternalGroundBookingStatus,
    userCanViewBooking,
} from "@/app/components/lib/external-ground-bookings-service";

/**
 * GET /api/external-ground-bookings/[id]
 * Returns complete booking details, ground owner info, logs, and competing conflicts.
 */
export async function GET(request, { params }) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }

        const { id } = await params;
        const bookingId = Number(id);
        if (!bookingId) {
            return NextResponse.json({ message: "Invalid booking ID" }, { status: 400 });
        }

        const booking = await fetchExternalBookingById(bookingId);
        if (!booking) {
            return NextResponse.json({ message: "Booking request not found" }, { status: 404 });
        }

        if (!userCanViewBooking(user, booking)) {
            return NextResponse.json({ message: "Forbidden" }, { status: 403 });
        }

        const logs = await fetchExternalBookingLogs(bookingId);
        const conflictCheck = await checkExternalGroundAvailability(pool, {
            externalGroundId: booking.external_ground_id,
            bookingDate: booking.booking_date,
            startTime: booking.start_time,
            endTime: booking.end_time,
            excludeBookingId: booking.id,
        });

        return NextResponse.json({
            booking,
            data: booking,
            logs,
            competing_conflicts: conflictCheck.conflicts || [],
        });
    } catch (error) {
        console.error("GET /api/external-ground-bookings/[id] error:", error);
        return NextResponse.json(
            { message: "Failed to load booking details", error: error.message },
            { status: 500 }
        );
    }
}

/**
 * PUT /api/external-ground-bookings/[id]
 * Super Admin ONLY: updates booking status and management remarks.
 */
export async function PUT(request, { params }) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { message: "Forbidden: Only Super Admin can manage booking requests." },
                { status: 403 }
            );
        }

        const { id } = await params;
        const bookingId = Number(id);
        if (!bookingId) {
            return NextResponse.json({ message: "Invalid booking ID" }, { status: 400 });
        }

        const body = await request.json().catch(() => ({}));
        const existing = await fetchExternalBookingById(bookingId);
        if (!existing) {
            return NextResponse.json({ message: "Booking request not found" }, { status: 404 });
        }

        const res = await transitionExternalGroundBookingStatus({
            bookingId,
            user,
            newStatus: body?.booking_status || existing.booking_status,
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
            message: "Booking request updated successfully.",
            booking: res.booking,
            data: res.booking,
            logs: res.logs,
            notifications: res.notifications,
        });
    } catch (error) {
        console.error("PUT /api/external-ground-bookings/[id] error:", error);
        return NextResponse.json(
            { message: "Failed to update booking request", error: error.message },
            { status: 500 }
        );
    }
}
