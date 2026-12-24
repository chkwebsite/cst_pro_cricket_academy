import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import { getNextMatchNumber } from "@/app/components/lib/matches";
import { autoUpdateTodayLiveMatches } from "@/app/components/lib/match-date-validator";
import {
    checkExternalGroundAvailability,
    ensureExternalGroundSchema,
    generateUniqueBookingReference,
    isValidTimeRange,
    normalizeTimeString,
} from "@/app/components/lib/external-grounds";
import { dispatchNewExternalGroundBookingNotifications } from "@/app/components/lib/external-ground-notifications";

const isValidMatchDate = (value) => {
    if (typeof value !== "string") {
        return false;
    }

    // Format must be YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split("-").map(Number);

    // Validate actual calendar date
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
};

const validMatchTypes = [
    "Practice",
    "Friendly",
    "League",
    "Tournament",
    "Knockout",
];

const validStatuses = [
    "Scheduled",
    "Live",
    "Completed",
    "Cancelled",
    "Postponed",
];

const validTossDecisions = ["Bat", "Bowl"];

const isPositiveId = (value) =>
    Number.isInteger(Number(value)) && Number(value) > 0;

const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) {
        return false;
    }


    const date = new Date(`${value} T00:00:00Z`);

    return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    );


};

const isValidTime = (value) =>
    /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);

