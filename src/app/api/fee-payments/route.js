import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser, verifyRecordAccess } from "@/app/components/lib/tenant-isolation";
import { notifyFeeStatusPayment } from "@/app/components/lib/email";

export const dynamic = "force-dynamic";


const PAYMENT_MODES = [
    "Cash",
    "UPI",
    "Card",
    "Bank Transfer",
    "Cheque",
];

const PAYMENT_STATUSES = [
    "Paid",
    "Refunded",
    "Cancelled",
];

const isPositiveInt = (value) =>
    Number.isInteger(Number(value)) && Number(value) > 0;

const isValidAmount = (value) =>
    value !== undefined &&
    value !== null &&
    value !== "" &&
    Number.isFinite(Number(value)) &&
    Number(value) > 0;

function isValidDate(value) {
    if (!value) return false;

    const date = new Date(value);

    return !Number.isNaN(date.getTime());
}

function normalizeDate(value) {
    if (!value) return null;

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return null;

    return date;
}

function getPaymentStatus(paidAmount) {
    const paid = Number(paidAmount);

    if (paid <= 0) return "Pending";

    return "Partial";
}

/*
  Recalculate fee status from all payment records.

  Paid payments increase the received amount.
  Refunded payments decrease the received amount.
  Cancelled payments are ignored.
*/
async function recalculateFeeStatus(connection, feeStatusId) {
    const [feeRows] = await connection.execute(
        `SELECT id, fee_amount, status, fee_type, match_player_id, tournament_team_player_id, tournament_team_id
         FROM cst_fee_status
         WHERE id = ?
         FOR UPDATE`,
        [feeStatusId]
    );

    if (!feeRows.length) {
        throw new Error("Fee status record not found.");
    }

    const fee = feeRows[0];

    if (fee.status === "Cancelled") {
        throw new Error(
            "Cannot recalculate a cancelled fee record."
        );
    }

    const [paymentRows] = await connection.execute(
        `SELECT
            COALESCE(
                SUM(
                    CASE
                        WHEN status = 'Paid' THEN amount
                        WHEN status = 'Refunded' THEN -amount
                        ELSE 0
                    END
                ),
                0
            ) AS net_paid
         FROM cst_fee_payments
         WHERE fee_status_id = ?`,
        [feeStatusId]
    );

    const paidAmount = Number(paymentRows[0].net_paid);
    const feeAmount = Number(fee.fee_amount);

    if (paidAmount < -0.009) {
        throw new Error(
            "Total refunds cannot exceed total payments."
        );
    }

    if (paidAmount > feeAmount + 0.009) {
        throw new Error(
            "Total payments cannot exceed the fee amount."
        );
    }

    const roundedPaid = Math.min(feeAmount, Math.max(0, Number(paidAmount.toFixed(2))));
    const roundedBalance = Math.max(0, Number((feeAmount - roundedPaid).toFixed(2)));

    let status = "Pending";

    if (roundedPaid > 0 && roundedBalance > 0) {
        status = "Partial";
    } else if (roundedBalance <= 0 && feeAmount > 0) {
        status = "Paid";
    }

    await connection.execute(
        `UPDATE cst_fee_status
         SET paid_amount = ?,
             status = ?
         WHERE id = ?`,
        [roundedPaid, status, feeStatusId]
    );

    if (fee.fee_type === "Match Player" && fee.match_player_id) {
        const playerPaymentStatus = feeAmount <= 0
            ? "Not Generated"
            : paidAmount <= 0
                ? "Pending"
                : paidAmount >= feeAmount
                    ? "Paid"
                    : "Partial";
        await connection.execute(
            `UPDATE cst_match_players
             SET paid_amount = ?, payment_status = ?
             WHERE id = ?`,
            [paidAmount, playerPaymentStatus, fee.match_player_id]
        );
    }

    if (fee.fee_type === "Tournament Player" && fee.tournament_team_player_id) {
        const ttpPaymentStatus = feeAmount <= 0
            ? "Pending"
            : paidAmount <= 0
                ? "Pending"
                : paidAmount >= feeAmount
                    ? "Paid"
                    : "Partial";
        await connection.execute(
            `UPDATE cst_tournament_team_players
             SET payment_status = ?
             WHERE id = ?`,
            [ttpPaymentStatus, fee.tournament_team_player_id]
        );
    }

    if (fee.fee_type === "Tournament Team" && fee.tournament_team_id) {
        const teamPaymentStatus = feeAmount <= 0
            ? "Pending"
            : paidAmount <= 0
                ? "Pending"
                : paidAmount >= feeAmount
                    ? "Paid"
                    : "Partial";
        await connection.execute(
            `UPDATE cst_tournament_teams
             SET payment_status = ?
             WHERE id = ?`,
            [teamPaymentStatus, fee.tournament_team_id]
        );
    }
}

