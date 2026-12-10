import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { notifyGroundBooking, notifyGroundPayment } from "@/app/components/lib/email";


// =====================================================
// GET GROUND BOOKINGS
// GET /api/ground-bookings
//
// Filters:
// academy_id
// branch_id
// ground_id
// slot_id
// booking_date
// booking_status
// payment_status
// booking_no
// customer_name
// customer_phone
// page
// limit
// =====================================================


// =====================================================
// GET - ALL BOOKINGS
// =====================================================
export async function GET(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    const connection = await pool.getConnection();

    try {
        const { searchParams } = new URL(request.url);

        const academy_id = searchParams.get("academy_id");
        const branch_id = searchParams.get("branch_id");
        const ground_id = searchParams.get("ground_id");
        const slot_id = searchParams.get("slot_id");
        const booking_date = searchParams.get("booking_date");
        const booking_status = searchParams.get("booking_status");
        const payment_status = searchParams.get("payment_status");
        const balance_due = searchParams.get("balance_due");
        const booking_no = searchParams.get("booking_no");
        const customer_name = searchParams.get("customer_name");
        const customer_phone = searchParams.get("customer_phone");

        const page = Math.max(parseInt(searchParams.get("page") || "1"), 1);
        const limit = Math.min(
            Math.max(parseInt(searchParams.get("limit") || "20"), 1),
            100
        );

        const offset = (page - 1) * limit;

        let where = `
            WHERE g.is_deleted = 0
        `;

        const params = [];

        // Role-based Tenant Scoping
        if (authUser.isPlayer) {
            const cleanPhone = String(authUser.phone || "").trim();
            const phoneDigits = cleanPhone.replace(/[^0-9]/g, "");
            if (phoneDigits.length >= 7) {
                where += " AND (gb.customer_phone = ? OR RIGHT(REPLACE(REPLACE(gb.customer_phone, ' ', ''), '-', ''), 10) = ?)";
                params.push(cleanPhone, phoneDigits.slice(-10));
            } else if (cleanPhone) {
                where += " AND gb.customer_phone = ?";
                params.push(cleanPhone);
            } else {
                where += " AND 1 = 0";
            }
        } else if (authUser.isUmpire || String(authUser.user_type || "").toLowerCase().includes("umpire")) {
            let umpireId = authUser.umpire_id;
            if (!umpireId) {
                const [uRows] = await connection.query(
                    "SELECT id FROM cst_umpires WHERE user_id = ? AND is_deleted = 0 LIMIT 1",
                    [authUser.id]
                );
                if (uRows.length > 0) umpireId = uRows[0].id;
            }
            if (umpireId) {
                where += " AND gb.umpire_id = ?";
                params.push(umpireId);
            } else {
                where += " AND 1 = 0";
            }
        } else if (authUser.isBranchAdmin && authUser.branch_id) {
            where += " AND g.branch_id = ? AND g.academy_id = ?";
            params.push(authUser.branch_id, authUser.academy_id);
        } else if (authUser.isAcademyAdmin && authUser.academy_id) {
            where += " AND g.academy_id = ?";
            params.push(authUser.academy_id);
            if (branch_id) {
                where += " AND g.branch_id = ?";
                params.push(branch_id);
            }
        } else if (!authUser.isSuperAdmin && authUser.academy_id) {
            where += " AND g.academy_id = ?";
            params.push(authUser.academy_id);
            const allowed = authUser.assignedBranchIds || [authUser.branch_id];
            where += ` AND g.branch_id IN (${allowed.map(() => "?").join(",")})`;
            params.push(...allowed);
        } else {
            // Super Admin
            if (academy_id) {
                where += ` AND g.academy_id = ?`;
                params.push(academy_id);
            }
            if (branch_id) {
                where += ` AND g.branch_id = ?`;
                params.push(branch_id);
            }
        }

        // Ground filter
        if (ground_id) {
            where += ` AND gb.ground_id = ?`;
            params.push(ground_id);
        }

        // Slot filter
        if (slot_id) {
            where += ` AND gb.slot_id = ?`;
            params.push(slot_id);
        }

        // Booking date
        if (booking_date) {
            where += ` AND gb.booking_date = ?`;
            params.push(booking_date);
        }

        // Booking status
        if (booking_status) {
            where += ` AND gb.booking_status = ?`;
            params.push(booking_status);
        }

        // Payment status
        if (payment_status) {
            where += ` AND gb.payment_status = ?`;
            params.push(payment_status);
        }

        if (balance_due === "1" || balance_due === "true") {
            where += ` AND gb.balance_amount > 0`;
        }

        // Booking number
        if (booking_no) {
            where += ` AND gb.booking_no LIKE ?`;
            params.push(`%${booking_no}%`);
        }

        // Customer name
        if (customer_name) {
            where += ` AND gb.customer_name LIKE ?`;
            params.push(`%${customer_name}%`);
        }

        // Customer phone
        if (customer_phone) {
            where += ` AND gb.customer_phone LIKE ?`;
            params.push(`%${customer_phone}%`);
        }

        // Count
        const [countRows] = await connection.query(
            `
            SELECT COUNT(*) AS total
            FROM cst_ground_bookings gb
            INNER JOIN cst_ground g
                ON g.id = gb.ground_id
            INNER JOIN cst_ground_slots gs
                ON gs.id = gb.slot_id

            LEFT JOIN cst_umpires u
                ON u.id = gb.umpire_id

            LEFT JOIN cst_umpire_fees uf
                ON uf.id = gb.umpire_fee_id
            ${where}
            `,
            params
        );

        const total = countRows[0].total;

        // Data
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

            ${where}

            ORDER BY gb.id DESC

            LIMIT ? OFFSET ?
            `,
            [...params, limit, offset]
        );

        return NextResponse.json({
            success: true,
            message: "Ground bookings fetched successfully",
            data: rows,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error("GET GROUND BOOKINGS ERROR:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch ground bookings",
                error: error.message
            },
            { status: 500 }
        );

    } finally {
        connection.release();
    }
}


// =====================================================
// POST - CREATE BOOKING
// =====================================================
export async function POST(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players have view-only access to ground bookings." },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();

    try {
        const body = await request.json();

        let {
            academy_id,
            branch_id,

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

            remarks = null
        } = body;

        // Force tenant scoping
        if (authUser.isBranchAdmin) {
            academy_id = authUser.academy_id;
            branch_id = authUser.branch_id;
        } else if (authUser.isAcademyAdmin) {
            academy_id = authUser.academy_id;
        }

        // ==========================================
        // VALIDATION
        // ==========================================

        const errors = {};
        if (!academy_id) errors.academy_id = "Academy ID is required";
        if (!branch_id) errors.branch_id = "Branch ID is required";
        if (!ground_id) errors.ground_id = "Ground ID is required";
        if (!slot_id) errors.slot_id = "Slot ID is required";
        if (!customer_name || !String(customer_name).trim()) errors.customer_name = "Customer name is required";
        if (!booking_date) errors.booking_date = "Booking date is required";
        if (!purpose || !String(purpose).trim()) errors.purpose = "Purpose is required";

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
                {
                    success: false,
                    message: Object.values(errors)[0],
                    errors
                },
                { status: 400 }
            );
        }

        // ==========================================
        // PAYMENT STATUS
        // ==========================================

        let paymentStatus = "Pending";

        if (totalAmount > 0 && paidAmount === totalAmount) {
            paymentStatus = "Paid";
        } else if (paidAmount > 0 && paidAmount < totalAmount) {
            paymentStatus = "Partial";
        }

        const balanceAmount = totalAmount - paidAmount;

        // ==========================================
        // START TRANSACTION
        // ==========================================

        await connection.beginTransaction();

        // ==========================================
        // CHECK GROUND
        // ==========================================

        const [groundRows] = await connection.query(
            `
            SELECT
                id,
                academy_id,
                branch_id,
                status,
                is_deleted
            FROM cst_ground
            WHERE id = ?
            AND academy_id = ?
            AND branch_id = ?
            AND is_deleted = 0
            LIMIT 1
            `,
            [
                ground_id,
                academy_id,
                branch_id
            ]
        );

        if (groundRows.length === 0) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "Ground does not belong to selected academy/branch",
                    errors: { ground_id: "Ground does not belong to selected academy/branch" }
                },
                { status: 400 }
            );
        }

        if (groundRows[0].status !== 1) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "Ground is inactive",
                    errors: { ground_id: "Ground is inactive" }
                },
                { status: 400 }
            );
        }

        // ==========================================
        // CHECK SLOT
        // ==========================================

        const [slotRows] = await connection.query(
            `
            SELECT
                gs.id,
                gs.ground_id,
                gs.status
            FROM cst_ground_slots gs

            INNER JOIN cst_ground g
                ON g.id = gs.ground_id

            WHERE gs.id = ?
            AND gs.ground_id = ?
            AND g.academy_id = ?
            AND g.branch_id = ?
            AND g.is_deleted = 0
            AND gs.status = 1

            LIMIT 1
            `,
            [
                slot_id,
                ground_id,
                academy_id,
                branch_id
            ]
        );

        if (slotRows.length === 0) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid slot for selected ground",
                    errors: { slot_id: "Invalid slot for selected ground" }
                },
                { status: 400 }
            );
        }

        // ==========================================
        // CHECK DUPLICATE BOOKING
        // ==========================================

        const [duplicateRows] = await connection.query(
            `
            SELECT id, booking_no
            FROM cst_ground_bookings
            WHERE ground_id = ?
            AND slot_id = ?
            AND booking_date = ?
            AND booking_status IN ('Booked', 'Confirmed')
            LIMIT 1
            `,
            [
                ground_id,
                slot_id,
                booking_date
            ]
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

        // ==========================================
        // MATCH VALIDATION
        // ==========================================

        let resolvedMatchId = null;

        if (match_id) {
            const rawMatch = String(match_id).trim();
            const numMatch = Number(rawMatch);
            const isValidNum = Number.isInteger(numMatch) && numMatch > 0;
            const formattedM = isValidNum ? `M-${String(numMatch).padStart(3, "0")}` : "";

            const [matchRows] = await connection.query(
                `
                SELECT id, academy_id, branch_id, match_no
                FROM cst_matches
                WHERE (
                    id = ?
                    OR match_no = ?
                    OR match_no = ?
                    OR match_no = ?
                )
                AND (academy_id = ? OR academy_id IS NULL)
                AND (branch_id = ? OR branch_id IS NULL OR ? IS NULL)
                LIMIT 1
                `,
                [
                    isValidNum ? numMatch : -1,
                    rawMatch,
                    formattedM,
                    `M-${rawMatch}`,
                    academy_id,
                    branch_id,
                    branch_id,
                ]
            );

            if (matchRows.length === 0) {
                // Also check if match belongs to the same academy even if branch differs or ground is hosted
                const [academyMatchRows] = await connection.query(
                    `
                    SELECT id, academy_id, branch_id, match_no
                    FROM cst_matches
                    WHERE (
                        id = ?
                        OR match_no = ?
                        OR match_no = ?
                        OR match_no = ?
                    )
                    AND (academy_id = ? OR academy_id IS NULL)
                    LIMIT 1
                    `,
                    [
                        isValidNum ? numMatch : -1,
                        rawMatch,
                        formattedM,
                        `M-${rawMatch}`,
                        academy_id,
                    ]
                );

                if (academyMatchRows.length === 0) {
                    await connection.rollback();

                    return NextResponse.json(
                        {
                            success: false,
                            message: "Invalid match for selected academy/branch"
                        },
                        { status: 400 }
                    );
                }

                resolvedMatchId = academyMatchRows[0].id;
            } else {
                resolvedMatchId = matchRows[0].id;
            }
        }

        // ==========================================
        // TOURNAMENT VALIDATION
        // ==========================================

        let resolvedTournamentId = null;

        if (tournament_id) {
            const rawTourn = String(tournament_id).trim();
            const numTourn = Number(rawTourn);
            const isValidTournNum = Number.isInteger(numTourn) && numTourn > 0;

            const [tournamentRows] = await connection.query(
                `
                SELECT id
                FROM cst_tournaments
                WHERE (id = ? OR tournament_code = ?)
                AND (academy_id = ? OR academy_id IS NULL)
                AND (branch_id = ? OR branch_id IS NULL OR ? IS NULL)
                AND is_deleted = 0
                LIMIT 1
                `,
                [
                    isValidTournNum ? numTourn : -1,
                    rawTourn,
                    academy_id,
                    branch_id,
                    branch_id,
                ]
            );

            if (tournamentRows.length === 0) {
                const [acadTournRows] = await connection.query(
                    `
                    SELECT id
                    FROM cst_tournaments
                    WHERE (id = ? OR tournament_code = ?)
                    AND (academy_id = ? OR academy_id IS NULL)
                    AND is_deleted = 0
                    LIMIT 1
                    `,
                    [
                        isValidTournNum ? numTourn : -1,
                        rawTourn,
                        academy_id,
                    ]
                );

                if (acadTournRows.length === 0) {
                    await connection.rollback();

                    return NextResponse.json(
                        {
                            success: false,
                            message: "Invalid tournament for selected academy/branch"
                        },
                        { status: 400 }
                    );
                }

                resolvedTournamentId = acadTournRows[0].id;
            } else {
                resolvedTournamentId = tournamentRows[0].id;
            }
        }

        // ==========================================
        // UMPIRE VALIDATION
        // ==========================================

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

        // ==========================================
        // BOOKING NUMBER
        // ==========================================

        const year = new Date().getFullYear();

        const bookingNo = `GB-${year}-${Date.now()}`;

        // ==========================================
        // INSERT BOOKING
        // ==========================================

        const [bookingResult] = await connection.query(
            `
            INSERT INTO cst_ground_bookings
            (
                booking_no,

                ground_id,
                slot_id,

                match_id,
                tournament_id,
                umpire_id,
                umpire_fee_id,

                customer_name,
                customer_phone,
                customer_email,

                booking_date,
                purpose,

                total_amount,
                paid_amount,
                balance_amount,

                payment_status,
                booking_status,

                remarks
            )
            VALUES
            (
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                'Booked',
                ?
            )
            `,
            [
                bookingNo,

                ground_id,
                slot_id,

                resolvedMatchId,
                resolvedTournamentId || tournament_id,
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

                remarks
            ]
        );

        const bookingId = bookingResult.insertId;

        // Auto-link match with booking
        if (resolvedMatchId) {
            try {
                await connection.query(
                    `UPDATE cst_matches
                     SET booking_id = ?, ground_id = ?, updated_at = NOW()
                     WHERE id = ? AND booking_id IS NULL`,
                    [bookingId, Number(ground_id), resolvedMatchId]
                );
            } catch (linkErr) {
                console.error("Link match with booking error:", linkErr);
            }
        }

        // ==========================================
        // INSERT PAYMENT
        // ==========================================

        if (paidAmount > 0) {

            await connection.query(
                `
                INSERT INTO cst_ground_payments
                (
                    booking_id,
                    payment_date,
                    amount,
                    payment_mode,
                    transaction_no,
                    remarks
                )
                VALUES
                (
                    ?,
                    CURDATE(),
                    ?,
                    ?,
                    ?,
                    ?
                )
                `,
                [
                    bookingId,
                    paidAmount,
                    payment_mode,
                    transaction_no,
                    remarks
                ]
            );
        }

        // ==========================================
        // COMMIT
        // ==========================================

        await connection.commit();

        const emailNotification = await notifyGroundBooking({
            bookingId,
            bookingNo,
            customerEmail: customer_email || null,
            customerName: customer_name,
            groundId: Number(ground_id),
            slotId: Number(slot_id),
            bookingDate: booking_date,
            bookingStatus: "Booked",
            totalAmount,
            paidAmount,
            balanceAmount,
            isUpdate: false,
            academyId: Number(academy_id),
            actorUserId: Number(authUser.id),
        });

        if (paidAmount > 0) {
            await notifyGroundPayment({
                bookingId,
                amount: paidAmount,
                paymentMode: payment_mode,
                transactionNo: transaction_no || null,
                paymentDate: new Date(),
                actorUserId: Number(authUser.id),
            });
        }

        return NextResponse.json(
            {
                success: true,
                message: "Ground booking created successfully",
                data: {
                    id: bookingId,
                    booking_no: bookingNo,
                    academy_id: Number(academy_id),
                    branch_id: Number(branch_id),
                    ground_id: Number(ground_id),
                    slot_id: Number(slot_id),
                    total_amount: totalAmount,
                    paid_amount: paidAmount,
                    balance_amount: balanceAmount,
                    payment_status: paymentStatus,
                    booking_status: "Booked"
                },
                email_notification: emailNotification,
            },
            { status: 201 }
        );

    } catch (error) {

        await connection.rollback();

        console.error("POST GROUND BOOKING ERROR:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to create ground booking",
                error: error.message
            },
            { status: 500 }
        );

    } finally {
        connection.release();
    }
}