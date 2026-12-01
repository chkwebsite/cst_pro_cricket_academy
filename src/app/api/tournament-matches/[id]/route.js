import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { validateMatchDateForScoring, autoUpdateTodayLiveMatches } from "@/app/components/lib/match-date-validator";
import {
    validateTournamentMatchSquadMinPlayers,
    validateQuickScoreConsistency,
} from "@/app/components/lib/match-squad-validator";


const ROUND_TYPES = [
    "League",
    "Round Robin",
    "Quarter Final",
    "Semi Final",
    "Final",
    "Qualifier",
    "Eliminator",
    "Custom",
];

const MATCH_STATUSES = [
    "Scheduled",
    "Live",
    "Completed",
    "Cancelled",
    "Postponed",
];

const optionalId = (value) => {
    if (value === undefined || value === null || String(value).trim() === "") {
        return null;
    }

    const number = Number(value);

    return Number.isInteger(number) && number > 0 ? number : NaN;
};

const isValidDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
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
    typeof value === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);

const MATCH_SELECT = `
    SELECT
        tm.*,
        t.tournament_name,
        t.tournament_code,
        t.academy_id,
        t.branch_id,
        ma.match_no AS actual_match_no,
        ma.match_type,
        ma.match_date,
        ma.match_time AS actual_match_time,
        ma.status AS actual_match_status,
        ma.booking_id AS actual_match_booking_id,
        ta.team_name AS team_a_name,
        ta.team_code AS team_a_code,
        tb.team_name AS team_b_name,
        tb.team_code AS team_b_code,
        tw.team_name AS winner_team_name,
        g.ground_name,
        g.ground_code,
        CONCAT_WS(' ', motm.first_name, motm.last_name) AS man_of_the_match_name
    FROM cst_tournament_matches tm
    LEFT JOIN cst_tournaments t ON t.id = tm.tournament_id
    LEFT JOIN cst_matches ma ON ma.id = tm.match_id
    LEFT JOIN cst_teams ta ON ta.id = tm.team_a_id
    LEFT JOIN cst_teams tb ON tb.id = tm.team_b_id
    LEFT JOIN cst_teams tw ON tw.id = tm.winner_team_id
    LEFT JOIN cst_ground g ON g.id = tm.ground_id
    LEFT JOIN cst_users motm ON motm.id = tm.man_of_the_match_id
`;