// GET: Fetch matches with filters
export async function GET(request) {
    let connection;


    try {
        connection = await pool.getConnection();

        // Auto-update match status:
        // 1) Match Date matches today's date -> Status 'Live' (cst_matches & cst_tournament_matches)
        // 2) Match Date is back date (< today's date) -> Status 'Completed' (if not Completed or Cancelled)
        try {
            await autoUpdateTodayLiveMatches(connection);

            const todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

            // Back date matches -> Completed
            await connection.execute(
                `UPDATE cst_matches
                 SET status = 'Completed', updated_at = NOW()
                 WHERE (match_date < CURDATE() AND match_date < DATE(DATE_ADD(NOW(), INTERVAL 330 MINUTE)) AND match_date < ?)
                   AND status NOT IN ('Completed', 'Cancelled')`,
                [todayIST]
            );
        } catch (autoStatusErr) {
            console.error("Auto-update match statuses error:", autoStatusErr);
        }

        const { searchParams } = new URL(request.url);

        if (searchParams.get("next_no") === "true") {
            const authUser = await getAuthUser(request);
            const academyIdParam = searchParams.get("academy_id");
            const academyId =
                academyIdParam ||
                (authUser && !authUser.isSuperAdmin ? authUser.academy_id : null);
            const nextInfo = await getNextMatchNumber({ academyId, connection });
            return NextResponse.json(nextInfo);
        }

        const filters = {
            id: searchParams.get("id"),
            academy_id: searchParams.get("academy_id"),
            branch_id: searchParams.get("branch_id"),
            tournament_id: searchParams.get("tournament_id"),
            team_id: searchParams.get("team_id"),
            team_a_id: searchParams.get("team_a_id"),
            team_b_id: searchParams.get("team_b_id"),
            match_no: searchParams.get("match_no"),
            match_type: searchParams.get("match_type"),
            match_date: searchParams.get("match_date"),
            date_from: searchParams.get("date_from"),
            date_to: searchParams.get("date_to"),
            ground_id: searchParams.get("ground_id"),
            booking_id: searchParams.get("booking_id"),
            status: searchParams.get("status"),
            exclude_status: searchParams.get("exclude_status"),
            search: searchParams.get("search"),
        };

        if (filters.team_id && !isPositiveId(filters.team_id)) {
            return NextResponse.json(
                { success: false, message: "team_id must be a positive integer." },
                { status: 400 }
            );
        }

        const authUser = await getAuthUser(request);
        let currentUmpireId = authUser?.umpire_id || null;
        if (authUser && (authUser.isUmpire || String(authUser.user_type || "").toLowerCase().includes("umpire")) && !currentUmpireId) {
            const [uRows] = await connection.query(
                "SELECT id FROM cst_umpires WHERE user_id = ? AND is_deleted = 0 LIMIT 1",
                [authUser.id]
            );
            if (uRows.length > 0) currentUmpireId = uRows[0].id;
        }

        const safeUmpireParam = currentUmpireId ? Number(currentUmpireId) : -1;

        let sql = `
    SELECT
    m.id,
        m.academy_id,
        m.branch_id,
        m.tournament_id,
        m.team_a_id,
        m.team_b_id,
        m.match_no,
        m.match_type,
        m.overs,
        m.match_fee,
        (SELECT mt.match_fee FROM cst_match_teams mt WHERE mt.match_id = m.id AND mt.team_side = 'A' LIMIT 1) AS team_a_fee,
        (SELECT mt.match_fee FROM cst_match_teams mt WHERE mt.match_id = m.id AND mt.team_side = 'B' LIMIT 1) AS team_b_fee,
        m.match_date,
        m.match_time,
        TIME_FORMAT(COALESCE(egb.end_time, m.match_end_time), '%H:%i:%s') AS match_end_time,
        m.ground_id,
        m.booking_id,
        m.ground_source,
        m.external_ground_id,
        m.external_booking_id,
        COALESCE(egb.booking_status, m.external_booking_status) AS external_booking_status,
        m.toss_winner_team_id,
        m.toss_decision,
        m.status,
        m.remarks,
        m.created_by,
        m.created_at,
        m.updated_at,

        a.academy_name,
        b.branch_name,

        t.tournament_name,
        t.overs AS tournament_overs,
        (SELECT ttp.player_fee
         FROM cst_tournament_team_players ttp
         JOIN cst_tournament_teams tt ON tt.id = ttp.tournament_team_id
         WHERE tt.tournament_id = m.tournament_id
           AND (tt.team_id = m.team_a_id OR tt.team_id = m.team_b_id)
           AND ttp.player_fee > 0
         LIMIT 1) AS tournament_player_fee,

        ta.team_name AS team_a_name,
        ta.team_code AS team_a_code,
        ta.team_type AS team_a_type,

        tb.team_name AS team_b_name,
        tb.team_code AS team_b_code,
        tb.team_type AS team_b_type,

        (SELECT CONCAT(
            COALESCE(total_runs, 0),
            '/',
            COALESCE(total_wickets, 0),
            IF(total_overs IS NOT NULL AND total_overs != '' AND total_overs != '0', CONCAT(' (', total_overs, ' ov)'), '')
         )
         FROM cst_match_innings
         WHERE match_id = m.id AND batting_team_id = m.team_a_id
         ORDER BY innings_no DESC LIMIT 1) AS team_a_score,

        (SELECT CONCAT(
            COALESCE(total_runs, 0),
            '/',
            COALESCE(total_wickets, 0),
            IF(total_overs IS NOT NULL AND total_overs != '' AND total_overs != '0', CONCAT(' (', total_overs, ' ov)'), '')
         )
         FROM cst_match_innings
         WHERE match_id = m.id AND batting_team_id = m.team_b_id
         ORDER BY innings_no DESC LIMIT 1) AS team_b_score,

        (SELECT COUNT(*) FROM cst_match_innings WHERE match_id = m.id) AS innings_count,
        (SELECT COUNT(*) FROM cst_match_scorecard WHERE match_id = m.id) AS scorecard_count,
        (SELECT COUNT(*) FROM cst_match_players WHERE match_id = m.id AND team_id = m.team_a_id AND status = 1) AS team_a_players_count,
        (SELECT COUNT(*) FROM cst_match_players WHERE match_id = m.id AND team_id = m.team_b_id AND status = 1) AS team_b_players_count,

         COALESCE(
             (SELECT u.umpire_name
              FROM cst_match_umpires mu
              INNER JOIN cst_umpires u ON u.id = mu.umpire_id
              WHERE mu.match_id = m.id AND mu.umpire_id = ${safeUmpireParam}
              LIMIT 1),
             (SELECT u.umpire_name
              FROM cst_match_umpires mu
              INNER JOIN cst_umpires u ON u.id = mu.umpire_id
              WHERE mu.match_id = m.id
              ORDER BY mu.id ASC LIMIT 1),
             (SELECT u.umpire_name
              FROM cst_ground_bookings gb_u
              INNER JOIN cst_umpires u ON u.id = gb_u.umpire_id
              WHERE gb_u.id = m.booking_id
              LIMIT 1)
         ) AS umpire_name,
         COALESCE(
             (SELECT mu.fee_amount FROM cst_match_umpires mu WHERE mu.match_id = m.id AND mu.umpire_id = ${safeUmpireParam} LIMIT 1),
             (SELECT mu.fee_amount FROM cst_match_umpires mu WHERE mu.match_id = m.id ORDER BY mu.id ASC LIMIT 1),
             (SELECT uf.fee_amount
              FROM cst_ground_bookings gb_u
              INNER JOIN cst_umpire_fees uf ON uf.id = gb_u.umpire_fee_id
              WHERE gb_u.id = m.booking_id LIMIT 1),
             0
         ) AS umpire_fee_amount,

        COALESCE(
            (SELECT mu.fee_amount FROM cst_match_umpires mu WHERE mu.match_id = m.id AND mu.umpire_id = ${safeUmpireParam} LIMIT 1),
            (SELECT uf.fee_amount FROM cst_ground_bookings gb_u JOIN cst_umpire_fees uf ON uf.id = gb_u.umpire_fee_id WHERE gb_u.id = m.booking_id AND gb_u.umpire_id = ${safeUmpireParam} LIMIT 1),
            0
        ) AS umpire_match_fee,
        COALESCE(
            (SELECT up.payment_status FROM cst_umpire_payments up WHERE (up.match_id = m.id OR (m.booking_id IS NOT NULL AND up.booking_id = m.booking_id)) AND up.umpire_id = ${safeUmpireParam} ORDER BY up.id DESC LIMIT 1),
            (SELECT mu.payment_status FROM cst_match_umpires mu WHERE mu.match_id = m.id AND mu.umpire_id = ${safeUmpireParam} LIMIT 1),
            'Pending'
        ) AS umpire_payment_status,
        COALESCE(
            (SELECT mu.umpire_role FROM cst_match_umpires mu WHERE mu.match_id = m.id AND mu.umpire_id = ${safeUmpireParam} LIMIT 1),
            'Official Umpire'
        ) AS umpire_role,
        (SELECT uf.fee_amount FROM cst_ground_bookings gb_u JOIN cst_umpire_fees uf ON uf.id = gb_u.umpire_fee_id WHERE gb_u.id = m.booking_id AND gb_u.umpire_id = ${safeUmpireParam} LIMIT 1) AS umpire_booking_fee,

        tw.team_name AS toss_winner_team_name,

        COALESCE(eg.ground_name, g.ground_name) AS ground_name,
        g.ground_name AS own_ground_name,
        gb.booking_no,
        eg.ground_name AS external_ground_name,
        eg.ground_code AS external_ground_code,
        eg.address AS external_ground_address,
        eg.city AS external_ground_city,
        eg.ground_type AS external_ground_type,
        eg.owner_name AS external_owner_name,
        eg.owner_mobile AS external_owner_mobile,
        eg.ground_charges AS external_ground_charges,
        eg.hourly_charges AS external_hourly_charges,
        eg.match_charges AS external_match_charges,
        egb.booking_reference AS external_booking_reference,
        DATE_FORMAT(egb.booking_date, '%Y-%m-%d') AS external_booking_date,
        TIME_FORMAT(egb.start_time, '%H:%i:%s') AS external_booking_start_time,
        TIME_FORMAT(egb.end_time, '%H:%i:%s') AS external_booking_end_time,
        egb.management_remarks AS external_management_remarks,
        egb.rejection_reason AS external_rejection_reason

        FROM cst_matches m

        LEFT JOIN cst_academy a
            ON a.id = m.academy_id

        LEFT JOIN cst_branch b
            ON b.id = m.branch_id

        LEFT JOIN cst_tournaments t
            ON t.id = m.tournament_id

        INNER JOIN cst_teams ta
            ON ta.id = m.team_a_id

        INNER JOIN cst_teams tb
            ON tb.id = m.team_b_id

        LEFT JOIN cst_teams tw
            ON tw.id = m.toss_winner_team_id

        LEFT JOIN cst_ground g
            ON g.id = m.ground_id

        LEFT JOIN cst_ground_bookings gb
            ON gb.id = m.booking_id

        LEFT JOIN cst_external_grounds eg
            ON eg.id = m.external_ground_id

        LEFT JOIN cst_external_ground_bookings egb
            ON egb.id = m.external_booking_id

        WHERE 1 = 1
        `;

        const values = [];

        if (filters.id) {
            sql += " AND m.id = ?";
            values.push(filters.id);
        }

        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        if (authUser && !isPublicScope) {
            if (authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
                sql += ` AND (
                    m.id IN (SELECT mp_p.match_id FROM cst_match_players mp_p WHERE mp_p.user_id = ?)
                    OR m.team_a_id IN (SELECT tp_p.team_id FROM cst_team_players tp_p WHERE tp_p.user_id = ? AND tp_p.is_deleted = 0)
                    OR m.team_b_id IN (SELECT tp_p2.team_id FROM cst_team_players tp_p2 WHERE tp_p2.user_id = ? AND tp_p2.is_deleted = 0)
                    OR m.team_a_id IN (
                        SELECT tt_p.team_id FROM cst_tournament_team_players ttp_p
                        JOIN cst_tournament_teams tt_p ON tt_p.id = ttp_p.tournament_team_id
                        WHERE ttp_p.user_id = ? AND ttp_p.is_deleted = 0 AND tt_p.is_deleted = 0
                    )
                    OR m.team_b_id IN (
                        SELECT tt_p2.team_id FROM cst_tournament_team_players ttp_p2
                        JOIN cst_tournament_teams tt_p2 ON tt_p2.id = ttp_p2.tournament_team_id
                        WHERE ttp_p2.user_id = ? AND ttp_p2.is_deleted = 0 AND tt_p2.is_deleted = 0
                    )
                )`;
                values.push(authUser.id, authUser.id, authUser.id, authUser.id, authUser.id);
            } else if (authUser.isUmpire || String(authUser.user_type || "").toLowerCase().includes("umpire")) {
                if (currentUmpireId) {
                    sql += ` AND (
                        m.id IN (SELECT match_id FROM cst_match_umpires WHERE umpire_id = ?)
                        OR m.booking_id IN (SELECT id FROM cst_ground_bookings WHERE umpire_id = ?)
                    )`;
                    values.push(currentUmpireId, currentUmpireId);
                } else {
                    sql += " AND 1 = 0";
                }
            } else if (authUser.isBranchAdmin && authUser.branch_id) {
                sql += ` AND (
                    (m.academy_id = ? OR (m.academy_id IS NULL AND (g.academy_id = ? OR ta.academy_id = ? OR tb.academy_id = ? OR t.academy_id = ?)))
                    AND (
                        m.branch_id = ?
                        OR g.branch_id = ?
                        OR ta.branch_id = ?
                        OR tb.branch_id = ?
                        OR (m.branch_id IS NULL AND g.branch_id IS NULL AND ta.branch_id IS NULL AND tb.branch_id IS NULL)
                    )
                )`;
                values.push(
                    authUser.academy_id, authUser.academy_id, authUser.academy_id, authUser.academy_id, authUser.academy_id,
                    authUser.branch_id, authUser.branch_id, authUser.branch_id, authUser.branch_id
                );
            } else if (authUser.isAcademyAdmin && authUser.academy_id) {
                sql += ` AND (
                    m.academy_id = ?
                    OR (m.academy_id IS NULL AND (g.academy_id = ? OR ta.academy_id = ? OR tb.academy_id = ? OR t.academy_id = ?))
                )`;
                values.push(
                    authUser.academy_id, authUser.academy_id, authUser.academy_id, authUser.academy_id, authUser.academy_id
                );
                if (filters.branch_id) {
                    sql += " AND (m.branch_id = ? OR g.branch_id = ? OR ta.branch_id = ?)";
                    values.push(filters.branch_id, filters.branch_id, filters.branch_id);
                }
            } else if (!authUser.isSuperAdmin && authUser.academy_id) {
                sql += ` AND (
                    m.academy_id = ?
                    OR (m.academy_id IS NULL AND (g.academy_id = ? OR ta.academy_id = ? OR tb.academy_id = ? OR t.academy_id = ?))
                )`;
                values.push(
                    authUser.academy_id, authUser.academy_id, authUser.academy_id, authUser.academy_id, authUser.academy_id
                );
            } else {
                if (filters.academy_id && filters.academy_id !== "all" && filters.academy_id !== "ALL") { sql += " AND m.academy_id = ?"; values.push(filters.academy_id); }
                if (filters.branch_id && filters.branch_id !== "all" && filters.branch_id !== "ALL") { sql += " AND m.branch_id = ?"; values.push(filters.branch_id); }
            }
        } else {
            if (filters.academy_id && filters.academy_id !== "all" && filters.academy_id !== "ALL") { sql += " AND m.academy_id = ?"; values.push(filters.academy_id); }
            if (filters.branch_id && filters.branch_id !== "all" && filters.branch_id !== "ALL") { sql += " AND m.branch_id = ?"; values.push(filters.branch_id); }
        }

        if (filters.tournament_id) {
            sql += " AND m.tournament_id = ?";
            values.push(filters.tournament_id);
        }

        if (filters.team_id) {
            sql += " AND (m.team_a_id = ? OR m.team_b_id = ?)";
            values.push(Number(filters.team_id), Number(filters.team_id));
        }

        if (filters.team_a_id) {
            sql += " AND m.team_a_id = ?";
            values.push(filters.team_a_id);
        }

        if (filters.team_b_id) {
            sql += " AND m.team_b_id = ?";
            values.push(filters.team_b_id);
        }

        if (filters.match_no) {
            sql += " AND m.match_no LIKE ?";
            values.push(`% ${filters.match_no}% `);
        }

        if (filters.match_type) {
            sql += " AND m.match_type = ?";
            values.push(filters.match_type);
        }

        if (filters.match_date) {
            sql += " AND m.match_date = ?";
            values.push(filters.match_date);
        }

        if (filters.date_from) {
            sql += " AND m.match_date >= ?";
            values.push(filters.date_from);
        }

        if (filters.date_to) {
            sql += " AND m.match_date <= ?";
            values.push(filters.date_to);
        }

        if (filters.ground_id) {
            sql += " AND m.ground_id = ?";
            values.push(filters.ground_id);
        }

        if (filters.booking_id) {
            sql += " AND m.booking_id = ?";
            values.push(filters.booking_id);
        }

        if (filters.status) {
            sql += " AND m.status = ?";
            values.push(filters.status);
        }

        if (filters.exclude_status) {
            sql += " AND LOWER(m.status) != LOWER(?)";
            values.push(filters.exclude_status);
        }

        if (filters.search) {
            sql += `
    AND(
        m.match_no LIKE ?
        OR ta.team_name LIKE ?
        OR tb.team_name LIKE ?
        OR t.tournament_name LIKE ?
        OR g.ground_name LIKE ?
            )
        `;

            const searchValue = `% ${filters.search}% `;

            values.push(
                searchValue,
                searchValue,
                searchValue,
                searchValue,
                searchValue
            );
        }

        sql += " ORDER BY m.match_date DESC, m.match_time DESC, m.id DESC";

        const [rows] = await connection.execute(sql, values);

        const rowsWithCounts = rows.map((r) => {
            const inningsCount = Number(r.innings_count) || 0;
            const scorecardCount = Number(r.scorecard_count) || 0;
            const hasScores = Boolean(r.team_a_score || r.team_b_score);
            const hasScoreboard = inningsCount > 0 || scorecardCount > 0 || hasScores;
            return {
                ...r,
                innings_count: inningsCount,
                scorecard_count: scorecardCount,
                has_scoreboard: hasScoreboard,
                scoreboard_message: !hasScoreboard ? "Awaiting Scorecard" : null,
            };
        });

        return NextResponse.json({
            success: true,
            message: "Matches fetched successfully",
            total: rowsWithCounts.length,
            data: rowsWithCounts,
        });

    } catch (error) {
        console.error("GET Matches Error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch matches",
                error: error.message,
            },
            { status: 500 }
        );

    } finally {
        if (connection) connection.release();
    }


}

