import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import { checkAndUpdateInningsAndMatchCompletion } from "@/app/components/lib/match-completion-helper";
import { validateMatchDateForScoring, autoUpdateTodayLiveMatches } from "@/app/components/lib/match-date-validator";
import {
    checkExternalGroundAvailability,
    ensureExternalGroundSchema,
    generateUniqueBookingReference,
    isValidTimeRange,
    normalizeTimeString,
} from "@/app/components/lib/external-grounds";
import { dispatchNewExternalGroundBookingNotifications } from "@/app/components/lib/external-ground-notifications";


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


    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );


};

const isValidTime = (value) =>
    /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);

// GET: Single match
export async function GET(request, { params }) {
    let connection;


    try {
        const { id } = await params;
        const matchId = Number(id);

        if (!Number.isInteger(matchId) || matchId <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid match ID" },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();

        // Auto-update match status:
        // 1) Match Date matches today's date -> Status 'Live' (cst_matches & cst_tournament_matches)
        // 2) Match Date is back date (< today's date) -> Status 'Completed' (if not Completed or Cancelled)
        try {
            await autoUpdateTodayLiveMatches(connection);

            const todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

            // Back date match -> Completed
            await connection.execute(
                `UPDATE cst_matches
                 SET status = 'Completed', updated_at = NOW()
                 WHERE id = ?
                   AND (match_date < CURDATE() AND match_date < DATE(DATE_ADD(NOW(), INTERVAL 330 MINUTE)) AND match_date < ?)
                   AND status NOT IN ('Completed', 'Cancelled')`,
                [matchId, todayIST]
            );

            // Auto-check innings completion (10 dismissals or overs limit) and both innings match completion
            await checkAndUpdateInningsAndMatchCompletion(connection, matchId);
        } catch (autoStatusErr) {
            console.error("Auto-update match status error:", autoStatusErr);
        }

        const [rows] = await connection.execute(
            `
    SELECT
    m.*,
        TIME_FORMAT(COALESCE(egb.end_time, m.match_end_time), '%H:%i:%s') AS match_end_time,
        COALESCE(egb.booking_status, m.external_booking_status) AS external_booking_status,
        egb.booking_reference AS external_booking_reference,
        DATE_FORMAT(egb.booking_date, '%Y-%m-%d') AS external_booking_date,
        TIME_FORMAT(egb.start_time, '%H:%i:%s') AS external_booking_start_time,
        TIME_FORMAT(egb.end_time, '%H:%i:%s') AS external_booking_end_time,
        egb.management_remarks AS external_management_remarks,
        egb.rejection_reason AS external_rejection_reason,
        (SELECT mt.match_fee FROM cst_match_teams mt WHERE mt.match_id = m.id AND mt.team_side = 'A' LIMIT 1) AS team_a_fee,
        (SELECT mt.match_fee FROM cst_match_teams mt WHERE mt.match_id = m.id AND mt.team_side = 'B' LIMIT 1) AS team_b_fee,
        a.academy_name,
        b.branch_name,
        t.tournament_name,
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
        (SELECT COUNT(*) FROM cst_match_innings WHERE match_id = m.id) AS innings_count,
        (SELECT COUNT(*) FROM cst_match_scorecard WHERE match_id = m.id) AS scorecard_count,
        (SELECT COUNT(*) FROM cst_match_players WHERE match_id = m.id AND team_id = m.team_a_id AND status = 1) AS team_a_players_count,
        (SELECT COUNT(*) FROM cst_match_players WHERE match_id = m.id AND team_id = m.team_b_id AND status = 1) AS team_b_players_count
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
        WHERE m.id = ?
        LIMIT 1
            `,
            [matchId]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Match not found" },
                { status: 404 }
            );
        }

        const match = rows[0];
        const authUser = await getAuthUser(request);
        if (authUser && !authUser.isSuperAdmin) {
            if (authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
                const [partRows] = await connection.query(
                    `SELECT 1 AS allowed
                     FROM cst_matches m
                     WHERE m.id = ?
                       AND (
                           EXISTS (SELECT 1 FROM cst_match_players mp WHERE mp.match_id = m.id AND mp.user_id = ?)
                           OR EXISTS (SELECT 1 FROM cst_team_players tp WHERE tp.user_id = ? AND tp.is_deleted = 0 AND (tp.team_id = m.team_a_id OR tp.team_id = m.team_b_id))
                           OR EXISTS (
                               SELECT 1 FROM cst_tournament_team_players ttp
                               JOIN cst_tournament_teams tt ON tt.id = ttp.tournament_team_id
                               WHERE ttp.user_id = ? AND ttp.is_deleted = 0 AND tt.is_deleted = 0
                                 AND (tt.team_id = m.team_a_id OR tt.team_id = m.team_b_id)
                           )
                       )
                     LIMIT 1`,
                    [matchId, authUser.id, authUser.id, authUser.id]
                );
                if (partRows.length === 0) {
                    return NextResponse.json({ success: false, message: "Forbidden. You are not part of this match." }, { status: 403 });
                }
            }
            if (authUser.isAcademyAdmin && authUser.academy_id && Number(match.academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json({ success: false, message: "Forbidden. Match belongs to another academy." }, { status: 403 });
            }
            if (authUser.isBranchAdmin && authUser.branch_id && Number(match.branch_id) !== Number(authUser.branch_id)) {
                return NextResponse.json({ success: false, message: "Forbidden. Match belongs to another branch." }, { status: 403 });
            }
        }

        const inningsCount = Number(match.innings_count) || 0;
        const scorecardCount = Number(match.scorecard_count) || 0;
        const hasScoreboard = inningsCount > 0 || scorecardCount > 0;
        const data = {
            ...match,
            innings_count: inningsCount,
            scorecard_count: scorecardCount,
            has_scoreboard: hasScoreboard,
            scoreboard_message: !hasScoreboard ? "Awaiting Scorecard" : null,
        };

        return NextResponse.json({
            success: true,
            data,
        });

    } catch (error) {
        console.error("GET Match Error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch match",
            },
            { status: 500 }
        );

    } finally {
        if (connection) connection.release();
    }


}