// GET /api/fee-payments
// Examples:
// /api/fee-payments?fee_status_id=10
// /api/fee-payments?payment_mode=UPI
// /api/fee-payments?status=Paid
// /api/fee-payments?date_from=2026-10-01&date_to=2026-10-31

export async function GET(request) {
    let connection;

    try {
        const { searchParams } = new URL(request.url);
        const authResult = await getAuthenticatedUser(request);
        const authUser = authResult?.user || (authResult?.id ? authResult : null);
        if (!authUser || authResult?.errorResponse) {
            return authResult?.errorResponse || NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
        }

        const conditions = [];
        const values = [];

        if (authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
            if (authUser.academy_id) {
                conditions.push("fs.academy_id = ?");
                values.push(authUser.academy_id);
            }
            conditions.push("(fs.user_id = ? OR ttp.user_id = ? OR mp.user_id = ?)");
            values.push(authUser.id, authUser.id, authUser.id);
        } else if (authUser.isBranchAdmin && authUser.branch_id) {
            conditions.push("fs.branch_id = ? AND fs.academy_id = ?");
            values.push(authUser.branch_id, authUser.academy_id);
        } else if (authUser.isAcademyAdmin && authUser.academy_id) {
            conditions.push("fs.academy_id = ?");
            values.push(authUser.academy_id);
            const branchIdParam = searchParams.get("branch_id");
            if (branchIdParam && isPositiveInt(branchIdParam)) {
                conditions.push("fs.branch_id = ?");
                values.push(Number(branchIdParam));
            }
        } else if (authUser.isAccountant && authUser.academy_id) {
            conditions.push("fs.academy_id = ?");
            values.push(authUser.academy_id);
            if (authUser.branch_id) {
                conditions.push("fs.branch_id = ?");
                values.push(authUser.branch_id);
            } else if (authUser.accessibleBranchIds && authUser.accessibleBranchIds.length > 0) {
                conditions.push(`fs.branch_id IN (${authUser.accessibleBranchIds.map(() => "?").join(",")})`);
                values.push(...authUser.accessibleBranchIds);
            }
        } else if (!authUser.isSuperAdmin && authUser.academy_id) {
            conditions.push("fs.academy_id = ?");
            values.push(authUser.academy_id);
            if (authUser.accessibleBranchIds && authUser.accessibleBranchIds.length > 0) {
                conditions.push(`(fs.branch_id IS NULL OR fs.branch_id IN (${authUser.accessibleBranchIds.map(() => "?").join(",")}))`);
                values.push(...authUser.accessibleBranchIds);
            }
        } else if (authUser.isSuperAdmin) {
            const academyIdParam = searchParams.get("academy_id");
            if (academyIdParam && isPositiveInt(academyIdParam)) {
                conditions.push("fs.academy_id = ?");
                values.push(Number(academyIdParam));
            }
            const branchIdParam = searchParams.get("branch_id");
            if (branchIdParam && isPositiveInt(branchIdParam)) {
                conditions.push("fs.branch_id = ?");
                values.push(Number(branchIdParam));
            }
        }

        const idFilters = [
            "id",
            "fee_status_id",
            "created_by",
        ];

        for (const field of idFilters) {
            const value = searchParams.get(field);

            if (value !== null && value !== "") {
                if (!isPositiveInt(value)) {
                    return NextResponse.json(
                        {
                            success: false,
                            message: `${field} must be a positive integer.`,
                        },
                        { status: 400 }
                    );
                }

                conditions.push(`fp.${field} = ?`);
                values.push(Number(value));
            }
        }

        const paymentMode = searchParams.get("payment_mode");

        if (paymentMode) {
            if (!PAYMENT_MODES.includes(paymentMode)) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Invalid payment_mode.",
                    },
                    { status: 400 }
                );
            }

            conditions.push("fp.payment_mode = ?");
            values.push(paymentMode);
        }

        const status = searchParams.get("status");

        if (status) {
            if (!PAYMENT_STATUSES.includes(status)) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Invalid payment status.",
                    },
                    { status: 400 }
                );
            }

            conditions.push("fp.status = ?");
            values.push(status);
        }

        const dateFrom = searchParams.get("date_from");
        const dateTo = searchParams.get("date_to");

        if (dateFrom) {
            if (!isValidDate(dateFrom)) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Invalid date_from.",
                    },
                    { status: 400 }
                );
            }

            conditions.push("fp.payment_date >= ?");
            values.push(dateFrom);
        }

        if (dateTo) {
            if (!isValidDate(dateTo)) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Invalid date_to.",
                    },
                    { status: 400 }
                );
            }

            conditions.push(
                "fp.payment_date < DATE_ADD(?, INTERVAL 1 DAY)"
            );
            values.push(dateTo);
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        connection = await pool.getConnection();

        const [rows] = await connection.execute(
            `SELECT
                fp.*,
                fs.academy_id,
                fs.branch_id,
                fs.fee_type,
                fs.tournament_id,
                fs.tournament_team_id,
                fs.tournament_team_player_id,
                fs.match_id,
                fs.match_team_id,
                fs.match_player_id,
                fs.ground_booking_id,
                fs.user_id,
                fs.outside_player_id,
                fs.fee_amount,
                fs.paid_amount,
                fs.balance_amount,
                fs.status AS fee_status,
                mt.match_no,
                mt.match_date,
                t.tournament_name,
                t.start_date AS tournament_start_date,
                u.first_name AS created_by_first_name,
                u.last_name AS created_by_last_name,
                u.user_type AS created_by_role,
                pu.first_name,
                pu.last_name,
                pu.first_name AS player_first_name,
                pu.last_name AS player_last_name,
                op.player_name AS outside_player_name,
                op.player_name
             FROM cst_fee_payments fp
             INNER JOIN cst_fee_status fs
                ON fs.id = fp.fee_status_id
             LEFT JOIN cst_match_players mp
                ON mp.id = fs.match_player_id
             LEFT JOIN cst_tournament_team_players ttp
                ON ttp.id = fs.tournament_team_player_id
             LEFT JOIN cst_matches mt
                ON mt.id = COALESCE(fs.match_id, mp.match_id)
             LEFT JOIN cst_tournaments t
                ON t.id = COALESCE(fs.tournament_id, ttp.tournament_id)
             LEFT JOIN cst_users pu
                ON pu.id = COALESCE(fs.user_id, mp.user_id, ttp.user_id)
             LEFT JOIN cst_outside_players op
                ON op.id = COALESCE(fs.outside_player_id, mp.outside_player_id, ttp.outside_player_id)
             LEFT JOIN cst_users u
                ON u.id = COALESCE(fp.created_by, fs.created_by)
             ${whereClause}
             ORDER BY fp.payment_date DESC, fp.id DESC`,
            values
        );

        return NextResponse.json({
            success: true,
            count: rows.length,
            data: rows,
        });
    } catch (error) {
        console.error("GET fee payments error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch payment records.",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// POST /api/fee-payments
export async function POST(request) {
    const authResult = await getAuthenticatedUser(request);
    const authUser = authResult?.user || (authResult?.id ? authResult : null);
    if (!authUser || authResult?.errorResponse) {
        return authResult?.errorResponse || NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
    }
    if (authUser.isCoach || authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players and coaches cannot record fee payments." },
            { status: 403 }
        );
    }

    let connection;

    try {
        const body = await request.json();

        const feeStatusId = Number(body.fee_status_id);
        const amount = Number(body.amount);
        const paymentMode = body.payment_mode;
        const createdBy = Number(authUser.id);

        if (!isPositiveInt(feeStatusId)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Valid fee_status_id is required.",
                    errors: { fee_status_id: "Please choose a fee record." }
                },
                { status: 400 }
            );
        }

        if (!isValidAmount(body.amount)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "amount must be greater than zero.",
                    errors: { amount: "Amount must be greater than zero." }
                },
                { status: 400 }
            );
        }

        if (!PAYMENT_MODES.includes(paymentMode)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid payment_mode.",
                    errors: { payment_mode: "Please select a valid payment mode." }
                },
                { status: 400 }
            );
        }

        const paymentDate =
            body.payment_date === undefined ||
                body.payment_date === null ||
                body.payment_date === ""
                ? null
                : normalizeDate(body.payment_date);

        if (
            body.payment_date &&
            !paymentDate
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid payment_date.",
                },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [feeRows] = await connection.execute(
            `SELECT id, academy_id, branch_id, fee_amount, paid_amount, status
             FROM cst_fee_status
             WHERE id = ?
             FOR UPDATE`,
            [feeStatusId]
        );

        if (!feeRows.length) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "Fee status record not found.",
                },
                { status: 404 }
            );
        }

        const fee = feeRows[0];

        if (!verifyRecordAccess(authUser, { academy_id: fee.academy_id, branch_id: fee.branch_id })) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Forbidden. Fee record belongs to another academy or branch." },
                { status: 403 }
            );
        }

        if (fee.status === "Cancelled") {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "Cannot accept payment for a cancelled fee.",
                },
                { status: 400 }
            );
        }

        // Check amount against the actual current balance from payments ledger.
        const [paymentRows] = await connection.execute(
            `SELECT
                COALESCE(
                    SUM(
                        CASE
                            WHEN status = 'Paid' THEN amount
                            WHEN status = 'Refunded' THEN -amount
                            ELSE 0
                        END
                    ),
                    0
                ) AS net_paid
             FROM cst_fee_payments
             WHERE fee_status_id = ?`,
            [feeStatusId]
        );

        const currentPaid = Number(paymentRows[0].net_paid);
        const actualBalance = Math.max(0, Number((Number(fee.fee_amount) - currentPaid).toFixed(2)));

        if (actualBalance <= 0) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: "This fee record is already fully paid and settled. No additional payments can be recorded.",
                },
                { status: 400 }
            );
        }

        if (amount > actualBalance + 0.009) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: `Payment amount cannot exceed the remaining balance of ₹${actualBalance.toFixed(2)}.`,
                },
                { status: 400 }
            );
        }

        const [result] = await connection.execute(
            `INSERT INTO cst_fee_payments (
                fee_status_id,
                amount,
                payment_mode,
                transaction_no,
                payment_date,
                status,
                remarks,
                created_by
            ) VALUES (?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), 'Paid', ?, ?)`,
            [
                feeStatusId,
                amount,
                paymentMode,
                body.transaction_no
                    ? String(body.transaction_no).trim()
                    : null,
                paymentDate,
                body.remarks
                    ? String(body.remarks).trim()
                    : null,
                createdBy,
            ]
        );

        await recalculateFeeStatus(connection, feeStatusId);

        await connection.commit();

        const emailNotification = await notifyFeeStatusPayment({
            feePaymentId: result.insertId,
            feeStatusId,
            amount,
            paymentMode,
            transactionNo: body.transaction_no ? String(body.transaction_no).trim() : null,
            paymentDate: paymentDate || new Date(),
            actorUserId: createdBy,
        });

        return NextResponse.json(
            {
                success: true,
                message: "Payment recorded successfully.",
                id: result.insertId,
                email_notification: emailNotification,
            },
            { status: 201 }
        );
    } catch (error) {
        if (connection) await connection.rollback();

        console.error("POST fee payment error:", error);

        return NextResponse.json(
            {
                success: false,
                message: error.message || "Failed to record payment.",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}