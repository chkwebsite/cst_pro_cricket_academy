import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser, verifyRecordAccess, validateBranchBelongsToAcademy } from "@/app/components/lib/tenant-isolation";


const FEE_TYPES = [
    "Tournament Team",
    "Tournament Player",
    "Match Team",
    "Match Player",
    "Ground Booking",
    "Other",
];

const FEE_STATUSES = [
    "Pending",
    "Partial",
    "Paid",
    "Cancelled",
];

const isPositiveInt = (value) =>
    Number.isInteger(Number(value)) && Number(value) > 0;

const isValidAmount = (value) =>
    value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isFinite(Number(value)) &&
    Number(value) >= 0;

const getNullableId = (value) => {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    const number = Number(value);

    return Number.isInteger(number) && number > 0
        ? number
        : NaN;
};

function getCalculatedStatus(feeAmount, paidAmount) {
    if (Number(paidAmount) === 0) return "Pending";
    if (Number(paidAmount) >= Number(feeAmount)) return "Paid";
    return "Partial";
}

function validateFeeTypeReferences(data) {
    const has = (field) =>
        data[field] !== undefined &&
        data[field] !== null &&
        data[field] !== "";

    switch (data.fee_type) {
        case "Tournament Team":
            if (!has("tournament_id") || !has("tournament_team_id")) {
                return "tournament_id and tournament_team_id are required for Tournament Team fees.";
            }
            break;

        case "Tournament Player":
            if (
                !has("tournament_id") ||
                !has("tournament_team_player_id")
            ) {
                return "tournament_id and tournament_team_player_id are required for Tournament Player fees.";
            }
            break;

        case "Match Team":
            if (!has("match_id") || !has("match_team_id")) {
                return "match_id and match_team_id are required for Match Team fees.";
            }
            break;

        case "Match Player":
            if (!has("match_id") || !has("match_player_id")) {
                return "match_id and match_player_id are required for Match Player fees.";
            }
            break;

        case "Ground Booking":
            if (!has("ground_booking_id")) {
                return "ground_booking_id is required for Ground Booking fees.";
            }
            break;
    }

    return null;
}

async function validateForeignKeys(connection, data) {
    const checks = [
        ["academy_id", "cst_academy"],
        ["branch_id", "cst_branch"],
        ["tournament_id", "cst_tournaments"],
        ["tournament_team_id", "cst_tournament_teams"],
        ["tournament_team_player_id", "cst_tournament_team_players"],
        ["match_id", "cst_matches"],
        ["match_team_id", "cst_match_teams"],
        ["match_player_id", "cst_match_players"],
        ["ground_booking_id", "cst_ground_bookings"],
        ["user_id", "cst_users"],
        ["outside_player_id", "cst_outside_players"],
        ["created_by", "cst_users"],
    ];

    for (const [field, table] of checks) {
        const value = data[field];

        if (value === undefined || value === null || value === "") {
            continue;
        }

        const [rows] = await connection.execute(
            `SELECT id FROM ${table} WHERE id = ? LIMIT 1`,
            [Number(value)]
        );

        if (!rows.length) {
            return `${field} record not found.`;
        }
    }

    return null;
}

