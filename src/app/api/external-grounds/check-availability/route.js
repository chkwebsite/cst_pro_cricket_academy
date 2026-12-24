import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import {
    checkExternalGroundAvailability,
    ensureExternalGroundSchema,
    isValidTimeRange,
    normalizeTimeString,
} from "@/app/components/lib/external-grounds";
import { formatExternalGroundRow } from "@/app/components/lib/external-ground-api-helper";

/**
 * POST /api/external-grounds/check-availability
 * Global availability check across ALL academies and branches.
 * Excludes Rejected and Cancelled bookings.
 */
export async function POST(request) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }

        await ensureExternalGroundSchema(pool);
        const body = await request.json().catch(() => ({}));

        const externalGroundId = Number(body?.external_ground_id || body?.ground_id || 0);
        const bookingDate = String(body?.booking_date || body?.match_date || "").trim().slice(0, 10);
        const startTime = normalizeTimeString(body?.start_time || body?.match_time);
        const endTime = normalizeTimeString(body?.end_time || body?.match_end_time);
        const excludeMatchId = body?.match_id ? Number(body.match_id) : null;
        const excludeBookingId = body?.booking_id ? Number(body.booking_id) : null;

        if (!externalGroundId) {
            return NextResponse.json({ message: "Please select an external ground." }, { status: 400 });
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
            return NextResponse.json({ message: "Valid booking date (YYYY-MM-DD) is required." }, { status: 400 });
        }
        if (!startTime || !endTime || !isValidTimeRange(startTime, endTime)) {
            return NextResponse.json(
                { message: "Valid start time and end time are required (end time must be after start time)." },
                { status: 400 }
            );
        }

        const result = await checkExternalGroundAvailability(pool, {
            externalGroundId,
            bookingDate,
            startTime,
            endTime,
            excludeMatchId,
            excludeBookingId,
            forUpdate: false,
        });

        if (!result.found) {
            return NextResponse.json({ message: "External ground not found." }, { status: 404 });
        }

        if (Number(result.ground.status) !== 1) {
            return NextResponse.json(
                {
                    available: false,
                    blocked: true,
                    message: "This external ground is currently inactive.",
                    ground: formatExternalGroundRow(result.ground),
                    conflicts: [],
                },
                { status: 200 }
            );
        }

        const formattedGround = formatExternalGroundRow(result.ground);
        const primaryConflict = result.conflicts[0] || null;
        const sameAcademyConflict =
            primaryConflict &&
            user.academy_id &&
            Number(primaryConflict.academy_id) === Number(user.academy_id);

        let message;
        if (result.available) {
            message = "Ground is available for the selected date and time.";
        } else if (sameAcademyConflict) {
            message =
                primaryConflict.booking_status === "Confirmed"
                    ? "This ground is already confirmed for your academy during the selected time slot."
                    : "A booking request is already pending for this ground during the selected time slot.";
        } else {
            message =
                primaryConflict?.booking_status === "Confirmed"
                    ? "This ground is already booked by another academy for the selected time slot."
                    : "This ground already has a pending booking request from another academy for the selected time slot.";
        }

        return NextResponse.json({
            available: result.available,
            blocked: !result.available,
            has_confirmed_conflict: result.hasConfirmedConflict,
            has_pending_conflict: result.hasPendingConflict,
            message,
            selected_slot: {
                booking_date: bookingDate,
                start_time: startTime,
                end_time: endTime,
            },
            ground: formattedGround,
            charges: {
                ground_charges: formattedGround.ground_charges,
                hourly_charges: formattedGround.hourly_charges,
                match_charges: formattedGround.match_charges,
            },
            conflict: primaryConflict
                ? {
                      ...primaryConflict,
                      ground_name: formattedGround.ground_name,
                  }
                : null,
            conflicts: result.conflicts.map((c) => ({
                ...c,
                ground_name: formattedGround.ground_name,
            })),
        });
    } catch (error) {
        console.error("POST /api/external-grounds/check-availability error:", error);
        return NextResponse.json(
            { message: "Failed to check ground availability", error: error.message },
            { status: 500 }
        );
    }
}