export async function GET(request, { params }) {
    let connection;

    try {
        const { id } = await params;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid tournament match ID" },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();

        // Auto-update matches to Live on match date
        try {
            await autoUpdateTodayLiveMatches(connection);
        } catch (autoLiveErr) {
            console.error("Auto-update live tournament match error:", autoLiveErr);
        }

        const [rows] = await connection.query(
            `${MATCH_SELECT} WHERE tm.id = ? LIMIT 1`,
            [Number(id)]
        );

        if (!rows.length) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Tournament match not found",
                },
                { status: 404 }
            );
        }

        const match = rows[0];

        // Check authentication
        const { user: authUser } = await getAuthenticatedUser(request);
        if (authUser && !authUser.isSuperAdmin) {
            if (match.academy_id && Number(match.academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json({ success: false, message: "Tournament match not found or access denied" }, { status: 404 });
            }
            if (authUser.isBranchAdmin && match.branch_id && Number(match.branch_id) !== Number(authUser.branch_id)) {
                return NextResponse.json({ success: false, message: "Tournament match not found or access denied" }, { status: 404 });
            }
        }

        return NextResponse.json({
            success: true,
            data: match,
        });
    } catch (error) {
        console.error("GET tournament match error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch tournament match",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

export async function PUT(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players cannot update tournament matches." },
            { status: 403 }
        );
    }

    let connection;

    try {
        const { id } = await params;
        const matchRowId = Number(id);

        if (!Number.isInteger(matchRowId) || matchRowId <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid tournament match ID" },
                { status: 400 }
            );
        }

        const body = await request.json();

        connection = await pool.getConnection();

        // Auto-update matches to Live on match date
        try {
            await autoUpdateTodayLiveMatches(connection);
        } catch (autoLiveErr) {
            console.error("Auto-update live tournament match error:", autoLiveErr);
        }

        await connection.beginTransaction();

        const [existingRows] = await connection.query(
            `SELECT tm.*, t.academy_id, t.branch_id 
             FROM cst_tournament_matches tm
             INNER JOIN cst_tournaments t ON t.id = tm.tournament_id
             WHERE tm.id = ? FOR UPDATE`,
            [matchRowId]
        );

        if (!existingRows.length) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "Tournament match not found",
                },
                { status: 404 }
            );
        }

        const old = existingRows[0];

        if (!authUser.isSuperAdmin) {
            if (Number(old.academy_id) !== Number(authUser.academy_id)) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Tournament match belongs to another academy" },
                    { status: 403 }
                );
            }
            if (authUser.isBranchAdmin && Number(old.branch_id) !== Number(authUser.branch_id)) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Tournament match belongs to another branch" },
                    { status: 403 }
                );
            }
        }

        const tournamentId =
            body.tournament_id === undefined
                ? old.tournament_id
                : Number(body.tournament_id);

        const matchNo =
            body.match_no === undefined
                ? old.match_no
                : Number(body.match_no);

        const matchId =
            body.match_id === undefined
                ? old.match_id
                : optionalId(body.match_id);

        const roundName =
            body.round_name === undefined
                ? old.round_name
                : body.round_name || null;

        const groupName =
            body.group_name === undefined
                ? old.group_name
                : body.group_name || null;

        const winMargin =
            body.win_margin === undefined
                ? old.win_margin
                : body.win_margin || null;

        const resultSummary =
            body.result_summary === undefined
                ? old.result_summary
                : body.result_summary || null;

        const manOfTheMatchId =
            body.man_of_the_match_id === undefined
                ? old.man_of_the_match_id
                : optionalId(body.man_of_the_match_id);

        const teamARuns =
            body.team_a_runs === undefined
                ? old.team_a_runs
                : body.team_a_runs !== null && body.team_a_runs !== ""
                ? Number(body.team_a_runs)
                : null;

        const teamAWickets =
            body.team_a_wickets === undefined
                ? old.team_a_wickets
                : body.team_a_wickets !== null && body.team_a_wickets !== ""
                ? Number(body.team_a_wickets)
                : null;

        const teamAOvers =
            body.team_a_overs === undefined
                ? old.team_a_overs
                : body.team_a_overs || null;

        const teamBRuns =
            body.team_b_runs === undefined
                ? old.team_b_runs
                : body.team_b_runs !== null && body.team_b_runs !== ""
                ? Number(body.team_b_runs)
                : null;

        const teamBWickets =
            body.team_b_wickets === undefined
                ? old.team_b_wickets
                : body.team_b_wickets !== null && body.team_b_wickets !== ""
                ? Number(body.team_b_wickets)
                : null;

        const teamBOvers =
            body.team_b_overs === undefined
                ? old.team_b_overs
                : body.team_b_overs || null;

        const roundType =
            body.round_type === undefined
                ? old.round_type
                : body.round_type;

        const overs =
            body.overs === undefined
                ? (old.overs ? Number(old.overs) : 20)
                : (body.overs ? Number(body.overs) : 20);

        const teamAId =
            body.team_a_id === undefined
                ? old.team_a_id
                : optionalId(body.team_a_id);

        const teamBId =
            body.team_b_id === undefined
                ? old.team_b_id
                : optionalId(body.team_b_id);

        const scheduledDate =
            body.scheduled_date === undefined
                ? old.scheduled_date
                    ? new Date(old.scheduled_date).toISOString().slice(0, 10)
                    : null
                : body.scheduled_date || null;

        const scheduledTime =
            body.scheduled_time === undefined
                ? old.scheduled_time
                    ? String(old.scheduled_time).slice(0, 8)
                    : null
                : body.scheduled_time || null;

        const groundId =
            body.ground_id === undefined
                ? old.ground_id
                : optionalId(body.ground_id);

        const bookingId =
            body.booking_id === undefined
                ? old.booking_id
                : optionalId(body.booking_id);

        const status =
            body.status === undefined
                ? old.status
                : body.status;

        const winnerTeamId =
            body.winner_team_id === undefined
                ? old.winner_team_id
                : optionalId(body.winner_team_id);

        if (!Number.isInteger(tournamentId) || tournamentId <= 0) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: "Valid tournament_id is required" },
                { status: 400 }
            );
        }

        if (!Number.isInteger(matchNo) || matchNo <= 0) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: "match_no must be a positive integer" },
                { status: 400 }
            );
        }

        if (!ROUND_TYPES.includes(roundType)) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: "Invalid round_type" },
                { status: 400 }
            );
        }

        if (!MATCH_STATUSES.includes(status)) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: "Invalid match status" },
                { status: 400 }
            );
        }

        if (!Number.isInteger(overs) || overs < 1 || overs > 100) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Match overs must be an integer between 1 and 100" },
                { status: 400 }
            );
        }

        // Rule: Tournament match scores and results cannot be recorded before match date
        // or before both teams have at least 9 players in the match squad.
        const hasScoreUpdate = Boolean(
            (body.team_a_runs !== undefined && body.team_a_runs !== null && body.team_a_runs !== "") ||
            (body.team_a_wickets !== undefined && body.team_a_wickets !== null && body.team_a_wickets !== "") ||
            (body.team_a_overs !== undefined && body.team_a_overs !== null && String(body.team_a_overs).trim() !== "") ||
            (body.team_b_runs !== undefined && body.team_b_runs !== null && body.team_b_runs !== "") ||
            (body.team_b_wickets !== undefined && body.team_b_wickets !== null && body.team_b_wickets !== "") ||
            (body.team_b_overs !== undefined && body.team_b_overs !== null && String(body.team_b_overs).trim() !== "") ||
            (body.winner_team_id !== undefined && body.winner_team_id !== null && body.winner_team_id !== "") ||
            (body.win_margin !== undefined && body.win_margin !== null && String(body.win_margin).trim() !== "") ||
            (body.result_summary !== undefined && body.result_summary !== null && String(body.result_summary).trim() !== "") ||
            (body.man_of_the_match_id !== undefined && body.man_of_the_match_id !== null && body.man_of_the_match_id !== "") ||
            (status === "Completed")
        );

        if (hasScoreUpdate) {
            const effectiveDate = scheduledDate || old.scheduled_date;
            const dateCheck = validateMatchDateForScoring(effectiveDate, "Tournament match score and result");
            if (!dateCheck.allowed) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: dateCheck.message },
                    { status: 400 }
                );
            }

            const scoreCheck = validateQuickScoreConsistency({
                matchOvers: overs,
                teamARuns: teamARuns,
                teamAWickets: teamAWickets,
                teamAOvers: teamAOvers,
                teamBRuns: teamBRuns,
                teamBWickets: teamBWickets,
                teamBOvers: teamBOvers,
                winnerTeamId,
                teamAId,
                teamBId,
            });
            if (!scoreCheck.valid) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: scoreCheck.message },
                    { status: 400 }
                );
            }

            const squadCheck = await validateTournamentMatchSquadMinPlayers(
                connection,
                {
                    match_id: matchId ?? old.match_id,
                    tournament_id: tournamentId,
                    team_a_id: teamAId,
                    team_b_id: teamBId,
                },
                "Tournament match score and result"
            );
            if (!squadCheck.allowed) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: squadCheck.message,
                        team_a_players_count: squadCheck.teamACount,
                        team_b_players_count: squadCheck.teamBCount,
                        min_required_players: squadCheck.minRequired,
                    },
                    { status: squadCheck.status || 400 }
                );
            }
        }

        for (const [label, value] of [
            ["match_id", matchId],
            ["team_a_id", teamAId],
            ["team_b_id", teamBId],
            ["ground_id", groundId],
            ["booking_id", bookingId],
            ["winner_team_id", winnerTeamId],
        ]) {
            if (value !== null && (!Number.isInteger(value) || value <= 0)) {
                await connection.rollback();

                return NextResponse.json(
                    {
                        success: false,
                        message: `${label} must be a positive integer or null`,
                    },
                    { status: 400 }
                );
            }
        }

        if (
            teamAId !== null &&
            teamBId !== null &&
            teamAId === teamBId
        ) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "Team A and Team B must be different",
                },
                { status: 400 }
            );
        }

        if (
            winnerTeamId !== null &&
            winnerTeamId !== teamAId &&
            winnerTeamId !== teamBId
        ) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "Winner must be Team A or Team B",
                },
                { status: 400 }
            );
        }

        if (
            scheduledDate !== null &&
            !isValidDate(scheduledDate)
        ) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "scheduled_date must be a valid YYYY-MM-DD date",
                },
                { status: 400 }
            );
        }

        if (
            scheduledTime !== null &&
            !isValidTime(scheduledTime)
        ) {
            await connection.rollback();

            return NextResponse.json(
                {
                    success: false,
                    message: "scheduled_time must be a valid HH:mm or HH:mm:ss time",
                },
                { status: 400 }
            );
        }

        const [tournaments] = await connection.query(
            `SELECT id FROM cst_tournaments WHERE id = ? LIMIT 1`,
            [tournamentId]
        );

        if (!tournaments.length) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: "Tournament not found" },
                { status: 404 }
            );
        }

        if (matchId !== null) {
            const [matches] = await connection.query(
                `SELECT id FROM cst_matches WHERE id = ? LIMIT 1`,
                [matchId]
            );

            if (!matches.length) {
                await connection.rollback();

                return NextResponse.json(
                    { success: false, message: "Match not found" },
                    { status: 404 }
                );
            }
        }

        const teamIds = [...new Set(
            [teamAId, teamBId, winnerTeamId].filter((value) => value !== null)
        )];

        if (teamIds.length) {
            const placeholders = teamIds.map(() => "?").join(",");

            const [teams] = await connection.query(
                `SELECT id FROM cst_teams WHERE id IN (${placeholders})`,
                teamIds
            );

            if (teams.length !== teamIds.length) {
                await connection.rollback();

                return NextResponse.json(
                    {
                        success: false,
                        message: "One or more teams were not found",
                    },
                    { status: 404 }
                );
            }
        }

        if (groundId !== null) {
            const [grounds] = await connection.query(
                `SELECT id FROM cst_ground WHERE id = ? LIMIT 1`,
                [groundId]
            );

            if (!grounds.length) {
                await connection.rollback();

                return NextResponse.json(
                    { success: false, message: "Ground not found" },
                    { status: 404 }
                );
            }
        }

        if (bookingId !== null) {
            const [bookings] = await connection.query(
                `SELECT id FROM cst_ground_bookings WHERE id = ? LIMIT 1`,
                [bookingId]
            );

            if (!bookings.length) {
                await connection.rollback();

                return NextResponse.json(
                    { success: false, message: "Ground booking not found" },
                    { status: 404 }
                );
            }
        }

        await connection.query(
            `
                UPDATE cst_tournament_matches
                SET
                    tournament_id = ?,
                    match_id = ?,
                    match_no = ?,
                    round_name = ?,
                    group_name = ?,
                    round_type = ?,
                    overs = ?,
                    team_a_id = ?,
                    team_b_id = ?,
                    scheduled_date = ?,
                    scheduled_time = ?,
                    ground_id = ?,
                    booking_id = ?,
                    status = ?,
                    winner_team_id = ?,
                    win_margin = ?,
                    result_summary = ?,
                    man_of_the_match_id = ?,
                    team_a_runs = ?,
                    team_a_wickets = ?,
                    team_a_overs = ?,
                    team_b_runs = ?,
                    team_b_wickets = ?,
                    team_b_overs = ?
                WHERE id = ?
            `,
            [
                tournamentId,
                matchId,
                matchNo,
                roundName,
                groupName,
                roundType,
                overs,
                teamAId,
                teamBId,
                scheduledDate,
                scheduledTime,
                groundId,
                bookingId,
                status,
                winnerTeamId,
                winMargin,
                resultSummary,
                manOfTheMatchId,
                teamARuns,
                teamAWickets,
                teamAOvers,
                teamBRuns,
                teamBWickets,
                teamBOvers,
                matchRowId,
            ]
        );

        await connection.commit();

        return NextResponse.json({
            success: true,
            message: "Tournament match updated successfully",
        });
    } catch (error) {
        if (connection) await connection.rollback();

        console.error("PUT tournament match error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message: "This match number or match_id is already registered in a tournament",
                },
                { status: 409 }
            );
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return NextResponse.json(
                {
                    success: false,
                    message: "One of the referenced records does not exist",
                },
                { status: 400 }
            );
        }

        return NextResponse.json(
            {
                success: false,
                message: "Failed to update tournament match",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

export async function DELETE(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players cannot delete tournament matches." },
            { status: 403 }
        );
    }

    let connection;

    try {
        const { id } = await params;
        const matchRowId = Number(id);

        if (!Number.isInteger(matchRowId) || matchRowId <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid tournament match ID" },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();

        // Check ownership
        const [existingRows] = await connection.query(
            `SELECT tm.id, t.academy_id, t.branch_id
             FROM cst_tournament_matches tm
             INNER JOIN cst_tournaments t ON t.id = tm.tournament_id
             WHERE tm.id = ? LIMIT 1`,
            [matchRowId]
        );

        if (!existingRows.length) {
            return NextResponse.json(
                { success: false, message: "Tournament match not found" },
                { status: 404 }
            );
        }

        if (!authUser.isSuperAdmin) {
            if (Number(existingRows[0].academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json(
                    { success: false, message: "Tournament match belongs to another academy" },
                    { status: 403 }
                );
            }
            if (authUser.isBranchAdmin && Number(existingRows[0].branch_id) !== Number(authUser.branch_id)) {
                return NextResponse.json(
                    { success: false, message: "Tournament match belongs to another branch" },
                    { status: 403 }
                );
            }
        }

        const [result] = await connection.query(
            `DELETE FROM cst_tournament_matches WHERE id = ?`,
            [matchRowId]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Tournament match not found",
                },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Tournament match deleted successfully",
        });
    } catch (error) {
        console.error("DELETE tournament match error:", error);

        return NextResponse.json(
            {
                success: false,
                message:
                    error.code === "ER_ROW_IS_REFERENCED_2"
                        ? "This tournament match cannot be deleted because another record references it"
                        : "Failed to delete tournament match",
            },
            { status: error.code === "ER_ROW_IS_REFERENCED_2" ? 409 : 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}