// GET /api/fee-status/10
export async function GET(request, context) {
    try {
        const { id } = await context.params;
        const authResult = await getAuthenticatedUser(request);
        const authUser = authResult?.user || (authResult?.id ? authResult : null);
        if (!authUser || authResult?.errorResponse) {
            return authResult?.errorResponse || NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
        }

        if (String(id).startsWith("ppf_") || String(id).startsWith("prog_")) {
            const cleanId = Number(String(id).replace(/^(ppf_|prog_)/, ""));
            if (!Number.isInteger(cleanId) || cleanId <= 0) {
                return NextResponse.json({ success: false, message: "Invalid fee record ID." }, { status: 400 });
            }
            const [pRows] = await pool.execute(
                `SELECT
                    CONCAT('ppf_', f.id) AS id,
                    f.id AS program_fee_id,
                    f.academy_id,
                    f.branch_id,
                    'Program Fee' AS fee_type,
                    COALESCE(up.user_id, ap.user_id) AS user_id,
                    f.total_amount AS fee_amount,
                    f.paid_amount AS paid_amount,
                    f.due_amount AS balance_amount,
                    f.payment_status AS status,
                    f.remarks,
                    f.created_at,
                    f.updated_at,
                    a.academy_name,
                    b.branch_name,
                    COALESCE(u.first_name, ap.first_name) AS first_name,
                    COALESCE(u.last_name, ap.last_name) AS last_name,
                    CONCAT(COALESCE(u.first_name, ap.first_name, ''), ' ', COALESCE(u.last_name, ap.last_name, '')) AS player_name,
                    p.program_name,
                    f.fee_month,
                    f.due_date
                 FROM cst_player_program_fees f
                 JOIN cst_user_programs up ON up.id = f.user_program_id
                 JOIN cst_admission_players ap ON ap.id = f.admission_players_id
                 JOIN cst_programs p ON p.id = f.program_id
                 LEFT JOIN cst_academy a ON a.id = f.academy_id
                 LEFT JOIN cst_branch b ON b.id = f.branch_id
                 LEFT JOIN cst_users u ON u.id = COALESCE(up.user_id, ap.user_id)
                 WHERE f.id = ? LIMIT 1`,
                [cleanId]
            );
            if (!pRows.length) {
                return NextResponse.json({ success: false, message: "Fee record not found." }, { status: 404 });
            }

            const record = pRows[0];
            if (authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
                if (Number(record.user_id) !== Number(authUser.id)) {
                    return NextResponse.json({ success: false, message: "Forbidden. You can only view your own fee records." }, { status: 403 });
                }
            } else if (!verifyRecordAccess(authUser, { academy_id: record.academy_id, branch_id: record.branch_id })) {
                return NextResponse.json({ success: false, message: "Forbidden. You do not have access to this fee record." }, { status: 403 });
            }

            return NextResponse.json({ success: true, data: record });
        }

        if (!isPositiveInt(id)) {
            return NextResponse.json(
                { success: false, message: "Invalid fee record ID." },
                { status: 400 }
            );
        }

        const [rows] = await pool.execute(
            `SELECT
                fs.*,
                ttp.user_id AS ttp_user_id,
                mp.user_id AS mp_user_id,
                a.academy_name,
                b.branch_name,
                t.tournament_name,
                t.start_date AS tournament_start_date,
                t.end_date AS tournament_end_date,
                m.match_no,
                m.match_date,
                m.match_time,
                m.match_type,
                gb.booking_date,
                g.ground_name,
                COALESCE(u.first_name, ttp_u.first_name, mp_u.first_name) AS first_name,
                COALESCE(u.last_name, ttp_u.last_name, mp_u.last_name) AS last_name,
                COALESCE(op.player_name, ttp_op.player_name, mp_op.player_name) AS outside_player_name,
                gb.customer_name,
                COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ',
                        NULLIF(TRIM(COALESCE(u.first_name, ttp_u.first_name, mp_u.first_name, '')), ''),
                        NULLIF(TRIM(COALESCE(u.last_name, ttp_u.last_name, mp_u.last_name, '')), '')
                    )), ''),
                    NULLIF(TRIM(COALESCE(op.player_name, ttp_op.player_name, mp_op.player_name, '')), ''),
                    NULLIF(TRIM(COALESCE(gb.customer_name, '')), '')
                ) AS player_name,
                tt_team.team_name AS tournament_team_name,
                tt_team.team_code AS tournament_team_code,
                tt.registration_no AS tournament_team_registration_no,
                mt_t.team_name AS match_team_name
             FROM cst_fee_status fs
             LEFT JOIN cst_academy a
                ON a.id = fs.academy_id
             LEFT JOIN cst_branch b
                ON b.id = fs.branch_id
             LEFT JOIN cst_match_players mp
                ON mp.id = fs.match_player_id
             LEFT JOIN cst_tournament_team_players ttp
                ON ttp.id = COALESCE(fs.tournament_team_player_id, mp.tournament_team_player_id)
             LEFT JOIN cst_tournament_teams tt
                ON tt.id = COALESCE(fs.tournament_team_id, ttp.tournament_team_id)
             LEFT JOIN cst_teams tt_team
                ON tt_team.id = COALESCE(tt.team_id, ttp.team_id)
             LEFT JOIN cst_tournaments t
                ON t.id = COALESCE(fs.tournament_id, ttp.tournament_id, tt.tournament_id)
             LEFT JOIN cst_matches m
                ON m.id = COALESCE(fs.match_id, mp.match_id)
             LEFT JOIN cst_ground_bookings gb
                ON gb.id = fs.ground_booking_id
             LEFT JOIN cst_ground g
                ON g.id = gb.ground_id
             LEFT JOIN cst_users u
                ON u.id = fs.user_id
             LEFT JOIN cst_outside_players op
                ON op.id = fs.outside_player_id
             LEFT JOIN cst_users ttp_u
                ON ttp_u.id = ttp.user_id
             LEFT JOIN cst_outside_players ttp_op
                ON ttp_op.id = ttp.outside_player_id
             LEFT JOIN cst_match_teams mt_team
                ON mt_team.id = fs.match_team_id
             LEFT JOIN cst_teams mt_t
                ON mt_t.id = COALESCE(mt_team.team_id, mp.team_id)
             LEFT JOIN cst_users mp_u
                ON mp_u.id = mp.user_id
             LEFT JOIN cst_outside_players mp_op
                ON mp_op.id = mp.outside_player_id
             WHERE fs.id = ?
             LIMIT 1`,
            [Number(id)]
        );

        if (!rows.length) {
            return NextResponse.json(
                { success: false, message: "Fee record not found." },
                { status: 404 }
            );
        }

        const record = rows[0];
        if (authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
            const matchesPlayer = (
                Number(record.user_id) === Number(authUser.id) ||
                Number(record.ttp_user_id) === Number(authUser.id) ||
                Number(record.mp_user_id) === Number(authUser.id)
            );
            if (!matchesPlayer) {
                return NextResponse.json({ success: false, message: "Forbidden. You can only view your own fee records." }, { status: 403 });
            }
        } else if (!verifyRecordAccess(authUser, { academy_id: record.academy_id, branch_id: record.branch_id })) {
            return NextResponse.json({ success: false, message: "Forbidden. You do not have access to this fee record." }, { status: 403 });
        }

        return NextResponse.json({
            success: true,
            data: record,
        });
    } catch (error) {
        console.error("GET single fee status error:", error);

        return NextResponse.json(
            {
                success: false,
                message: error.message || "Failed to fetch fee record.",
            },
            { status: 500 }
        );
    }
}