// POST: Create new match
export async function POST(request) {
    let connection;
    let transactionStarted = false;
    let createdExternalBookingId = null;
    let notificationActorId = null;

    try {
        await ensureExternalGroundSchema(pool);
        const body = await request.json();

        const rawGroundSource = String(body.ground_source || "").toLowerCase().trim();
        const ground_source =
            rawGroundSource === "external" || (!body.ground_id && body.external_ground_id)
                ? "external"
                : "own";
        const external_ground_id = body.external_ground_id || null;
        const match_end_time = body.match_end_time ?? body.end_time ?? null;

        const {
            academy_id,
            branch_id,
            tournament_id,
            team_a_id,
            team_b_id,
            match_no,
            match_type,
            overs,
            match_fee,
            match_date,
            match_time,
            ground_id: rawGroundId,
            booking_id: rawBookingId,
            toss_winner_team_id,
            toss_decision,
            status = "Scheduled",
            remarks,
            created_by,
        } = body;

        const ground_id = ground_source === "external" ? null : rawGroundId;
        const booking_id = ground_source === "external" ? null : rawBookingId;

        // Required fields
        if (
            !team_a_id ||
            !team_b_id ||
            !match_type ||
            !match_date
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "team_a_id, team_b_id, match_type and match_date are required",
                },
                { status: 400 }
            );
        }

        if (!isPositiveId(team_a_id) || !isPositiveId(team_b_id)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid team IDs",
                },
                { status: 400 }
            );
        }

        if (Number(team_a_id) === Number(team_b_id)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Team A and Team B must be different",
                },
                { status: 400 }
            );
        }

        if (!validMatchTypes.includes(match_type)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid match_type",
                },
                { status: 400 }
            );
        }

        if (!validStatuses.includes(status)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid match status",
                },
                { status: 400 }
            );
        }

        const finalMatchFee = match_fee !== undefined && match_fee !== null && match_fee !== ""
            ? Number(match_fee)
            : 0;
        if (!Number.isFinite(finalMatchFee) || finalMatchFee < 0) {
            return NextResponse.json(
                { success: false, message: "match_fee must be a positive number or zero" },
                { status: 400 }
            );
        }

        if (!isValidMatchDate(match_date)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "match_date must be a valid YYYY-MM-DD date",
                },
                { status: 400 }
            );
        }

        if (
            match_time !== undefined &&
            match_time !== null &&
            match_time !== "" &&
            !isValidTime(match_time)
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "match_time must use HH:MM or HH:MM:SS format",
                },
                { status: 400 }
            );
        }

        const optionalIds = [
            ["academy_id", academy_id],
            ["branch_id", branch_id],
            ["tournament_id", tournament_id],
            ["ground_id", ground_id],
            ["external_ground_id", external_ground_id],
            ["booking_id", booking_id],
            ["toss_winner_team_id", toss_winner_team_id],
            ["created_by", created_by],
        ];

        const normalizedStartTime = normalizeTimeString(match_time || body.start_time);
        const normalizedEndTime = normalizeTimeString(match_end_time);

        if (ground_source === "external") {
            if (!external_ground_id || !isPositiveId(external_ground_id)) {
                return NextResponse.json(
                    { success: false, message: "Please select an external ground." },
                    { status: 400 }
                );
            }
            if (!normalizedStartTime || !normalizedEndTime || !isValidTimeRange(normalizedStartTime, normalizedEndTime)) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Start time and end time are required for external ground matches (end time must be after start time).",
                    },
                    { status: 400 }
                );
            }
        }

        for (const [field, value] of optionalIds) {
            if (
                value !== undefined &&
                value !== null &&
                value !== "" &&
                !isPositiveId(value)
            ) {
                return NextResponse.json(
                    {
                        success: false,
                        message: `Invalid ${field} `,
                    },
                    { status: 400 }
                );
            }
        }

        if (
            toss_decision !== undefined &&
            toss_decision !== null &&
            toss_decision !== "" &&
            !validTossDecisions.includes(toss_decision)
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "toss_decision must be Bat or Bowl",
                },
                { status: 400 }
            );
        }

        if (
            toss_winner_team_id &&
            ![
                Number(team_a_id),
                Number(team_b_id),
            ].includes(Number(toss_winner_team_id))
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Toss winner must be Team A or Team B",
                },
                { status: 400 }
            );
        }

        if (
            toss_decision &&
            !toss_winner_team_id
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "toss_winner_team_id is required when toss_decision is provided",
                },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        // Validate teams
        const [teams] = await connection.execute(
            `
        SELECT id, academy_id, branch_id, is_deleted
        FROM cst_teams
        WHERE id IN(?, ?)
        FOR UPDATE
        `,
            [Number(team_a_id), Number(team_b_id)]
        );

        if (
            teams.length !== 2 ||
            teams.some((team) => Number(team.is_deleted) === 1)
        ) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                {
                    success: false,
                    message: "One or both teams do not exist or are deleted",
                },
                { status: 400 }
            );
        }

        // Validate academy
        if (academy_id !== undefined && academy_id !== null && academy_id !== "") {
            const [academies] = await connection.execute(
                "SELECT id FROM cst_academy WHERE id = ?",
                [Number(academy_id)]
            );

            if (academies.length === 0) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Academy not found",
                    },
                    { status: 404 }
                );
            }
        }

        // Validate branch belongs to selected academy
        if (branch_id !== undefined && branch_id !== null && branch_id !== "") {
            let branchSql = "SELECT id, academy_id FROM cst_branch WHERE id = ?";
            const branchValues = [Number(branch_id)];

            const [branches] = await connection.execute(
                branchSql,
                branchValues
            );

            if (branches.length === 0) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Branch not found",
                    },
                    { status: 404 }
                );
            }

            if (
                academy_id &&
                Number(branches[0].academy_id) !== Number(academy_id)
            ) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Branch does not belong to the selected academy",
                    },
                    { status: 400 }
                );
            }
        }

        // Validate tournament and academy relationship
        if (tournament_id !== undefined && tournament_id !== null && tournament_id !== "") {
            const [tournaments] = await connection.execute(
                `
            SELECT id, academy_id, branch_id, is_deleted
            FROM cst_tournaments
            WHERE id = ?
        FOR UPDATE
            `,
                [Number(tournament_id)]
            );

            if (
                tournaments.length === 0 ||
                Number(tournaments[0].is_deleted) === 1
            ) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Tournament not found or deleted",
                    },
                    { status: 404 }
                );
            }

            const tournament = tournaments[0];

            if (
                academy_id &&
                tournament.academy_id &&
                Number(academy_id) !== Number(tournament.academy_id)
            ) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Tournament does not belong to the selected academy",
                    },
                    { status: 400 }
                );
            }
        }

        // Validate ground
        if (ground_id !== undefined && ground_id !== null && ground_id !== "") {
            const [grounds] = await connection.execute(
                `
            SELECT id, academy_id, is_deleted
            FROM cst_ground
            WHERE id = ?
        `,
                [Number(ground_id)]
            );

            if (
                grounds.length === 0 ||
                Number(grounds[0].is_deleted) === 1
            ) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Ground not found or deleted",
                    },
                    { status: 404 }
                );
            }
        }

        let bookingSlotId = null;

        // Validate booking and ground relation
        if (booking_id !== undefined && booking_id !== null && booking_id !== "") {
            const [bookings] = await connection.execute(
                `
            SELECT
                id,
                ground_id,
                slot_id,
                DATE_FORMAT(booking_date, '%Y-%m-%d') AS booking_date,
                booking_status
            FROM cst_ground_bookings
            WHERE id = ?
        FOR UPDATE
            `,
                [Number(booking_id)]
            );

            if (bookings.length === 0) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Ground booking not found",
                    },
                    { status: 404 }
                );
            }

            bookingSlotId = bookings[0].slot_id;

            if (
                !ground_id ||
                Number(bookings[0].ground_id) !== Number(ground_id)
            ) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Booking does not belong to the selected ground",
                    },
                    { status: 400 }
                );
            }

            if (bookings[0].booking_date !== match_date) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Booking does not belong to the selected match date",
                    },
                    { status: 400 }
                );
            }

            if (!["Booked", "Confirmed"].includes(bookings[0].booking_status)) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    { success: false, message: "Ground booking is not active" },
                    { status: 409 }
                );
            }

            const [linkedMatches] = await connection.execute(
                "SELECT id FROM cst_matches WHERE booking_id = ? LIMIT 1 FOR UPDATE",
                [Number(booking_id)]
            );

            if (linkedMatches.length > 0) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    { success: false, message: "This booking is already linked to a match" },
                    { status: 409 }
                );
            }
        }

        if (ground_id) {
            const [activeBookings] = await connection.execute(
                `
            SELECT id
            FROM cst_ground_bookings
            WHERE ground_id = ?
                AND booking_date = ?
                AND booking_status IN ('Booked', 'Confirmed')
            FOR UPDATE
                `,
                [Number(ground_id), match_date]
            );

            if (activeBookings.some((booking) => Number(booking.id) !== Number(booking_id))) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    { success: false, message: "Not available ground for selected date" },
                    { status: 409 }
                );
            }
        }

        // Validate created_by
        if (created_by !== undefined && created_by !== null && created_by !== "") {
            const [users] = await connection.execute(
                "SELECT id FROM cst_users WHERE id = ? AND is_deleted = 0",
                [Number(created_by)]
            );

            if (users.length === 0) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Created-by user not found",
                    },
                    { status: 404 }
                );
            }
        }

        // Auto-set status to 'Live' if match date is today and status is 'Scheduled'
        let finalStatus = status;
        const matchDateStr = String(match_date).slice(0, 10);
        const todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
        const todayLocal = new Date().toLocaleDateString("en-CA");
        if (
            (matchDateStr === todayIST || matchDateStr === todayLocal) &&
            (!finalStatus || finalStatus === "Scheduled")
        ) {
            finalStatus = "Live";
        }

        // Auto-resolve academy_id, branch_id, and created_by if missing
        const authUserPost = await getAuthUser(request);
        let resolvedAcademyId = academy_id || authUserPost?.academy_id || null;
        let resolvedBranchId = branch_id || (authUserPost?.isBranchAdmin ? authUserPost.branch_id : null);
        let resolvedCreatedBy = created_by || authUserPost?.id || null;

        if (!resolvedAcademyId && ground_id) {
            const [gRows] = await connection.execute("SELECT academy_id, branch_id FROM cst_ground WHERE id = ?", [Number(ground_id)]);
            if (gRows.length > 0) {
                resolvedAcademyId = gRows[0].academy_id || null;
                if (!resolvedBranchId) resolvedBranchId = gRows[0].branch_id || null;
            }
        }
        if (!resolvedAcademyId && team_a_id) {
            const [tRows] = await connection.execute("SELECT academy_id, branch_id FROM cst_teams WHERE id = ?", [Number(team_a_id)]);
            if (tRows.length > 0) {
                if (!resolvedAcademyId) resolvedAcademyId = tRows[0].academy_id || null;
                if (!resolvedBranchId) resolvedBranchId = tRows[0].branch_id || null;
            }
        }

        notificationActorId = resolvedCreatedBy || authUserPost?.id || null;

        // Server-side transactional availability check for External Ground (across ALL academies)
        if (ground_source === "external") {
            if (!resolvedAcademyId) {
                await connection.rollback();
                transactionStarted = false;
                return NextResponse.json(
                    { success: false, message: "Academy context is required for external ground bookings." },
                    { status: 400 }
                );
            }
            const extAvailability = await checkExternalGroundAvailability(connection, {
                externalGroundId: Number(external_ground_id),
                bookingDate: matchDateStr,
                startTime: normalizedStartTime,
                endTime: normalizedEndTime,
                forUpdate: true,
            });
            if (!extAvailability.found || Number(extAvailability.ground.status) !== 1) {
                await connection.rollback();
                transactionStarted = false;
                return NextResponse.json(
                    {
                        success: false,
                        message: extAvailability.found
                            ? "Selected external ground is inactive."
                            : "Selected external ground not found.",
                    },
                    { status: extAvailability.found ? 400 : 404 }
                );
            }
            if (!extAvailability.available) {
                await connection.rollback();
                transactionStarted = false;
                const firstConflict = extAvailability.conflicts[0];
                return NextResponse.json(
                    {
                        success: false,
                        message:
                            firstConflict?.booking_status === "Confirmed"
                                ? "This ground is already booked by another academy for the selected time slot."
                                : "This ground already has an active pending booking request for the selected time slot.",
                        conflicts: extAvailability.conflicts,
                    },
                    { status: 409 }
                );
            }
        }

        // Resolve and validate overs
        let matchOvers = overs !== undefined && overs !== null && overs !== "" ? Number(overs) : null;
        if (matchOvers !== null) {
            if (!Number.isInteger(matchOvers) || matchOvers < 1 || matchOvers > 100) {
                await connection.rollback();
                transactionStarted = false;
                return NextResponse.json(
                    { success: false, message: "Match overs must be an integer between 1 and 100" },
                    { status: 400 }
                );
            }
        } else if (tournament_id) {
            const [tRows] = await connection.execute("SELECT overs FROM cst_tournaments WHERE id = ?", [Number(tournament_id)]);
            if (tRows.length > 0 && tRows[0].overs) {
                matchOvers = Number(tRows[0].overs);
            } else {
                matchOvers = 20;
            }
        } else {
            matchOvers = 20;
        }

        // Insert match
        const [result] = await connection.execute(
            `
        INSERT INTO cst_matches
        (
            academy_id,
            branch_id,
            tournament_id,
            team_a_id,
            team_b_id,
            match_no,
            match_type,
            overs,
            match_fee,
            match_date,
            match_time,
            match_end_time,
            ground_id,
            booking_id,
            ground_source,
            external_ground_id,
            external_booking_status,
            toss_winner_team_id,
            toss_decision,
            status,
            remarks,
            created_by
        )
    VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
            [
                resolvedAcademyId || null,
                resolvedBranchId || null,
                tournament_id || null,
                Number(team_a_id),
                Number(team_b_id),
                match_no || null,
                match_type,
                matchOvers,
                finalMatchFee,
                match_date,
                normalizedStartTime || match_time || null,
                normalizedEndTime || null,
                ground_id || null,
                booking_id || null,
                ground_source,
                ground_source === "external" ? Number(external_ground_id) : null,
                ground_source === "external" ? "Pending" : null,
                toss_winner_team_id || null,
                toss_decision || null,
                finalStatus,
                remarks || null,
                resolvedCreatedBy || null,
            ]
        );

        const matchId = result.insertId;

        if (ground_source === "external") {
            const bookingReference = await generateUniqueBookingReference(connection);
            const [egbIns] = await connection.execute(
                `INSERT INTO cst_external_ground_bookings (
                   booking_reference, academy_id, branch_id, external_ground_id,
                   match_id, tournament_id, booking_date, start_time, end_time,
                   requested_by, booking_status
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
                [
                    bookingReference,
                    Number(resolvedAcademyId),
                    resolvedBranchId ? Number(resolvedBranchId) : null,
                    Number(external_ground_id),
                    matchId,
                    tournament_id ? Number(tournament_id) : null,
                    matchDateStr,
                    normalizedStartTime,
                    normalizedEndTime,
                    resolvedCreatedBy ? Number(resolvedCreatedBy) : null,
                ]
            );
            createdExternalBookingId = egbIns.insertId;

            await connection.execute(
                `UPDATE cst_matches SET external_booking_id = ?, external_booking_status = 'Pending' WHERE id = ?`,
                [createdExternalBookingId, matchId]
            );

            await connection.execute(
                `INSERT INTO cst_external_ground_booking_logs (booking_id, old_status, new_status, remarks, updated_by)
                 VALUES (?, NULL, 'Pending', ?, ?)`,
                [createdExternalBookingId, "Booking request created with match", resolvedCreatedBy || null]
            );
        }

        if (booking_id) {
            const [bookingUpdate] = await connection.execute(
                `
                UPDATE cst_ground_bookings
                SET match_id = ?
                WHERE id = ?
                    AND ground_id = ?
                    AND slot_id = ?
                    AND booking_date = ?
                    AND booking_status IN ('Booked', 'Confirmed')
                    AND match_id IS NULL
                `,
                [
                    matchId,
                    Number(booking_id),
                    Number(ground_id),
                    Number(bookingSlotId),
                    match_date,
                ]
            );

            if (bookingUpdate.affectedRows !== 1) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Ground booking could not be linked to the match",
                    },
                    { status: 409 }
                );
            }
        }

        const feeA = body.team_a_fee !== undefined && body.team_a_fee !== null && body.team_a_fee !== ""
            ? Number(body.team_a_fee)
            : finalMatchFee;
        const feeB = body.team_b_fee !== undefined && body.team_b_fee !== null && body.team_b_fee !== ""
            ? Number(body.team_b_fee)
            : finalMatchFee;

        await connection.execute(
            `INSERT INTO cst_match_teams (match_id, team_id, team_side, match_fee, payment_status, status)
             VALUES (?, ?, 'A', ?, 'Pending', 1)`,
            [matchId, Number(team_a_id), feeA]
        );

        await connection.execute(
            `INSERT INTO cst_match_teams (match_id, team_id, team_side, match_fee, payment_status, status)
             VALUES (?, ?, 'B', ?, 'Pending', 1)`,
            [matchId, Number(team_b_id), feeB]
        );

        const [newMatch] = await connection.execute(
            "SELECT * FROM cst_matches WHERE id = ?",
            [matchId]
        );

        await connection.commit();
        transactionStarted = false;

        if (createdExternalBookingId) {
            await dispatchNewExternalGroundBookingNotifications({
                bookingId: createdExternalBookingId,
                actorUserId: notificationActorId,
                idempotencyKey: request.headers.get("x-idempotency-key") || null,
            });
        }

        const [enrichedNewMatch] = await connection.execute(
            `SELECT m.*,
                    COALESCE(egb.booking_status, m.external_booking_status) AS external_booking_status,
                    egb.booking_reference AS external_booking_reference,
                    COALESCE(eg.ground_name, g.ground_name) AS ground_name,
                    eg.ground_name AS external_ground_name
             FROM cst_matches m
             LEFT JOIN cst_ground g ON g.id = m.ground_id
             LEFT JOIN cst_external_grounds eg ON eg.id = m.external_ground_id
             LEFT JOIN cst_external_ground_bookings egb ON egb.id = m.external_booking_id
             WHERE m.id = ? LIMIT 1`,
            [matchId]
        );

        return NextResponse.json(
            {
                success: true,
                message: "Match created successfully",
                data: enrichedNewMatch[0] || newMatch[0],
            },
            { status: 201 }
        );

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("POST Match Error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to create match",
                error: error.message,
            },
            { status: 500 }
        );

    } finally {
        if (connection) connection.release();
    }


}
