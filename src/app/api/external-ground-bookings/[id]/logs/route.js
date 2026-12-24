import { NextResponse } from "next/server";
import { getAuthUser } from "@/app/components/lib/rbac";
import {
    fetchExternalBookingById,
    fetchExternalBookingLogs,
    userCanViewBooking,
} from "@/app/components/lib/external-ground-bookings-service";

/**
 * GET /api/external-ground-bookings/[id]/logs
 * Returns status history logs for a booking request.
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
        return NextResponse.json({ logs, data: logs });
    } catch (error) {
        console.error("GET /api/external-ground-bookings/[id]/logs error:", error);
        return NextResponse.json(
            { message: "Failed to load booking logs", error: error.message },
            { status: 500 }
        );
    }
}
