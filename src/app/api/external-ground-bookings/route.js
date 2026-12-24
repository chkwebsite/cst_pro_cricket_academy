import { NextResponse } from "next/server";
import { getAuthUser } from "@/app/components/lib/rbac";
import {
    createExternalGroundBookingRequest,
    listExternalGroundBookings,
} from "@/app/components/lib/external-ground-bookings-service";

/**
 * GET /api/external-ground-bookings
 * Lists booking requests with tenant scoping and Super Admin filters.
 */
export async function GET(request) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        if (user.isPlayer) {
            return NextResponse.json({ message: "Forbidden" }, { status: 403 });
        }

        const { searchParams } = new URL(request.url);
        const { bookings, summary } = await listExternalGroundBookings(user, searchParams);

        return NextResponse.json({
            bookings,
            data: bookings,
            summary,
            total: bookings.length,
        });
    } catch (error) {
        console.error("GET /api/external-ground-bookings error:", error);
        return NextResponse.json(
            { message: "Failed to load external ground bookings", error: error.message },
            { status: 500 }
        );
    }
}

/**
 * POST /api/external-ground-bookings
 * Creates a Pending external ground booking request after server-side availability recheck.
 */
export async function POST(request) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        if (user.isPlayer) {
            return NextResponse.json(
                { message: "Forbidden: Players cannot create external ground booking requests." },
                { status: 403 }
            );
        }

        const body = await request.json().catch(() => ({}));
        const idempotencyKey =
            request.headers.get("x-idempotency-key") || body?.idempotency_key || null;

        const res = await createExternalGroundBookingRequest({
            user,
            payload: body,
            idempotencyKey,
        });

        if (!res.ok) {
            return NextResponse.json(
                {
                    message: res.message,
                    conflicts: res.conflicts || undefined,
                },
                { status: res.status }
            );
        }

        return NextResponse.json(
            {
                message: "External ground booking request created (Status: Pending).",
                booking: res.booking,
                data: res.booking,
                notifications: res.notifications,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("POST /api/external-ground-bookings error:", error);
        return NextResponse.json(
            { message: "Failed to submit external ground booking request", error: error.message },
            { status: 500 }
        );
    }
}
