import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser, resolveTenantScope, validateBranchBelongsToAcademy } from "@/app/components/lib/tenant-isolation";

export const dynamic = "force-dynamic";


const FEE_TYPES = [
    "Tournament Team",
    "Tournament Player",
    "Match Team",
    "Match Player",
    "Ground Booking",
    "Other",
];

const ALL_GET_FEE_TYPES = [
    ...FEE_TYPES,
    "Program Fee",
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

function getNullableId(value) {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    const number = Number(value);

    return Number.isInteger(number) && number > 0
        ? number
        : NaN;
}

function getNullableText(value) {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    return String(value).trim();
}

function validateFeeData(body, isUpdate = false) {
    if (
        !isUpdate &&
        (!isPositiveInt(body.academy_id) ||
            !FEE_TYPES.includes(body.fee_type))
    ) {
        return {
            valid: false,
            message: "Valid academy_id and fee_type are required.",
        };
    }

    if (
        body.fee_type !== undefined &&
        !FEE_TYPES.includes(body.fee_type)
    ) {
        return {
            valid: false,
            message: "Invalid fee_type.",
        };
    }

    const nullableIds = [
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
        "created_by",
    ];

    for (const field of nullableIds) {
        if (
            Object.prototype.hasOwnProperty.call(body, field) &&
            getNullableId(body[field]) !== null &&
            !Number.isInteger(getNullableId(body[field]))
        ) {
            return {
                valid: false,
                message: `${field} must be a positive integer or null.`,
            };
        }
    }

    for (const field of ["fee_amount", "paid_amount"]) {
        if (
            Object.prototype.hasOwnProperty.call(body, field) &&
            !isValidAmount(body[field])
        ) {
            return {
                valid: false,
                message: `${field} must be a valid non-negative amount.`,
            };
        }
    }

    if (
        body.status !== undefined &&
        !FEE_STATUSES.includes(body.status)
    ) {
        return {
            valid: false,
            message: "Invalid fee status.",
        };
    }

    return { valid: true };
}

function getCalculatedStatus(feeAmount, paidAmount) {
    if (Number(paidAmount) === 0) {
        return "Pending";
    }

    if (Number(paidAmount) >= Number(feeAmount)) {
        return "Paid";
    }

    return "Partial";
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

    // Table and column names above are fixed constants, not user input.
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

        case "Other":
            break;
    }

    return null;
}

// GET /api/fee-status
// Examples:
// /api/fee-status?academy_id=1
// /api/fee-status?academy_id=1&branch_id=2
// /api/fee-status?fee_type=Match Player
// /api/fee-status?status=Pending
// /api/fee-status?match_id=10
// /api/fee-status?user_id=25