// PUT: Update match
export async function PUT(request, { params }) {
    const authUser = await getAuthUser(request);
    if (!authUser) {
        return NextResponse.json(
            { success: false, message: "Unauthorized. Authentication required." },
            { status: 401 }
        );
    }

    if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin && !authUser.isCoach) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Insufficient permissions to update match." },
            { status: 403 }
        );
    }

    let connection;
    let transactionStarted = false;


    try {
        const { id } = await params;
        const matchId = Number(id);

        if (!Number.isInteger(matchId) || matchId <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid match ID" },
                { status: 400 }
            );
        }

        const body = await request.json();

        connection = await pool.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const [existingRows] = await connection.execute(
            "SELECT * FROM cst_matches WHERE id = ? FOR UPDATE",
            [matchId]
        );

        if (existingRows.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                { success: false, message: "Match not found" },
                { status: 404 }
            );
        }

        const old = existingRows[0];

        // Multi-Tenant Isolation
        if (authUser.isBranchAdmin && (Number(old.branch_id) !== Number(authUser.branch_id) || (authUser.academy_id && Number(old.academy_id) !== Number(authUser.academy_id)))) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json(
                { success: false, message: "Forbidden. You cannot update a match from another branch." },
                { status: 403 }
            );
        }
        if (authUser.isAcademyAdmin && authUser.academy_id && Number(old.academy_id) !== Number(authUser.academy_id)) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json(
                { success: false, message: "Forbidden. You cannot update a match from another academy." },
                { status: 403 }
            );
        }
        if (authUser.isCoach && authUser.branch_id && Number(old.branch_id) !== Number(authUser.branch_id)) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json(
                { success: false, message: "Forbidden. You can only update matches in your assigned branch." },
                { status: 403 }
            );
        }

        const academy_id = body.academy_id !== undefined
            ? body.academy_id
            : old.academy_id;

        const branch_id = body.branch_id !== undefined
            ? body.branch_id
            : old.branch_id;

        const tournament_id = body.tournament_id !== undefined
            ? body.tournament_id
            : old.tournament_id;

        const team_a_id = body.team_a_id !== undefined
            ? body.team_a_id
            : old.team_a_id;

        const team_b_id = body.team_b_id !== undefined
            ? body.team_b_id
            : old.team_b_id;

        const match_no = body.match_no !== undefined
            ? body.match_no
            : old.match_no;

        const match_type = body.match_type ?? old.match_type;
        const overs = body.overs !== undefined
            ? (body.overs ? Number(body.overs) : null)
            : (old.overs ? Number(old.overs) : 20);

        if (overs !== null && (!Number.isInteger(overs) || overs < 1 || overs > 100)) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json(
                { success: false, message: "Match overs must be an integer between 1 and 100" },
                { status: 400 }
            );
        }
        const match_fee = body.match_fee !== undefined
            ? Number(body.match_fee)
            : old.match_fee !== null ? Number(old.match_fee) : 0;
        const match_date = body.match_date ?? old.match_date;
        const match_time = body.match_time !== undefined
            ? body.match_time
            : old.match_time;

        const rawGroundSource = body.ground_source !== undefined
            ? String(body.ground_source || "own").toLowerCase().trim()
            : (old.ground_source || "own");
        const ground_source = rawGroundSource === "external" ? "external" : "own";

        const ground_id = ground_source === "external"
            ? null
            : (body.ground_id !== undefined ? body.ground_id : old.ground_id);

        const booking_id = ground_source === "external"
            ? null
            : (body.booking_id !== undefined ? body.booking_id : old.booking_id);

        const external_ground_id = ground_source === "external"
            ? (body.external_ground_id !== undefined ? body.external_ground_id : old.external_ground_id)
            : null;

        const match_end_time = body.match_end_time !== undefined
            ? body.match_end_time
            : (body.end_time !== undefined ? body.end_time : old.match_end_time);

        const toss_winner_team_id = body.toss_winner_team_id !== undefined
            ? body.toss_winner_team_id
            : old.toss_winner_team_id;

        const toss_decision = body.toss_decision !== undefined
            ? body.toss_decision
            : old.toss_decision;

        const status = body.status ?? old.status;

        const remarks = body.remarks !== undefined
            ? body.remarks
            : old.remarks;

        const created_by = body.created_by !== undefined
            ? body.created_by
            : old.created_by;

        // Validate required fields
        if (
            !isPositiveId(team_a_id) ||
            !isPositiveId(team_b_id) ||
            Number(team_a_id) === Number(team_b_id)
        ) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                {
                    success: false,
                    message: "Valid, different team_a_id and team_b_id are required",
                },
                { status: 400 }
            );
        }

        if (!validMatchTypes.includes(match_type)) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                { success: false, message: "Invalid match_type" },
                { status: 400 }
            );
        }

        if (!validStatuses.includes(status)) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                { success: false, message: "Invalid match status" },
                { status: 400 }
            );
        }

        if (status === "Completed") {
            const dateCheck = validateMatchDateForScoring(match_date, "Match completion");
            if (!dateCheck.allowed) {
                await connection.rollback();
                transactionStarted = false;
                return NextResponse.json(
                    { success: false, message: dateCheck.message },
                    { status: 400 }
                );
            }
        }

        if (!isValidDate(String(match_date).slice(0, 10))) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                { success: false, message: "Invalid match_date" },
                { status: 400 }
            );
        }

        if (
            match_time !== null &&
            match_time !== "" &&
            !isValidTime(String(match_time))
        ) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                { success: false, message: "Invalid match_time" },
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

        const normalizedStartTime = normalizeTimeString(match_time);
        const normalizedEndTime = normalizeTimeString(match_end_time);
        if (ground_source === "external") {
            if (!external_ground_id || !isPositiveId(external_ground_id)) {
                await connection.rollback();
                transactionStarted = false;
                return NextResponse.json(
                    { success: false, message: "Please select an external ground." },
                    { status: 400 }
                );
            }
            if (!normalizedStartTime || !normalizedEndTime || !isValidTimeRange(normalizedStartTime, normalizedEndTime)) {
                await connection.rollback();
                transactionStarted = false;
                return NextResponse.json(
                    { success: false, message: "Valid start time and end time are required for external ground bookings." },
                    { status: 400 }
                );
            }
        }

        for (const [field, value] of optionalIds) {
            if (
                value !== null &&
                value !== undefined &&
                value !== "" &&
                !isPositiveId(value)
            ) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    { success: false, message: `Invalid ${field} ` },
                    { status: 400 }
                );
            }
        }

        if (
            toss_decision !== null &&
            toss_decision !== undefined &&
            toss_decision !== "" &&
            !validTossDecisions.includes(toss_decision)
        ) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                { success: false, message: "Invalid toss_decision" },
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
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                {
                    success: false,
                    message: "Toss winner must be Team A or Team B",
                },
                { status: 400 }
            );
        }

        if (toss_decision && !toss_winner_team_id) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                {
                    success: false,
                    message: "Toss winner is required when toss decision is provided",
                },
                { status: 400 }
            );
        }

        // Validate teams
        const [teams] = await connection.execute(
            `
        SELECT id, is_deleted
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
        if (academy_id) {
            const [academies] = await connection.execute(
                "SELECT id FROM cst_academy WHERE id = ?",
                [Number(academy_id)]
            );

            if (academies.length === 0) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    { success: false, message: "Academy not found" },
                    { status: 404 }
                );
            }
        }

        // Validate branch
        if (branch_id) {
            const [branches] = await connection.execute(
                "SELECT id, academy_id FROM cst_branch WHERE id = ?",
                [Number(branch_id)]
            );

            if (branches.length === 0) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    { success: false, message: "Branch not found" },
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
                        message: "Branch does not belong to selected academy",
                    },
                    { status: 400 }
                );
            }
        }

        // Validate tournament
        if (tournament_id) {
            const [tournaments] = await connection.execute(
                `
            SELECT id, academy_id, is_deleted
            FROM cst_tournaments
            WHERE id = ?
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
                    { success: false, message: "Tournament not found" },
                    { status: 404 }
                );
            }

            if (
                academy_id &&
                tournaments[0].academy_id &&
                Number(tournaments[0].academy_id) !== Number(academy_id)
            ) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Tournament does not belong to selected academy",
                    },
                    { status: 400 }
                );
            }
        }

        // Validate ground
        if (ground_id) {
            const [grounds] = await connection.execute(
                "SELECT id, is_deleted FROM cst_ground WHERE id = ?",
                [Number(ground_id)]
            );

            if (
                grounds.length === 0 ||
                Number(grounds[0].is_deleted) === 1
            ) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    { success: false, message: "Ground not found" },
                    { status: 404 }
                );
            }
        }

        // Validate booking
        if (booking_id) {
            const [bookings] = await connection.execute(
                `
                SELECT
                    id,
                    ground_id,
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
                    { success: false, message: "Ground booking not found" },
                    { status: 404 }
                );
            }

            if (
                ground_id &&
                Number(bookings[0].ground_id) !== Number(ground_id)
            ) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    {
                        success: false,
                        message: "Booking does not belong to selected ground",
                    },
                    { status: 400 }
                );
            }

            if (bookings[0].booking_date !== String(match_date).slice(0, 10)) {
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
                "SELECT id FROM cst_matches WHERE booking_id = ? AND id <> ? LIMIT 1 FOR UPDATE",
                [Number(booking_id), matchId]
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
                [Number(ground_id), String(match_date).slice(0, 10)]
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
        if (created_by) {
            const [users] = await connection.execute(
                "SELECT id FROM cst_users WHERE id = ? AND is_deleted = 0",
                [Number(created_by)]
            );

            if (users.length === 0) {
                await connection.rollback();
                transactionStarted = false;

                return NextResponse.json(
                    { success: false, message: "Created-by user not found" },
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

        // Sync External Ground booking request on match update
        let syncedExternalBookingId = old.external_booking_id || null;
        let syncedExternalBookingStatus = old.external_booking_status || null;
        let newExternalBookingCreatedId = null;

        if (ground_source === "own") {
            if (old.external_booking_id) {
                const [oldExtRows] = await connection.execute(
                    `SELECT id, booking_status FROM cst_external_ground_bookings WHERE id = ? LIMIT 1 FOR UPDATE`,
                    [old.external_booking_id]
                );
                if (oldExtRows.length > 0 && !["Rejected", "Cancelled"].includes(oldExtRows[0].booking_status)) {
                    await connection.execute(
                        `UPDATE cst_external_ground_bookings
                         SET booking_status = 'Cancelled', managed_by = ?, managed_at = NOW()
                         WHERE id = ?`,
                        [authUser.id, old.external_booking_id]
                    );
                    await connection.execute(
                        `INSERT INTO cst_external_ground_booking_logs (booking_id, old_status, new_status, remarks, updated_by)
                         VALUES (?, ?, 'Cancelled', ?, ?)`,
                        [old.external_booking_id, oldExtRows[0].booking_status, "Match switched back to own ground", authUser.id]
                    );
                }
            }
            syncedExternalBookingId = null;
            syncedExternalBookingStatus = null;
        } else {
            let existingBooking = null;
            if (old.external_booking_id) {
                const [oldExtRows] = await connection.execute(
                    `SELECT id, external_ground_id, DATE_FORMAT(booking_date, '%Y-%m-%d') AS booking_date,
                            TIME_FORMAT(start_time, '%H:%i:%s') AS start_time,
                            TIME_FORMAT(end_time, '%H:%i:%s') AS end_time,
                            booking_status
                     FROM cst_external_ground_bookings WHERE id = ? LIMIT 1 FOR UPDATE`,
                    [old.external_booking_id]
                );
                existingBooking = oldExtRows[0] || null;
            }

            const sameExternalSlot =
                existingBooking &&
                !["Rejected", "Cancelled"].includes(existingBooking.booking_status) &&
                Number(existingBooking.external_ground_id) === Number(external_ground_id) &&
                existingBooking.booking_date === matchDateStr &&
                existingBooking.start_time === normalizedStartTime &&
                existingBooking.end_time === normalizedEndTime;

            if (sameExternalSlot) {
                syncedExternalBookingId = existingBooking.id;
                syncedExternalBookingStatus = existingBooking.booking_status;
            } else {
                const availability = await checkExternalGroundAvailability(connection, {
                    externalGroundId: Number(external_ground_id),
                    bookingDate: matchDateStr,
                    startTime: normalizedStartTime,
                    endTime: normalizedEndTime,
                    excludeMatchId: matchId,
                    excludeBookingId: existingBooking?.id || null,
                    forUpdate: true,
                });
                if (!availability.found || Number(availability.ground.status) !== 1) {
                    await connection.rollback();
                    transactionStarted = false;
                    return NextResponse.json(
                        {
                            success: false,
                            message: availability.found
                                ? "Selected external ground is inactive."
                                : "Selected external ground not found.",
                        },
                        { status: availability.found ? 400 : 404 }
                    );
                }
                if (!availability.available) {
                    await connection.rollback();
                    transactionStarted = false;
                    return NextResponse.json(
                        {
                            success: false,
                            message: "This ground is already booked by another academy for the selected time slot.",
                            conflicts: availability.conflicts,
                        },
                        { status: 409 }
                    );
                }

                if (existingBooking && !["Rejected", "Cancelled"].includes(existingBooking.booking_status)) {
                    await connection.execute(
                        `UPDATE cst_external_ground_bookings
                         SET booking_status = 'Cancelled', managed_by = ?, managed_at = NOW()
                         WHERE id = ?`,
                        [authUser.id, existingBooking.id]
                    );
                    await connection.execute(
                        `INSERT INTO cst_external_ground_booking_logs (booking_id, old_status, new_status, remarks, updated_by)
                         VALUES (?, ?, 'Cancelled', ?, ?)`,
                        [existingBooking.id, existingBooking.booking_status, "Match external ground/time updated", authUser.id]
                    );
                }

                const newRef = await generateUniqueBookingReference(connection);
                const [egbIns] = await connection.execute(
                    `INSERT INTO cst_external_ground_bookings (
                       booking_reference, academy_id, branch_id, external_ground_id,
                       match_id, tournament_id, booking_date, start_time, end_time,
                       requested_by, booking_status
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
                    [
                        newRef,
                        Number(academy_id || old.academy_id),
                        branch_id ? Number(branch_id) : null,
                        Number(external_ground_id),
                        matchId,
                        tournament_id ? Number(tournament_id) : null,
                        matchDateStr,
                        normalizedStartTime,
                        normalizedEndTime,
                        authUser.id,
                    ]
                );
                newExternalBookingCreatedId = egbIns.insertId;
                syncedExternalBookingId = newExternalBookingCreatedId;
                syncedExternalBookingStatus = "Pending";
                await connection.execute(
                    `INSERT INTO cst_external_ground_booking_logs (booking_id, old_status, new_status, remarks, updated_by)
                     VALUES (?, NULL, 'Pending', ?, ?)`,
                    [newExternalBookingCreatedId, "Booking request created on match update", authUser.id]
                );
            }
        }

        // Update match
        await connection.execute(
            `
        UPDATE cst_matches
    SET
    academy_id = ?,
        branch_id = ?,
        tournament_id = ?,
        team_a_id = ?,
        team_b_id = ?,
        match_no = ?,
        match_type = ?,
        overs = ?,
        match_fee = ?,
        match_date = ?,
        match_time = ?,
        match_end_time = ?,
        ground_id = ?,
        booking_id = ?,
        ground_source = ?,
        external_ground_id = ?,
        external_booking_id = ?,
        external_booking_status = ?,
        toss_winner_team_id = ?,
        toss_decision = ?,
        status = ?,
        remarks = ?,
        created_by = ?
            WHERE id = ?
                `,
            [
                academy_id || null,
                branch_id || null,
                tournament_id || null,
                Number(team_a_id),
                Number(team_b_id),
                match_no || null,
                match_type,
                overs || 20,
                Number.isFinite(match_fee) && match_fee >= 0 ? match_fee : 0,
                String(match_date).slice(0, 10),
                normalizedStartTime || match_time || null,
                normalizedEndTime || null,
                ground_id || null,
                booking_id || null,
                ground_source,
                ground_source === "external" ? Number(external_ground_id) : null,
                syncedExternalBookingId,
                syncedExternalBookingStatus,
                toss_winner_team_id || null,
                toss_decision || null,
                finalStatus,
                remarks || null,
                created_by || null,
                matchId,
            ]
        );

        const syncMatchSideFee = async (side, teamId, effectiveFee) => {
            if (effectiveFee === null || !Number.isFinite(effectiveFee) || effectiveFee < 0) return;
            await connection.execute(
                `UPDATE cst_match_teams SET match_fee = ? WHERE match_id = ? AND team_side = ?`,
                [effectiveFee, matchId, side]
            );
            if (effectiveFee <= 0 || !Number(teamId)) return;
            const [tRows] = await connection.execute(
                `SELECT team_type FROM cst_teams WHERE id = ? LIMIT 1`,
                [Number(teamId)]
            );
            if (String(tRows[0]?.team_type || "").trim() === "External") return;

            await connection.execute(
                `UPDATE cst_match_players
                 SET player_fee = ?,
                     payment_status = CASE WHEN COALESCE(paid_amount, 0) >= ? THEN 'Paid' WHEN COALESCE(paid_amount, 0) > 0 THEN 'Partial' ELSE 'Pending' END
                 WHERE match_id = ?
                   AND team_id = ?
                   AND COALESCE(player_fee, 0) = 0
                   AND COALESCE(paid_amount, 0) = 0`,
                [effectiveFee, effectiveFee, matchId, Number(teamId)]
            );
            await connection.execute(
                `UPDATE cst_fee_status
                 SET fee_amount = ?,
                     status = CASE WHEN status = 'Cancelled' THEN 'Cancelled' WHEN COALESCE(paid_amount, 0) >= ? THEN 'Paid' WHEN COALESCE(paid_amount, 0) > 0 THEN 'Partial' ELSE 'Pending' END
                 WHERE match_id = ?
                   AND fee_type = 'Match Player'
                   AND COALESCE(fee_amount, 0) = 0
                   AND COALESCE(paid_amount, 0) = 0
                   AND match_player_id IN (
                       SELECT id FROM cst_match_players WHERE match_id = ? AND team_id = ?
                   )`,
                [effectiveFee, effectiveFee, matchId, matchId, Number(teamId)]
            );
        };

        const effectiveFeeA = body.team_a_fee !== undefined && body.team_a_fee !== null && body.team_a_fee !== ""
            ? Number(body.team_a_fee)
            : (body.match_fee !== undefined && body.match_fee !== null && body.match_fee !== "" ? Number(body.match_fee) : null);
        await syncMatchSideFee("A", team_a_id, effectiveFeeA);

        const effectiveFeeB = body.team_b_fee !== undefined && body.team_b_fee !== null && body.team_b_fee !== ""
            ? Number(body.team_b_fee)
            : (body.match_fee !== undefined && body.match_fee !== null && body.match_fee !== "" ? Number(body.match_fee) : null);
        await syncMatchSideFee("B", team_b_id, effectiveFeeB);

        const [updatedRows] = await connection.execute(
            "SELECT * FROM cst_matches WHERE id = ?",
            [matchId]
        );

        await connection.commit();
        transactionStarted = false;

        if (newExternalBookingCreatedId) {
            await dispatchNewExternalGroundBookingNotifications({
                bookingId: newExternalBookingCreatedId,
                actorUserId: authUser.id,
            });
        }

        return NextResponse.json({
            success: true,
            message: "Match updated successfully",
            data: updatedRows[0],
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("PUT Match Error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to update match",
                error: error.message,
            },
            { status: 500 }
        );

    } finally {
        if (connection) connection.release();
    }


}

