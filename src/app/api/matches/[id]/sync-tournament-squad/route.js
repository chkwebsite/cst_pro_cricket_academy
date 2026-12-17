import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";

/*
|--------------------------------------------------------------------------
| POST /api/matches/[id]/sync-tournament-squad
| Syncs registered players from cst_tournament_team_players into cst_match_players
| for both Team A and Team B of a tournament match.
|--------------------------------------------------------------------------
*/

export async function POST(request, { params }) {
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

        const { user: authUser } = await getAuthenticatedUser(request);
        connection = await pool.getConnection();

        // 1. Fetch match
        const [mRows] = await connection.query(
            `SELECT id, tournament_id, team_a_id, team_b_id, academy_id, branch_id, match_fee FROM cst_matches WHERE id = ? LIMIT 1`,
            [matchId]
        );

        if (!mRows.length) {
            return NextResponse.json(
                { success: false, message: "Match not found" },
                { status: 404 }
            );
        }

        const m = mRows[0];

        if (!m.tournament_id) {
            return NextResponse.json(
                { success: false, message: "This match is not associated with a tournament" },
                { status: 400 }
            );
        }

        // 2. Fetch tournament squad players for both teams
        const [tournamentPlayers] = await connection.query(
            `SELECT 
                ttp.id AS tournament_team_player_id,
                ttp.tournament_team_id,
                ttp.team_id,
                ttp.user_id,
                ttp.outside_player_id,
                ttp.jersey_no,
                ttp.player_role
             FROM cst_tournament_team_players ttp
             WHERE ttp.team_id IN (?, ?)
               AND (ttp.tournament_id = ? OR ttp.tournament_team_id IN (
                   SELECT id FROM cst_tournament_teams WHERE tournament_id = ?
               ))
               AND ttp.is_deleted = 0`,
            [Number(m.team_a_id), Number(m.team_b_id), m.tournament_id, m.tournament_id]
        );

        let count = 0;
        const [existingCountsRows] = await connection.query(
            `SELECT team_id,
                    SUM(CASE WHEN playing_11 = 1 AND status = 1 THEN 1 ELSE 0 END) AS playing_count,
                    SUM(CASE WHEN captain = 1 AND status = 1 THEN 1 ELSE 0 END) AS captain_count,
                    SUM(CASE WHEN vice_captain = 1 AND status = 1 THEN 1 ELSE 0 END) AS vc_count
             FROM cst_match_players
             WHERE match_id = ?
             GROUP BY team_id`,
            [matchId]
        );
        const playingByTeam = {};
        const captainByTeam = {};
        const vcByTeam = {};
        for (const row of existingCountsRows) {
            playingByTeam[Number(row.team_id)] = Number(row.playing_count) || 0;
            captainByTeam[Number(row.team_id)] = (Number(row.captain_count) || 0) > 0;
            vcByTeam[Number(row.team_id)] = (Number(row.vc_count) || 0) > 0;
        }

        const [teamTypeRows] = await connection.query(
            `SELECT id, team_type FROM cst_teams WHERE id IN (?, ?)`,
            [Number(m.team_a_id), Number(m.team_b_id)]
        );
        const teamTypeById = Object.fromEntries(
            teamTypeRows.map((t) => [Number(t.id), String(t.team_type || "").trim()])
        );
        const matchDefaultFee = Number(m.match_fee ?? 0) || 0;

        for (const p of tournamentPlayers) {
            const [exists] = await connection.query(
                `SELECT id FROM cst_match_players 
                 WHERE match_id = ? 
                   AND (
                       (? IS NOT NULL AND user_id = ?)
                       OR (? IS NOT NULL AND outside_player_id = ?)
                       OR tournament_team_player_id = ?
                   )
                 LIMIT 1`,
                [
                    matchId,
                    p.user_id || null,
                    p.user_id || null,
                    p.outside_player_id || null,
                    p.outside_player_id || null,
                    p.tournament_team_player_id,
                ]
            );

            if (!exists.length) {
                const tid = Number(p.team_id);
                const isExternalTeam = teamTypeById[tid] === "External";
                const playerFee = isExternalTeam ? 0 : matchDefaultFee;
                const playerPaymentStatus = isExternalTeam || playerFee === 0 ? "Paid" : "Pending";
                const currentPlaying = playingByTeam[tid] || 0;
                const canBePlaying11 = currentPlaying < 11;
                const roleStr = String(p.player_role || "").toLowerCase();
                const isCaptain = canBePlaying11 && roleStr.includes("captain") && !roleStr.includes("vice") && !captainByTeam[tid];
                const isViceCaptain = canBePlaying11 && roleStr.includes("vice") && !vcByTeam[tid];
                const isKeeper = canBePlaying11 && roleStr.includes("keeper");

                if (canBePlaying11) playingByTeam[tid] = currentPlaying + 1;
                if (isCaptain) captainByTeam[tid] = true;
                if (isViceCaptain) vcByTeam[tid] = true;

                const [insResult] = await connection.query(
                    `INSERT INTO cst_match_players (
                        match_id,
                        team_id,
                        user_id,
                        outside_player_id,
                        tournament_team_player_id,
                        jersey_no,
                        playing_11,
                        substitute,
                        captain,
                        vice_captain,
                        wicket_keeper,
                        status,
                        player_fee,
                        paid_amount,
                        payment_status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 0, ?)`,
                    [
                        matchId,
                        tid,
                        p.user_id ? Number(p.user_id) : null,
                        p.outside_player_id ? Number(p.outside_player_id) : null,
                        p.tournament_team_player_id,
                        p.jersey_no || null,
                        canBePlaying11 ? 1 : 0,
                        canBePlaying11 ? 0 : 1,
                        isCaptain ? 1 : 0,
                        isViceCaptain ? 1 : 0,
                        isKeeper ? 1 : 0,
                        playerFee,
                        playerPaymentStatus,
                    ]
                );
                if (!isExternalTeam && m.academy_id) {
                    await connection.query(
                        `INSERT INTO cst_fee_status (
                            academy_id,
                            branch_id,
                            fee_type,
                            tournament_id,
                            match_id,
                            match_player_id,
                            user_id,
                            outside_player_id,
                            fee_amount,
                            paid_amount,
                            status,
                            remarks,
                            created_by
                        ) VALUES (?, ?, 'Match Player', ?, ?, ?, ?, ?, ?, 0, ?, 'Match player fee', ?)`,
                        [
                            Number(m.academy_id),
                            m.branch_id ? Number(m.branch_id) : null,
                            m.tournament_id,
                            matchId,
                            insResult.insertId,
                            p.user_id ? Number(p.user_id) : null,
                            p.outside_player_id ? Number(p.outside_player_id) : null,
                            playerFee,
                            playerFee === 0 ? "Paid" : "Pending",
                            authUser?.id || null,
                        ]
                    );
                }
                count++;
            }
        }

        return NextResponse.json({
            success: true,
            message: count > 0 ? `Successfully imported ${count} tournament player(s) into match squad.` : "All tournament squad players are already added to this match.",
            imported_count: count,
        });
    } catch (error) {
        console.error("SYNC TOURNAMENT SQUAD ERROR:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Failed to sync tournament squad",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