export async function GET(request) {
    let connection;

    try {
        const { searchParams } = new URL(request.url);

        const filterFields = [
            "id",
            "academy_id",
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
            "created_by",
        ];

        const conditions = [];
        const values = [];

        const batchId = searchParams.get("batch_id");

        const authResult = await getAuthenticatedUser(request);
        const authUser = authResult?.user || (authResult?.id ? authResult : null);
        if (!authUser || authResult?.errorResponse) {
            return authResult?.errorResponse || NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
        }

        if (authUser.isCoach) {
            if (authUser.academy_id) {
                conditions.push("fs.academy_id = ?");
                values.push(authUser.academy_id);
            }
            // Coach: MUST only see players enrolled in their assigned batch(es)
            conditions.push(`COALESCE(fs.user_id, ttp.user_id, mp.user_id) IN (
                SELECT DISTINCT COALESCE(up.user_id, ap.user_id)
                FROM cst_batch_coaches bc
                JOIN cst_batch_players bp ON bp.batch_id = bc.batch_id AND (bp.status = 'Active' OR bp.status = 1)
                JOIN cst_user_programs up ON up.id = bp.user_program_id AND up.is_deleted = 0
                LEFT JOIN cst_admission_players ap ON ap.id = up.admission_players_id AND ap.is_deleted = 0
                WHERE bc.coach_user_id = ?
                  AND bc.status = 1
                  AND bc.is_deleted = 0
                  ${batchId && isPositiveInt(batchId) ? "AND bc.batch_id = ?" : ""}
                  AND COALESCE(up.user_id, ap.user_id) IS NOT NULL
            )`);
            values.push(authUser.id);
            if (batchId && isPositiveInt(batchId)) {
                values.push(Number(batchId));
            }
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
        } else if (authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
            if (authUser.academy_id) {
                conditions.push("fs.academy_id = ?");
                values.push(authUser.academy_id);
            }
            // Strictly enforce player self-isolation: Player can only view their own fees
            conditions.push("(fs.user_id = ? OR ttp.user_id = ? OR mp.user_id = ?)");
            values.push(authUser.id, authUser.id, authUser.id);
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

        const isAuthPlayer = Boolean(
            authUser?.isPlayer ||
            authUser?.role === "PLAYER" ||
            String(authUser?.user_type || "").toLowerCase().includes("player")
        );

        for (const field of filterFields) {
            // If academy_id or branch_id was already enforced by role, skip query override
            if (authUser && !authUser.isSuperAdmin) {
                if (field === "academy_id") continue;
                if (field === "branch_id" && authUser.isBranchAdmin) continue;
                if (isAuthPlayer && field === "user_id") continue;
            }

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

                if (field === "user_id") {
                    conditions.push("(fs.user_id = ? OR ttp.user_id = ? OR mp.user_id = ?)");
                    values.push(Number(value), Number(value), Number(value));
                } else if (field === "match_id") {
                    conditions.push("(fs.match_id = ? OR mp.match_id = ?)");
                    values.push(Number(value), Number(value));
                } else if (field === "academy_id" || field === "branch_id") {
                    // Already handled above
                } else {
                    conditions.push(`fs.${field} = ?`);
                    values.push(Number(value));
                }
            }
        }

        const feeType = searchParams.get("fee_type");

        if (feeType) {
            if (!ALL_GET_FEE_TYPES.includes(feeType)) {
                return NextResponse.json(
                    { success: false, message: "Invalid fee_type." },
                    { status: 400 }
                );
            }

            if (feeType !== "Program Fee") {
                conditions.push("fs.fee_type = ?");
                values.push(feeType);
            }
        }

        const status = searchParams.get("status");

        if (status) {
            if (!FEE_STATUSES.includes(status)) {
                return NextResponse.json(
                    { success: false, message: "Invalid fee status." },
                    { status: 400 }
                );
            }

            conditions.push("fs.status = ?");
            values.push(status);
        }

        const excludeTeamFees = searchParams.get("exclude_team_fees");
        if (excludeTeamFees === "1" || excludeTeamFees === "true") {
            conditions.push("fs.fee_type NOT IN ('Tournament Team', 'Match Team')");
        }

        // If batch_id filter passed and user is NOT a coach (coaches are handled above)
        if ((!authUser || !authUser.isCoach) && batchId && isPositiveInt(batchId)) {
            conditions.push(`COALESCE(fs.user_id, ttp.user_id, mp.user_id) IN (
                SELECT DISTINCT COALESCE(up.user_id, ap.user_id)
                FROM cst_batch_players bp
                JOIN cst_user_programs up ON up.id = bp.user_program_id AND up.is_deleted = 0
                LEFT JOIN cst_admission_players ap ON ap.id = up.admission_players_id AND ap.is_deleted = 0
                WHERE bp.batch_id = ?
                  AND (bp.status = 'Active' OR bp.status = 1)
                  AND COALESCE(up.user_id, ap.user_id) IS NOT NULL
            )`);
            values.push(Number(batchId));
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        connection = await pool.getConnection();

        let rows = [];
        if (!feeType || feeType !== "Program Fee") {
            const [fsRows] = await connection.execute(
                `SELECT
                    fs.*,
                    a.academy_name,
                    b.branch_name,
                    t.tournament_name,
                    t.start_date AS tournament_start_date,
                    t.end_date AS tournament_end_date,
                    mt.match_no,
                    mt.match_date,
                    mt.match_time,
                    mt.match_type,
                    gb.booking_date,
                    g.ground_name,
                    batch_info.batch_id,
                    batch_info.batch_name,
                    COALESCE(u.first_name, ttp_u.first_name, mp_u.first_name) AS first_name,
                    COALESCE(u.last_name, ttp_u.last_name, mp_u.last_name) AS last_name,
                    COALESCE(op.player_name, ttp_op.player_name, mp_op.player_name) AS outside_player_name,
                    gb.customer_name,
                    tt_team.team_name AS tournament_team_name,
                    tt_team.team_code AS tournament_team_code,
                    tt.team_id AS tournament_base_team_id,
                    tt.registration_no AS tournament_team_registration_no,
                    mt_t.team_name AS match_team_name,
                    mt_team.team_id AS match_base_team_id,
                    COALESCE(
                        NULLIF(TRIM(CONCAT_WS(' ',
                            NULLIF(TRIM(COALESCE(u.first_name, ttp_u.first_name, mp_u.first_name, '')), ''),
                            NULLIF(TRIM(COALESCE(u.last_name, ttp_u.last_name, mp_u.last_name, '')), '')
                        )), ''),
                        NULLIF(TRIM(COALESCE(op.player_name, ttp_op.player_name, mp_op.player_name, '')), ''),
                        NULLIF(TRIM(COALESCE(gb.customer_name, '')), '')
                    ) AS player_name,
                    COALESCE(op.id, ttp_op.id, mp_op.id) AS outside_player_record_id,
                    NULL AS program_name,
                    NULL AS fee_month,
                    NULL AS due_date,
                    NULL AS program_fee_id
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
                 LEFT JOIN cst_matches mt
                    ON mt.id = COALESCE(fs.match_id, mp.match_id)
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
                 LEFT JOIN (
                     SELECT
                         COALESCE(up.user_id, ap.user_id) AS player_user_id,
                         MAX(b.id) AS batch_id,
                         MAX(b.batch_name) AS batch_name
                     FROM cst_batch_players bp
                     JOIN cst_batches b ON b.id = bp.batch_id
                     JOIN cst_user_programs up ON up.id = bp.user_program_id
                     LEFT JOIN cst_admission_players ap ON ap.id = up.admission_players_id
                     WHERE (bp.status = 'Active' OR bp.status = 1)
                       AND b.is_deleted = 0
                     GROUP BY player_user_id
                 ) batch_info ON batch_info.player_user_id = COALESCE(fs.user_id, ttp.user_id, mp.user_id)
                 ${whereClause}
                 ORDER BY fs.id DESC`,
                values
            );
            rows = fsRows;
        }

        // Query cst_player_program_fees only when not filtering by match/tournament/ground-booking
        const hasSpecificEntityFilter = [
            "tournament_id",
            "tournament_team_id",
            "tournament_team_player_id",
            "match_id",
            "match_team_id",
            "match_player_id",
            "ground_booking_id",
        ].some((field) => {
            const val = searchParams.get(field);
            return val !== null && val !== "";
        });

        let ppfRows = [];
        if ((!feeType || feeType === "Program Fee") && !hasSpecificEntityFilter) {
            const ppfConditions = ["up.is_deleted = 0", "ap.is_deleted = 0", "p.is_deleted = 0"];
            const ppfValues = [];

            if (authUser) {
                if (authUser.isCoach) {
                    if (authUser.academy_id) {
                        ppfConditions.push("f.academy_id = ?");
                        ppfValues.push(authUser.academy_id);
                    }
                    // Coach only sees players in their assigned batches
                    ppfConditions.push(`bp.batch_id IN (
                        SELECT batch_id FROM cst_batch_coaches
                        WHERE coach_user_id = ? AND status = 1 AND is_deleted = 0
                    )`);
                    ppfValues.push(authUser.id);
                } else if (authUser.isBranchAdmin && authUser.branch_id) {
                    ppfConditions.push("f.branch_id = ? AND f.academy_id = ?");
                    ppfValues.push(authUser.branch_id, authUser.academy_id);
                } else if (authUser.isAcademyAdmin && authUser.academy_id) {
                    ppfConditions.push("f.academy_id = ?");
                    ppfValues.push(authUser.academy_id);
                    const branchIdParam = searchParams.get("branch_id");
                    if (branchIdParam && isPositiveInt(branchIdParam)) {
                        ppfConditions.push("f.branch_id = ?");
                        ppfValues.push(Number(branchIdParam));
                    }
                } else if (authUser.isAccountant && authUser.academy_id) {
                    ppfConditions.push("f.academy_id = ?");
                    ppfValues.push(authUser.academy_id);
                    if (authUser.branch_id) {
                        ppfConditions.push("f.branch_id = ?");
                        ppfValues.push(authUser.branch_id);
                    } else if (authUser.accessibleBranchIds && authUser.accessibleBranchIds.length > 0) {
                        ppfConditions.push(`f.branch_id IN (${authUser.accessibleBranchIds.map(() => "?").join(",")})`);
                        ppfValues.push(...authUser.accessibleBranchIds);
                    }
                } else if (authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
                    if (authUser.academy_id) {
                        ppfConditions.push("f.academy_id = ?");
                        ppfValues.push(authUser.academy_id);
                    }
                    ppfConditions.push("(up.user_id = ? OR ap.user_id = ?)");
                    ppfValues.push(authUser.id, authUser.id);
                } else if (!authUser.isSuperAdmin && authUser.academy_id) {
                    ppfConditions.push("f.academy_id = ?");
                    ppfValues.push(authUser.academy_id);
                    if (authUser.accessibleBranchIds && authUser.accessibleBranchIds.length > 0) {
                        ppfConditions.push(`(f.branch_id IS NULL OR f.branch_id IN (${authUser.accessibleBranchIds.map(() => "?").join(",")}))`);
                        ppfValues.push(...authUser.accessibleBranchIds);
                    }
                } else if (authUser.isSuperAdmin) {
                    const targetAcademyId = searchParams.get("academy_id");
                    if (targetAcademyId && isPositiveInt(targetAcademyId)) {
                        ppfConditions.push("f.academy_id = ?");
                        ppfValues.push(Number(targetAcademyId));
                    }
                    const targetBranchId = searchParams.get("branch_id");
                    if (targetBranchId && isPositiveInt(targetBranchId)) {
                        ppfConditions.push("f.branch_id = ?");
                        ppfValues.push(Number(targetBranchId));
                    }
                }
            }

            const targetUserId = searchParams.get("user_id");
            if (targetUserId && isPositiveInt(targetUserId)) {
                ppfConditions.push("(up.user_id = ? OR ap.user_id = ?)");
                ppfValues.push(Number(targetUserId), Number(targetUserId));
            }

            if (batchId && isPositiveInt(batchId)) {
                ppfConditions.push("bp.batch_id = ?");
                ppfValues.push(Number(batchId));
            }

            if (status) {
                ppfConditions.push("f.payment_status = ?");
                ppfValues.push(status);
            }

            const ppfWhere = ppfConditions.length ? `WHERE ${ppfConditions.join(" AND ")}` : "";

            const [pRows] = await connection.execute(
                `SELECT
                    CONCAT('ppf_', f.id) AS id,
                    f.id AS program_fee_id,
                    f.academy_id,
                    f.branch_id,
                    'Program Fee' AS fee_type,
                    NULL AS tournament_id,
                    NULL AS tournament_team_id,
                    NULL AS tournament_team_player_id,
                    NULL AS match_id,
                    NULL AS match_team_id,
                    NULL AS match_player_id,
                    NULL AS ground_booking_id,
                    COALESCE(up.user_id, ap.user_id) AS user_id,
                    NULL AS outside_player_id,
                    f.total_amount AS fee_amount,
                    f.paid_amount AS paid_amount,
                    f.due_amount AS balance_amount,
                    f.payment_status AS status,
                    f.remarks,
                    NULL AS created_by,
                    f.created_at,
                    f.updated_at,
                    a.academy_name,
                    b.branch_name,
                    NULL AS tournament_name,
                    NULL AS tournament_start_date,
                    NULL AS tournament_end_date,
                    NULL AS match_no,
                    NULL AS match_date,
                    NULL AS match_time,
                    NULL AS match_type,
                    NULL AS booking_date,
                    NULL AS ground_name,
                    bp.batch_id,
                    bat.batch_name,
                    COALESCE(u.first_name, ap.first_name) AS first_name,
                    COALESCE(u.last_name, ap.last_name) AS last_name,
                    NULL AS outside_player_name,
                    NULL AS tournament_team_name,
                    NULL AS match_team_name,
                    CONCAT(COALESCE(u.first_name, ap.first_name, ''), ' ', COALESCE(u.last_name, ap.last_name, '')) AS player_name,
                    NULL AS outside_player_record_id,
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
                JOIN cst_batch_players bp ON bp.user_program_id = up.id AND (bp.status = 'Active' OR bp.status = 1)
                JOIN cst_batches bat ON bat.id = bp.batch_id AND bat.is_deleted = 0
                ${ppfWhere}
                ORDER BY f.id DESC`,
                ppfValues
            );
            ppfRows = pRows;
        }

        const combinedRows = [...rows, ...ppfRows];
        combinedRows.sort((a, b) => {
            const dateA = new Date(a.created_at || a.due_date || a.match_date || 0).getTime();
            const dateB = new Date(b.created_at || b.due_date || b.match_date || 0).getTime();
            return dateB - dateA;
        });

        return NextResponse.json({
            success: true,
            count: combinedRows.length,
            data: combinedRows,
        });
    } catch (error) {
        console.error("GET fee status error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch fee records.",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// POST /api/fee-status
export async function POST(request) {
    const authResult = await getAuthenticatedUser(request);
    const authUser = authResult?.user || (authResult?.id ? authResult : null);
    if (!authUser || authResult?.errorResponse) {
        return authResult?.errorResponse || NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
    }
    if (authUser.isCoach || authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
        return NextResponse.json(
            { success: false, message: "Coaches and Players do not have permission to manage fee status" },
            { status: 403 }
        );
    }

    let connection;

    try {
        const body = await request.json();

        const errors = {};

        if (!isPositiveInt(body.academy_id)) {
            errors.academy_id = "Please select an academy.";
        }
        if (!body.fee_type || !FEE_TYPES.includes(body.fee_type)) {
            errors.fee_type = "Valid fee type is required.";
        }
        if (body.fee_amount !== undefined && !isValidAmount(body.fee_amount)) {
            errors.fee_amount = "Fee amount must be a valid non-negative amount.";
        }
        if (body.paid_amount !== undefined && !isValidAmount(body.paid_amount)) {
            errors.paid_amount = "Paid amount must be a valid non-negative amount.";
        }

        const data = {
            academy_id: Number(body.academy_id),
            branch_id: getNullableId(body.branch_id),
            fee_type: body.fee_type,

            tournament_id: getNullableId(body.tournament_id),
            tournament_team_id: getNullableId(body.tournament_team_id),
            tournament_team_player_id: getNullableId(
                body.tournament_team_player_id
            ),

            match_id: getNullableId(body.match_id),
            match_team_id: getNullableId(body.match_team_id),
            match_player_id: getNullableId(body.match_player_id),

            ground_booking_id: getNullableId(body.ground_booking_id),

            user_id: getNullableId(body.user_id),
            outside_player_id: getNullableId(body.outside_player_id),

            fee_amount:
                body.fee_amount === undefined
                    ? 0
                    : Number(body.fee_amount),

            paid_amount:
                body.paid_amount === undefined
                    ? 0
                    : Number(body.paid_amount),

            remarks: getNullableText(body.remarks),
            created_by: getNullableId(body.created_by) || (authUser?.id ? Number(authUser.id) : null),
        };

        if (!authUser.isSuperAdmin) {
            data.academy_id = authUser.academy_id;
            if (authUser.isBranchAdmin) {
                data.branch_id = authUser.branch_id;
            } else if (data.branch_id && authUser.accessibleBranchIds && authUser.accessibleBranchIds.length > 0) {
                if (!authUser.accessibleBranchIds.includes(data.branch_id)) {
                    return NextResponse.json(
                        { success: false, message: "Forbidden. You are not assigned to this branch." },
                        { status: 403 }
                    );
                }
            }
        } else if (data.academy_id && data.branch_id) {
            const isBelong = await validateBranchBelongsToAcademy(data.branch_id, data.academy_id);
            if (!isBelong) {
                errors.branch_id = "Branch does not belong to selected academy.";
            }
        }

        if (data.paid_amount > data.fee_amount) {
            errors.paid_amount = "Paid amount cannot exceed fee amount.";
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

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                { success: false, message: Object.values(errors)[0], errors },
                { status: 400 }
            );
        }

        const status = body.status ?? getCalculatedStatus(
            data.fee_amount,
            data.paid_amount
        );

        if (!FEE_STATUSES.includes(status)) {
            errors.status = "Invalid fee status.";
            return NextResponse.json(
                { success: false, message: errors.status, errors },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();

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
            const [rows] = await connection.execute(
                `SELECT id FROM ${table} WHERE id = ? LIMIT 1`,
                [Number(value)]
            );
            if (!rows.length) {
                errors[field] = msg;
            }
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                { success: false, message: Object.values(errors)[0], errors },
                { status: 400 }
            );
        }

        await connection.beginTransaction();

        // Prevent duplicate active fee status records for the same event participant
        if (data.fee_type === "Tournament Player" && data.tournament_team_player_id) {
            const [dups] = await connection.execute(
                `SELECT id FROM cst_fee_status WHERE fee_type = 'Tournament Player' AND tournament_team_player_id = ? AND status != 'Cancelled' LIMIT 1`,
                [data.tournament_team_player_id]
            );
            if (dups.length > 0) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "A fee record already exists for this tournament team player." },
                    { status: 409 }
                );
            }
        } else if (data.fee_type === "Match Player" && data.match_player_id) {
            const [dups] = await connection.execute(
                `SELECT id FROM cst_fee_status WHERE fee_type = 'Match Player' AND match_player_id = ? AND status != 'Cancelled' LIMIT 1`,
                [data.match_player_id]
            );
            if (dups.length > 0) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "A fee record already exists for this match player." },
                    { status: 409 }
                );
            }
        } else if (data.fee_type === "Tournament Team" && data.tournament_team_id) {
            const [dups] = await connection.execute(
                `SELECT id FROM cst_fee_status WHERE fee_type = 'Tournament Team' AND tournament_team_id = ? AND status != 'Cancelled' LIMIT 1`,
                [data.tournament_team_id]
            );
            if (dups.length > 0) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "A fee record already exists for this tournament team." },
                    { status: 409 }
                );
            }
        } else if (data.fee_type === "Match Team" && data.match_team_id) {
            const [dups] = await connection.execute(
                `SELECT id FROM cst_fee_status WHERE fee_type = 'Match Team' AND match_team_id = ? AND status != 'Cancelled' LIMIT 1`,
                [data.match_team_id]
            );
            if (dups.length > 0) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "A fee record already exists for this match team." },
                    { status: 409 }
                );
            }
        }

        const [result] = await connection.execute(
            `INSERT INTO cst_fee_status (
                academy_id,
                branch_id,
                fee_type,
                tournament_id,
                tournament_team_id,
                tournament_team_player_id,
                match_id,
                match_team_id,
                match_player_id,
                ground_booking_id,
                user_id,
                outside_player_id,
                fee_amount,
                paid_amount,
                status,
                remarks,
                created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
                status,
                data.remarks,
                data.created_by,
            ]
        );

        await connection.commit();

        return NextResponse.json(
            {
                success: true,
                message: "Fee record created successfully.",
                id: result.insertId,
            },
            { status: 201 }
        );
    } catch (error) {
        if (connection) await connection.rollback();

        console.error("POST fee status error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to create fee record.",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}