// DELETE: Cancel match instead of permanently deleting it
export async function DELETE(request, { params }) {
    const authUser = await getAuthUser(request);
    if (!authUser) {
        return NextResponse.json(
            { success: false, message: "Unauthorized. Authentication required." },
            { status: 401 }
        );
    }

    if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Insufficient permissions to cancel match." },
            { status: 403 }
        );
    }

    let connection;
    let transactionStarted = false;


    try {
        const { id } = await params;
        const matchId = Number(id);

        if (!Number.isInteger(matchId) || matchId <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid match ID" },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const [existingRows] = await connection.execute(
            "SELECT id, status, booking_id, external_booking_id, academy_id, branch_id FROM cst_matches WHERE id = ? FOR UPDATE",
            [matchId]
        );

        if (existingRows.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                { success: false, message: "Match not found" },
                { status: 404 }
            );
        }

        // Multi-Tenant Isolation
        if (authUser.isBranchAdmin && (Number(existingRows[0].branch_id) !== Number(authUser.branch_id) || (authUser.academy_id && Number(existingRows[0].academy_id) !== Number(authUser.academy_id)))) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json(
                { success: false, message: "Forbidden. You cannot cancel a match from another branch." },
                { status: 403 }
            );
        }
        if (authUser.isAcademyAdmin && authUser.academy_id && Number(existingRows[0].academy_id) !== Number(authUser.academy_id)) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json(
                { success: false, message: "Forbidden. You cannot cancel a match from another academy." },
                { status: 403 }
            );
        }

        if (existingRows[0].status === "Completed") {
            await connection.rollback();
            transactionStarted = false;

            return NextResponse.json(
                {
                    success: false,
                    message: "Completed matches cannot be cancelled",
                },
                { status: 400 }
            );
        }

        const bookingId = existingRows[0].booking_id;
        if (bookingId) {
            const [bookingRows] = await connection.execute(
                "SELECT id, booking_status FROM cst_ground_bookings WHERE id = ? FOR UPDATE",
                [bookingId]
            );

            if (bookingRows.length > 0) {
                await connection.execute(
                    "UPDATE cst_ground_payments SET remarks = ? WHERE booking_id = ?",
                    ["Match Cancellation Refund Processings", bookingId]
                );

                await connection.execute(
                    `
                    UPDATE cst_ground_bookings
                    SET
                        booking_status = CASE
                            WHEN booking_status IN ('Booked', 'Confirmed') THEN 'Cancelled'
                            ELSE booking_status
                        END,
                        match_id = CASE WHEN match_id = ? THEN NULL ELSE match_id END
                    WHERE id = ?
                    `,
                    [matchId, bookingId]
                );
            }
        }

        const externalBookingId = existingRows[0].external_booking_id;
        if (externalBookingId) {
            const [extRows] = await connection.execute(
                "SELECT id, booking_status FROM cst_external_ground_bookings WHERE id = ? FOR UPDATE",
                [externalBookingId]
            );
            if (extRows.length > 0 && !["Rejected", "Cancelled"].includes(extRows[0].booking_status)) {
                await connection.execute(
                    `UPDATE cst_external_ground_bookings
                     SET booking_status = 'Cancelled', managed_by = ?, managed_at = NOW()
                     WHERE id = ?`,
                    [authUser.id, externalBookingId]
                );
                await connection.execute(
                    `INSERT INTO cst_external_ground_booking_logs (booking_id, old_status, new_status, remarks, updated_by)
                     VALUES (?, ?, 'Cancelled', ?, ?)`,
                    [externalBookingId, extRows[0].booking_status, "Match cancelled", authUser.id]
                );
            }
        }

        await connection.execute(
            `
        UPDATE cst_matches
        SET status = 'Cancelled',
            external_booking_status = CASE WHEN external_booking_id IS NOT NULL THEN 'Cancelled' ELSE external_booking_status END
        WHERE id = ?
        `,
            [matchId]
        );

        await connection.commit();
        transactionStarted = false;

        return NextResponse.json({
            success: true,
            message: "Match cancelled successfully",
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("DELETE Match Error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to cancel match",
            },
            { status: 500 }
        );

    } finally {
        if (connection) connection.release();
    }


}
