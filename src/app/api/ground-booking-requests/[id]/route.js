import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { notifyGroundBookingRequest } from "@/app/components/lib/email";

const validStatuses = [
    "Pending",
    "Approved",
    "Rejected",
    "Cancelled",
];

// Helper to check tenant permission for a ground booking request
function isBookingRequestAuthorized(ground, authUser, bookingRequest = null) {
    if (authUser.isSuperAdmin) return true;

    if (authUser.isPlayer) {
        if (!bookingRequest) return false;
        return (
            (authUser.phone && bookingRequest.mobile === authUser.phone) ||
            (authUser.email && bookingRequest.email === authUser.email)
        );
    }

    if (Number(ground.academy_id) !== Number(authUser.academy_id)) return false;
    if (authUser.isAcademyAdmin) return true;
    if (authUser.isBranchAdmin) {
        return Number(ground.branch_id) === Number(authUser.branch_id);
    }

    const allowed = (authUser.assignedBranchIds || [authUser.branch_id]).map(Number);
    return allowed.includes(Number(ground.branch_id));
}

// GET: Fetch a single booking request
export async function GET(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    try {
        const { id } = await params;

        const [rows] = await pool.execute(
            `SELECT
                r.*,
                u.umpire_name,
                u.mobile AS umpire_phone,
                uf.fee_amount AS umpire_fee_amount,
                uf.match_type AS umpire_match_type,
                uf.payment_type AS umpire_payment_type,
                g.ground_name,
                g.ground_code,
                g.academy_id,
                g.branch_id,
                g.address AS ground_address,
                g.contact_person AS ground_contact_person,
                g.phone AS ground_contact_phone,
                g.email AS ground_contact_email,
                g.ground_facility
             FROM cst_ground_booking_requests r
             INNER JOIN cst_ground g ON g.id = r.ground_id
             LEFT JOIN cst_umpires u ON u.id = r.umpire_id
             LEFT JOIN cst_umpire_fees uf ON uf.id = r.umpire_fee_id
             WHERE r.id = ? AND r.is_deleted = 0 AND g.is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Booking request not found",
                },
                { status: 404 }
            );
        }

        const item = rows[0];
        if (!isBookingRequestAuthorized(item, authUser, item)) {
            return NextResponse.json(
                { success: false, message: "Booking request not found or access denied" },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            data: item,
        });
    } catch (error) {
        console.error("GET booking request error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch booking request",
            },
            { status: 500 }
        );
    }
}


// PUT: Update booking request or admin status
export async function PUT(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players cannot update booking requests." },
            { status: 403 }
        );
    }

    try {
        const { id } = await params;
        const body = await request.json();

        const [existingRows] = await pool.execute(
            `SELECT r.*, g.academy_id, g.branch_id
             FROM cst_ground_booking_requests r
             INNER JOIN cst_ground g ON g.id = r.ground_id
             WHERE r.id = ? AND r.is_deleted = 0 AND g.is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Booking request not found",
                },
                { status: 404 }
            );
        }

        const existing = existingRows[0];
        if (!isBookingRequestAuthorized(existing, authUser)) {
            return NextResponse.json(
                { success: false, message: "Access denied for this booking request" },
                { status: 403 }
            );
        }

        const customerName =
            body.customer_name !== undefined ? String(body.customer_name).trim() : existing.customer_name;

        const mobile =
            body.mobile !== undefined ? String(body.mobile).trim() : existing.mobile;

        const email =
            body.email !== undefined ? (body.email ? String(body.email).trim() : "") : (existing.email || "");

        const groundId =
            body.ground_id ?? existing.ground_id;

        const bookingDate =
            body.booking_date ?? existing.booking_date;

        const startTime =
            body.start_time ?? existing.start_time;

        const endTime =
            body.end_time ?? existing.end_time;

        const bookingPurpose =
            body.booking_purpose ?? existing.booking_purpose;

        const numberOfPlayers =
            body.number_of_players !== undefined
                ? body.number_of_players
                : existing.number_of_players;

        const specialRequirements =
            body.special_requirements !== undefined
                ? body.special_requirements
                : existing.special_requirements;

        const requestStatus =
            body.request_status ?? existing.request_status;

        const adminRemarks =
            body.admin_remarks !== undefined
                ? body.admin_remarks
                : existing.admin_remarks;

        const errors = {};
        if (!customerName) errors.customer_name = "Customer name is required.";
        if (!mobile) errors.mobile = "Mobile number is required.";
        else if (mobile.length < 10) errors.mobile = "Please enter a valid 10-digit mobile number.";

        if (!groundId) errors.ground_id = "Please select a ground.";
        if (!bookingDate) errors.booking_date = "Booking date is required.";
        if (!startTime) errors.start_time = "Start time is required.";
        if (!endTime) errors.end_time = "End time is required.";
        else if (startTime && endTime && startTime >= endTime) {
            errors.end_time = "End time must be after start time.";
        }

        const validPurposes = [
            "Practice Session",
            "Friendly Match",
            "Tournament",
            "Corporate Event",
            "Other",
        ];
        if (!bookingPurpose || !validPurposes.includes(bookingPurpose)) {
            errors.booking_purpose = "Please select a valid booking purpose.";
        }

        if (!validStatuses.includes(requestStatus)) {
            errors.request_status = "Invalid booking request status.";
        }

        if (
            numberOfPlayers != null &&
            numberOfPlayers !== "" &&
            (!Number.isInteger(Number(numberOfPlayers)) || Number(numberOfPlayers) < 1)
        ) {
            errors.number_of_players = "Number of players must be a positive integer.";
        }

        if (email && !/^\S+@\S+\.\S+$/.test(email)) {
            errors.email = "Please enter a valid email address.";
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: Object.values(errors)[0],
                    errors,
                },
                { status: 400 }
            );
        }

        // Verify target ground if changed
        if (Number(groundId) !== Number(existing.ground_id)) {
            const [targetGroundRows] = await pool.execute(
                `SELECT id, academy_id, branch_id FROM cst_ground WHERE id = ? AND is_deleted = 0 LIMIT 1`,
                [groundId]
            );
            if (targetGroundRows.length === 0 || !isBookingRequestAuthorized(targetGroundRows[0], authUser)) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Target ground does not belong to authorized academy/branch",
                        errors: { ground_id: "Unauthorized or invalid ground selected." },
                    },
                    { status: 400 }
                );
            }
        }

        // Check availability when the requested slot is active
        if (["Pending", "Approved"].includes(requestStatus)) {
            const [conflicts] = await pool.execute(
                `SELECT id
                 FROM cst_ground_booking_requests
                 WHERE ground_id = ?
                   AND booking_date = ?
                   AND id != ?
                   AND request_status IN ('Pending', 'Approved')
                   AND is_deleted = 0
                   AND start_time < ?
                   AND end_time > ?
                 LIMIT 1`,
                [
                    groundId,
                    bookingDate,
                    id,
                    endTime,
                    startTime,
                ]
            );

            if (conflicts.length > 0) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Selected ground and time slot are already requested or booked",
                        errors: {
                            start_time: "This time slot is already requested or booked for the selected ground.",
                            end_time: "This time slot is already requested or booked for the selected ground.",
                        },
                    },
                    { status: 409 }
                );
            }
        }

        await pool.execute(
            `UPDATE cst_ground_booking_requests
             SET
                customer_name = ?,
                mobile = ?,
                email = ?,
                ground_id = ?,
                booking_date = ?,
                start_time = ?,
                end_time = ?,
                booking_purpose = ?,
                number_of_players = ?,
                special_requirements = ?,
                request_status = ?,
                admin_remarks = ?
             WHERE id = ? AND is_deleted = 0`,
            [
                customerName,
                mobile,
                email || null,
                groundId,
                bookingDate,
                startTime,
                endTime,
                bookingPurpose,
                numberOfPlayers ?? null,
                specialRequirements || null,
                requestStatus,
                adminRemarks || null,
                id,
            ]
        );

        const emailNotification = await notifyGroundBookingRequest({
            requestNumber: existing.request_number || `GBR-${id}`,
            customerName,
            customerEmail: email || existing.email || null,
            mobile,
            groundId: Number(groundId),
            bookingDate,
            startTime,
            endTime,
            requestStatus,
            adminRemarks: adminRemarks || null,
        });

        return NextResponse.json({
            success: true,
            message: "Booking request updated successfully",
            email_notification: emailNotification,
        });
    } catch (error) {
        console.error("PUT booking request error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to update booking request",
            },
            { status: 500 }
        );
    }
}


// DELETE: Soft delete a booking request
export async function DELETE(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players cannot delete booking requests." },
            { status: 403 }
        );
    }

    try {
        const { id } = await params;

        // Verify request belongs to caller's tenant
        const [existingRows] = await pool.execute(
            `SELECT r.id, g.academy_id, g.branch_id
             FROM cst_ground_booking_requests r
             INNER JOIN cst_ground g ON g.id = r.ground_id
             WHERE r.id = ? AND r.is_deleted = 0 AND g.is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Booking request not found",
                },
                { status: 404 }
            );
        }

        if (!isBookingRequestAuthorized(existingRows[0], authUser)) {
            return NextResponse.json(
                { success: false, message: "Access denied for this booking request" },
                { status: 403 }
            );
        }

        const [result] = await pool.execute(
            `UPDATE cst_ground_booking_requests
             SET is_deleted = 1
             WHERE id = ? AND is_deleted = 0`,
            [id]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Booking request not found",
                },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Booking request deleted successfully",
        });
    } catch (error) {
        console.error("DELETE booking request error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to delete booking request",
            },
            { status: 500 }
        );
    }
}