// PUT /api/fee-status/10
export async function PUT(request, context) {
    let connection;

    try {
        const { id } = await context.params;
        const authResult = await getAuthenticatedUser(request);
        const authUser = authResult?.user || (authResult?.id ? authResult : null);
        if (!authUser || authResult?.errorResponse) {
            return authResult?.errorResponse || NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
        }
        if (authUser.isCoach || authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Players and coaches cannot edit fee records." },
                { status: 403 }
            );
        }

        if (!isPositiveInt(id)) {
            return NextResponse.json(
                { success: false, message: "Invalid fee record ID." },
                { status: 400 }
            );
        }

        const body = await request.json();

        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [existingRows] = await connection.execute(
            `SELECT *
             FROM cst_fee_status
             WHERE id = ?
             FOR UPDATE`,
            [Number(id)]
        );

        if (!existingRows.length) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: "Fee record not found." },
                { status: 404 }
            );
        }

        const old = existingRows[0];
        if (!verifyRecordAccess(authUser, { academy_id: old.academy_id, branch_id: old.branch_id })) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Forbidden. Fee record belongs to another academy or branch." },
                { status: 403 }
            );
        }

        const nullableFields = [
            "branch_id",
            "tournament_id",
            "tournament_team_id",
            "tournament_team_player_id",
            "match_id",
            "match_team_id",
            "match_player_id",
            "ground_booking_id",
            "user_id",
            "outside_player_id",
        ];

        const data = {
            academy_id:
                body.academy_id === undefined
                    ? Number(old.academy_id)
                    : Number(body.academy_id),

            fee_type: body.fee_type ?? old.fee_type,

            fee_amount:
                body.fee_amount === undefined
                    ? Number(old.fee_amount)
                    : Number(body.fee_amount),

            paid_amount:
                body.paid_amount === undefined
                    ? Number(old.paid_amount)
                    : Number(body.paid_amount),

            status: body.status ?? old.status,

            remarks:
                body.remarks === undefined
                    ? old.remarks
                    : body.remarks === null || body.remarks === ""
                        ? null
                        : String(body.remarks).trim(),

            created_by:
                body.created_by === undefined
                    ? (old.created_by || (authUser?.id ? Number(authUser.id) : null))
                    : (getNullableId(body.created_by) || old.created_by || (authUser?.id ? Number(authUser.id) : null)),
        };

        for (const field of nullableFields) {
            data[field] =
                body[field] === undefined
                    ? old[field]
                    : getNullableId(body[field]);
        }

        if (!authUser.isSuperAdmin) {
            data.academy_id = authUser.academy_id;
            if (authUser.isBranchAdmin) {
                data.branch_id = authUser.branch_id;
            } else if (data.branch_id && authUser.accessibleBranchIds && authUser.accessibleBranchIds.length > 0) {
                if (!authUser.accessibleBranchIds.includes(data.branch_id)) {
                    await connection.rollback();
                    return NextResponse.json(
                        { success: false, message: "Forbidden. You are not assigned to this branch." },
                        { status: 403 }
                    );
                }
            }
        }

        const errors = {};

        if (data.academy_id && data.branch_id) {
            const isBelong = await validateBranchBelongsToAcademy(data.branch_id, data.academy_id);
            if (!isBelong) {
                errors.branch_id = "Branch does not belong to selected academy.";
            }
        }

        if (!isPositiveInt(data.academy_id)) {
            errors.academy_id = "Valid academy is required.";
        }

        if (!FEE_TYPES.includes(data.fee_type)) {
            errors.fee_type = "Invalid fee type.";
        }

        for (const field of nullableFields) {
            if (
                data[field] !== null &&
                !Number.isInteger(data[field])
            ) {
                errors[field] = `${field} must be a positive integer or null.`;
            }
        }

        if (
            !isValidAmount(data.fee_amount) ||
            !isValidAmount(data.paid_amount)
        ) {
            if (!isValidAmount(data.fee_amount)) errors.fee_amount = "Fee amount must be a non-negative number.";
            if (!isValidAmount(data.paid_amount)) errors.paid_amount = "Paid amount must be a non-negative number.";
        }

        if (data.paid_amount > data.fee_amount) {
            errors.paid_amount = "Paid amount cannot exceed fee amount.";
        }

        if (!FEE_STATUSES.includes(data.status)) {
            errors.status = "Invalid fee status.";
        }

        const has = (field) =>
            data[field] !== undefined &&
            data[field] !== null &&
            data[field] !== "" &&
            Number(data[field]) > 0;

        switch (data.fee_type) {
            case "Tournament Team":
                if (!has("tournament_id")) errors.tournament_id = "Tournament is required for Tournament Team fees.";
                if (!has("tournament_team_id")) errors.tournament_team_id = "Tournament Team is required for Tournament Team fees.";
                break;
            case "Tournament Player":
                if (!has("tournament_id")) errors.tournament_id = "Tournament is required for Tournament Player fees.";
                if (!has("tournament_team_player_id")) errors.tournament_team_player_id = "Tournament Team Player is required for Tournament Player fees.";
                break;
            case "Match Team":
                if (!has("match_id")) errors.match_id = "Match is required for Match Team fees.";
                if (!has("match_team_id")) errors.match_team_id = "Match Team is required for Match Team fees.";
                break;
            case "Match Player":
                if (!has("match_id")) errors.match_id = "Match is required for Match Player fees.";
                if (!has("match_player_id")) errors.match_player_id = "Match Player is required for Match Player fees.";
                break;
            case "Ground Booking":
                if (!has("ground_booking_id")) errors.ground_booking_id = "Ground Booking is required for Ground Booking fees.";
                break;
        }

        const dbChecks = [
            ["academy_id", "cst_academy", "Academy record not found."],
            ["branch_id", "cst_branch", "Branch record not found."],
            ["tournament_id", "cst_tournaments", "Tournament record not found."],
            ["tournament_team_id", "cst_tournament_teams", "Tournament team record not found."],
            ["tournament_team_player_id", "cst_tournament_team_players", "Tournament team player record not found."],
            ["match_id", "cst_matches", "Match record not found."],
            ["match_team_id", "cst_match_teams", "Match team record not found."],
            ["match_player_id", "cst_match_players", "Match player record not found."],
            ["ground_booking_id", "cst_ground_bookings", "Ground booking record not found."],
            ["user_id", "cst_users", "User record not found."],
            ["outside_player_id", "cst_outside_players", "Outside player record not found."],
            ["created_by", "cst_users", "Created by user record not found."],
        ];

        for (const [field, table, msg] of dbChecks) {
            const value = data[field];
            if (value === undefined || value === null || value === "") continue;
            const [chkRows] = await connection.execute(
                `SELECT id FROM ${table} WHERE id = ? LIMIT 1`,
                [Number(value)]
            );
            if (!chkRows.length) {
                errors[field] = msg;
            }
        }

        if (Object.keys(errors).length > 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: Object.values(errors)[0], errors },
                { status: 400 }
            );
        }

        await connection.execute(
            `UPDATE cst_fee_status
             SET academy_id = ?,
                 branch_id = ?,
                 fee_type = ?,
                 tournament_id = ?,
                 tournament_team_id = ?,
                 tournament_team_player_id = ?,
                 match_id = ?,
                 match_team_id = ?,
                 match_player_id = ?,
                 ground_booking_id = ?,
                 user_id = ?,
                 outside_player_id = ?,
                 fee_amount = ?,
                 paid_amount = ?,
                 status = ?,
                 remarks = ?,
                 created_by = ?
             WHERE id = ?`,
            [
                data.academy_id,
                data.branch_id,
                data.fee_type,
                data.tournament_id,
                data.tournament_team_id,
                data.tournament_team_player_id,
                data.match_id,
                data.match_team_id,
                data.match_player_id,
                data.ground_booking_id,
                data.user_id,
                data.outside_player_id,
                data.fee_amount,
                data.paid_amount,
                data.status,
                data.remarks,
                data.created_by,
                Number(id),
            ]
        );

        if (data.fee_type === "Tournament Team" && data.tournament_team_id) {
            await connection.execute(
                `UPDATE cst_tournament_teams
                 SET payment_status = ?,
                     team_fee = ?
                 WHERE id = ?`,
                [data.status, data.fee_amount, data.tournament_team_id]
            );
        }

        await connection.commit();

        return NextResponse.json({
            success: true,
            message: "Fee record updated successfully.",
        });
    } catch (error) {
        if (connection) await connection.rollback();

        console.error("PUT fee status error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to update fee record.",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// DELETE /api/fee-status/10
export async function DELETE(request, context) {
    const authResult = await getAuthenticatedUser(request);
    const authUser = authResult?.user || (authResult?.id ? authResult : null);
    if (!authUser || authResult?.errorResponse) {
        return authResult?.errorResponse || NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
    }
    if (authUser.isCoach || authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players and coaches cannot delete fee records." },
            { status: 403 }
        );
    }

    let connection;

    try {
        const { id } = await context.params;

        if (String(id).startsWith("ppf_") || String(id).startsWith("prog_")) {
            const cleanId = Number(String(id).replace(/^(ppf_|prog_)/, ""));
            if (!Number.isInteger(cleanId) || cleanId <= 0) {
                return NextResponse.json(
                    { success: false, message: "Invalid fee record ID." },
                    { status: 400 }
                );
            }

            connection = await pool.getConnection();
            const [pRows] = await connection.execute(
                "SELECT id, academy_id, branch_id, paid_amount FROM cst_player_program_fees WHERE id = ? LIMIT 1",
                [cleanId]
            );
            if (!pRows.length) {
                return NextResponse.json({ success: false, message: "Fee record not found." }, { status: 404 });
            }
            if (!verifyRecordAccess(authUser, { academy_id: pRows[0].academy_id, branch_id: pRows[0].branch_id })) {
                return NextResponse.json({ success: false, message: "Forbidden. Record belongs to another academy or branch." }, { status: 403 });
            }
            if (Number(pRows[0].paid_amount) > 0) {
                return NextResponse.json({ success: false, message: "Cannot delete fee record with recorded payments." }, { status: 409 });
            }

            await connection.execute(
                "DELETE FROM cst_player_program_fees WHERE id = ?",
                [cleanId]
            );

            return NextResponse.json({
                success: true,
                message: "Fee record deleted successfully.",
            });
        }

        if (!isPositiveInt(id)) {
            return NextResponse.json(
                { success: false, message: "Invalid fee record ID." },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();

        const [rows] = await connection.execute(
            "SELECT id, academy_id, branch_id, paid_amount FROM cst_fee_status WHERE id = ? LIMIT 1",
            [Number(id)]
        );

        if (!rows.length) {
            return NextResponse.json(
                { success: false, message: "Fee record not found." },
                { status: 404 }
            );
        }

        if (!verifyRecordAccess(authUser, { academy_id: rows[0].academy_id, branch_id: rows[0].branch_id })) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Record belongs to another academy or branch." },
                { status: 403 }
            );
        }
        if (Number(rows[0].paid_amount) > 0) {
            return NextResponse.json(
                { success: false, message: "Cannot delete fee record with recorded payments." },
                { status: 409 }
            );
        }

        await connection.execute(
            "DELETE FROM cst_fee_status WHERE id = ?",
            [Number(id)]
        );

        return NextResponse.json({
            success: true,
            message: "Fee record deleted successfully.",
        });
    } catch (error) {
        console.error("DELETE fee status error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to delete fee record.",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}