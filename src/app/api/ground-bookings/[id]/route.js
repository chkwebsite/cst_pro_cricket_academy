import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { notifyGroundBooking } from "@/app/components/lib/email";

// Helper to check tenant permission for a ground booking record
function isBookingAuthorized(booking, authUser) {
    if (authUser.isSuperAdmin) return true;
    if (Number(booking.academy_id) !== Number(authUser.academy_id)) return false;

    if (authUser.isPlayer) {
        return Boolean(booking.customer_phone && authUser.phone && booking.customer_phone === authUser.phone);
    }

    if (authUser.isAcademyAdmin) return true;

    if (authUser.isBranchAdmin) {
        return Number(booking.branch_id) === Number(authUser.branch_id);
    }

    // Branch Staff / Coach / Accountant
    const allowed = (authUser.assignedBranchIds || [authUser.branch_id]).map(Number);
    return allowed.includes(Number(booking.branch_id));
}

// =====================================================
// GET SINGLE BOOKING
// =====================================================
export async function GET(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    const connection = await pool.getConnection();

    try {
        const { id } = await params;

        // ==========================================
        // BOOKING
        // ==========================================
        const [rows] = await connection.query(
            `
            SELECT
                gb.id,
                gb.booking_no,

                gb.ground_id,
                g.ground_name,
                g.ground_code,

                g.academy_id,
                g.branch_id,

                gb.slot_id,
                gs.slot_name,
                gs.start_time,
                gs.end_time,

                gb.match_id,
                gb.tournament_id,
                gb.umpire_id,
                gb.umpire_fee_id,
                u.umpire_name,
                u.mobile AS umpire_phone,
                uf.match_type AS umpire_match_type,
                uf.fee_amount AS umpire_fee_amount,
                uf.payment_type AS umpire_payment_type,

                gb.customer_name,
                gb.customer_phone,
                gb.customer_email,

                gb.booking_date,
                gb.purpose,

                gb.total_amount,
                gb.paid_amount,
                gb.balance_amount,

                gb.payment_status,
                gb.booking_status,

                gb.remarks,

                gb.created_at,
                gb.updated_at

            FROM cst_ground_bookings gb

            INNER JOIN cst_ground g
                ON g.id = gb.ground_id

            INNER JOIN cst_ground_slots gs
                ON gs.id = gb.slot_id

            LEFT JOIN cst_umpires u
                ON u.id = gb.umpire_id

            LEFT JOIN cst_umpire_fees uf
                ON uf.id = gb.umpire_fee_id

            WHERE gb.id = ?
            AND g.is_deleted = 0

            LIMIT 1
            `,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Booking not found"
                },
                { status: 404 }
            );
        }

        const booking = rows[0];

        // Tenant access check
        if (!isBookingAuthorized(booking, authUser)) {
            return NextResponse.json(
                { success: false, message: "Booking not found or access denied" },
                { status: 404 }
            );
        }

        // ==========================================
        // PAYMENTS
        // ==========================================
        const [payments] = await connection.query(
            `
            SELECT
                id,
                booking_id,
                payment_date,
                amount,
                payment_mode,
                transaction_no,
                remarks,
                created_at

            FROM cst_ground_payments

            WHERE booking_id = ?

            ORDER BY id DESC
            `,
            [id]
        );

        return NextResponse.json({
            success: true,
            message: "Ground booking fetched successfully",
            data: {
                ...booking,
                payments
            }
        });

    } catch (error) {
        console.error("GET SINGLE BOOKING ERROR:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch booking",
                error: error.message
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}


// =====================================================
// PUT - UPDATE BOOKING
// =====================================================
export async function PUT(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players cannot update ground bookings." },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();

    try {
        const { id } = await params;
        const body = await request.json();

        // 1. Check existing booking & tenant access
        const [existingRows] = await connection.query(
            `
            SELECT
                gb.id,
                gb.customer_phone,
                gb.ground_id,
                gb.slot_id,
                gb.booking_date,
                g.academy_id,
                g.branch_id
            FROM cst_ground_bookings gb
            INNER JOIN cst_ground g ON g.id = gb.ground_id
            WHERE gb.id = ? AND g.is_deleted = 0
            LIMIT 1
            `,
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Booking not found or access denied" },
                { status: 404 }
            );
        }

        const existingBooking = existingRows[0];
        if (!isBookingAuthorized(existingBooking, authUser)) {
            return NextResponse.json(
                { success: false, message: "Access denied: Unauthorized to edit this booking" },
                { status: 403 }
            );
        }

        let academy_id = body.academy_id || existingBooking.academy_id;
        let branch_id = body.branch_id || existingBooking.branch_id;

        // Enforce tenant boundary
        if (!authUser.isSuperAdmin) {
            academy_id = authUser.academy_id;
            if (authUser.isBranchAdmin) {
                branch_id = authUser.branch_id;
            } else if (!authUser.isAcademyAdmin) {
                const allowed = (authUser.assignedBranchIds || [authUser.branch_id]).map(Number);
                if (!allowed.includes(Number(branch_id))) {
                    return NextResponse.json(
                        { success: false, message: "Access denied for target branch" },
                        { status: 403 }
                    );
                }
            }
        }

        const {
            ground_id,
            slot_id,
            match_id = null,
            tournament_id = null,
            umpire_id = null,
            umpire_fee_id = null,
            customer_name,
            customer_phone = null,
            customer_email = null,
            booking_date,
            purpose = "Practice",
            total_amount = 0,
            paid_amount = 0,
            payment_mode = null,
            transaction_no = null,
            booking_status = "Booked",
            remarks = null
        } = body;

        // Validation
        const errors = {};
        if (!ground_id) errors.ground_id = "Ground is required";
        if (!slot_id) errors.slot_id = "Ground slot is required";
        if (!customer_name || !String(customer_name).trim()) errors.customer_name = "Customer name is required";
        if (!booking_date) errors.booking_date = "Booking date is required";

        const totalAmount = Number(total_amount);
        const paidAmount = Number(paid_amount);

        if (isNaN(totalAmount) || totalAmount < 0) {
            errors.total_amount = "Total amount cannot be negative";
        }
        if (isNaN(paidAmount) || paidAmount < 0) {
            errors.paid_amount = "Paid amount cannot be negative";
        } else if (paidAmount > totalAmount) {
            errors.paid_amount = "Paid amount cannot be greater than total amount";
        }

        if (paidAmount > 0 && !payment_mode) {
            errors.payment_mode = "Payment mode is required when paid amount is greater than 0";
        }

        if (customer_email && String(customer_email).trim() && !/^\S+@\S+\.\S+$/.test(String(customer_email).trim())) {
            errors.customer_email = "Please enter a valid email address";
        }

        if (customer_phone && String(customer_phone).trim() && !/^[0-9+\-\s()]{7,20}$/.test(String(customer_phone).trim())) {
            errors.customer_phone = "Please enter a valid phone number";
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                { success: false, message: Object.values(errors)[0], errors },
                { status: 400 }
            );
        }

        let paymentStatus = "Pending";
        if (totalAmount > 0 && paidAmount === totalAmount) {
            paymentStatus = "Paid";
        } else if (paidAmount > 0 && paidAmount < totalAmount) {
            paymentStatus = "Partial";
        }

        const balanceAmount = totalAmount - paidAmount;

        await connection.beginTransaction();

        // Check target ground belongs to tenant
        const [groundRows] = await connection.query(
            `
            SELECT id, academy_id, branch_id, status, is_deleted
            FROM cst_ground
            WHERE id = ? AND academy_id = ? AND branch_id = ? AND is_deleted = 0
            LIMIT 1
            `,
            [ground_id, academy_id, branch_id]
        );

        if (groundRows.length === 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Ground does not belong to authorized academy/branch", errors: { ground_id: "Ground does not belong to authorized academy/branch" } },
                { status: 400 }
            );
        }

        if (groundRows[0].status !== 1) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Ground is inactive", errors: { ground_id: "Ground is inactive" } },
                { status: 400 }
            );
        }

        // Check slot
        const [slotRows] = await connection.query(
            `
            SELECT gs.id
            FROM cst_ground_slots gs
            INNER JOIN cst_ground g ON g.id = gs.ground_id
            WHERE gs.id = ? AND gs.ground_id = ? AND g.academy_id = ? AND g.branch_id = ? AND g.is_deleted = 0 AND gs.status = 1
            LIMIT 1
            `,
            [slot_id, ground_id, academy_id, branch_id]
        );

        if (slotRows.length === 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Invalid slot for selected ground", errors: { slot_id: "Invalid slot for selected ground" } },
                { status: 400 }
            );
        }

        // Check duplicate booking
        const [duplicateRows] = await connection.query(
            `
            SELECT id, booking_no
            FROM cst_ground_bookings
            WHERE ground_id = ? AND slot_id = ? AND booking_date = ?
            AND booking_status IN ('Booked', 'Confirmed')
            AND id != ?
            LIMIT 1
            `,
            [ground_id, slot_id, booking_date, id]
        );

        if (duplicateRows.length > 0) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: `This ground slot is already booked for selected date (${duplicateRows[0].booking_no})`,
                    booking_no: duplicateRows[0].booking_no,
                    errors: { slot_id: `This ground slot is already booked for selected date (${duplicateRows[0].booking_no})` }
                },
                { status: 409 }
            );
        }

        // Umpire Validation
        let resolvedUmpireId = null;
        let resolvedUmpireFeeId = null;

        if (umpire_id) {
            const rawUmpireId = Number(umpire_id);
            if (rawUmpireId > 0) {
                const [umpireRows] = await connection.query(
                    `
                    SELECT id, umpire_name, academy_id, branch_id
                    FROM cst_umpires
                    WHERE id = ?
                      AND academy_id = ?
                      AND (branch_id = ? OR branch_id IS NULL)
                      AND status = 1
                      AND is_deleted = 0
                    LIMIT 1
                    `,
                    [rawUmpireId, academy_id, branch_id]
                );

                if (umpireRows.length === 0) {
                    await connection.rollback();
                    return NextResponse.json(
                        {
                            success: false,
                            message: "Selected umpire does not exist, is inactive, or is not available for this academy/branch"
                        },
                        { status: 400 }
                    );
                }

                resolvedUmpireId = umpireRows[0].id;

                if (umpire_fee_id) {
                    const rawFeeId = Number(umpire_fee_id);
                    if (rawFeeId > 0) {
                        const [feeRows] = await connection.query(
                            `
                            SELECT id, fee_amount, match_type, payment_type
                            FROM cst_umpire_fees
                            WHERE id = ? AND umpire_id = ? AND status = 1
                            LIMIT 1
                            `,
                            [rawFeeId, resolvedUmpireId]
                        );

                        if (feeRows.length === 0) {
                            await connection.rollback();
                            return NextResponse.json(
                                {
                                    success: false,
                                    message: "Selected umpire fee record is invalid or inactive"
                                },
                                { status: 400 }
                            );
                        }

                        resolvedUmpireFeeId = feeRows[0].id;
                    }
                }
            }
        }

        // Update booking
        await connection.query(
            `
            UPDATE cst_ground_bookings
            SET
                ground_id = ?,
                slot_id = ?,
                match_id = ?,
                tournament_id = ?,
                umpire_id = ?,
                umpire_fee_id = ?,
                customer_name = ?,
                customer_phone = ?,
                customer_email = ?,
                booking_date = ?,
                purpose = ?,
                total_amount = ?,
                paid_amount = ?,
                balance_amount = ?,
                payment_status = ?,
                booking_status = ?,
                remarks = ?
            WHERE id = ?
            `,
            [
                ground_id,
                slot_id,
                match_id,
                tournament_id,
                resolvedUmpireId,
                resolvedUmpireFeeId,
                customer_name,
                customer_phone,
                customer_email,
                booking_date,
                purpose,
                totalAmount,
                paidAmount,
                balanceAmount,
                paymentStatus,
                booking_status,
                remarks,
                id
            ]
        );

        // Delete old payments and re-insert if paidAmount > 0
        await connection.query(
            `DELETE FROM cst_ground_payments WHERE booking_id = ?`,
            [id]
        );

        if (paidAmount > 0) {
            await connection.query(
                `
                INSERT INTO cst_ground_payments
                (booking_id, payment_date, amount, payment_mode, transaction_no, remarks)
                VALUES (?, CURDATE(), ?, ?, ?, ?)
                `,
                [id, paidAmount, payment_mode, transaction_no, remarks]
            );
        }

        await connection.commit();

        const emailNotification = await notifyGroundBooking({
            bookingId: Number(id),
            customerEmail: customer_email || null,
            customerName: customer_name,
            groundId: Number(ground_id),
            slotId: Number(slot_id),
            bookingDate: booking_date,
            bookingStatus: booking_status,
            totalAmount,
            paidAmount,
            balanceAmount,
            isUpdate: true,
            academyId: Number(academy_id),
            actorUserId: Number(authUser.id),
        });

        return NextResponse.json({
            success: true,
            message: "Ground booking updated successfully",
            email_notification: emailNotification,
            data: {
                id: Number(id),
                academy_id: Number(academy_id),
                branch_id: Number(branch_id),
                ground_id: Number(ground_id),
                slot_id: Number(slot_id),
                total_amount: totalAmount,
                paid_amount: paidAmount,
                balance_amount: balanceAmount,
                payment_status: paymentStatus,
                booking_status
            }
        });

    } catch (error) {
        await connection.rollback();
        console.error("PUT GROUND BOOKING ERROR:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Failed to update ground booking",
                error: error.message
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}


// =====================================================
// DELETE - DELETE BOOKING
// =====================================================
export async function DELETE(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players cannot delete ground bookings." },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();

    try {
        const { id } = await params;

        // Check booking access
        const [rows] = await connection.query(
            `
            SELECT gb.id, g.academy_id, g.branch_id
            FROM cst_ground_bookings gb
            INNER JOIN cst_ground g ON g.id = gb.ground_id
            WHERE gb.id = ? AND g.is_deleted = 0
            LIMIT 1
            `,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Booking not found or access denied" },
                { status: 404 }
            );
        }

        const booking = rows[0];
        if (!isBookingAuthorized(booking, authUser)) {
            return NextResponse.json(
                { success: false, message: "Access denied: Unauthorized to delete this booking" },
                { status: 403 }
            );
        }

        // Delete payments then booking
        await connection.query(
            `DELETE FROM cst_ground_payments WHERE booking_id = ?`,
            [id]
        );

        await connection.query(
            `DELETE FROM cst_ground_bookings WHERE id = ?`,
            [id]
        );

        return NextResponse.json({
            success: true,
            message: "Ground booking deleted successfully"
        });

    } catch (error) {
        console.error("DELETE GROUND BOOKING ERROR:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Failed to delete ground booking",
                error: error.message
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}
