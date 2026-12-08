import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser, verifyRecordAccess } from "@/app/components/lib/tenant-isolation";
import { checkAndUpdateInningsAndMatchCompletion } from "@/app/components/lib/match-completion-helper";
import { validateMatchDateForScoring } from "@/app/components/lib/match-date-validator";
import { validateMatchSquadMinPlayers } from "@/app/components/lib/match-squad-validator";

// GET: Get all match innings
// Optional filters: ?match_id=1&innings_status=In Progress
export async function GET(request) {
    let connection;

    try {
        const { searchParams } = new URL(request.url);
        const authUser = await getAuthenticatedUser(request);

        const match_id = searchParams.get("match_id");
        const innings_status = searchParams.get("innings_status");
        const team_id = searchParams.get("team_id");

        let sql = `
            SELECT
                mi.*,
                m.match_no,
                m.match_date,
                m.match_type,
                m.status AS match_status,
                m.remarks AS match_remarks,
                bt.team_name AS batting_team_name,
                bw.team_name AS bowling_team_name
            FROM cst_match_innings mi
            INNER JOIN cst_matches m
                ON m.id = mi.match_id
            INNER JOIN cst_teams bt
                ON bt.id = mi.batting_team_id
            INNER JOIN cst_teams bw
                ON bw.id = mi.bowling_team_id
            WHERE 1 = 1
        `;

        const params = [];

        if (authUser) {
            if (authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
                if (authUser.academy_id) {
                    sql += " AND m.academy_id = ?";
                    params.push(authUser.academy_id);
                }
                sql += " AND m.id IN (SELECT match_id FROM cst_match_players WHERE user_id = ?)";
                params.push(authUser.id);
            } else if (authUser.isBranchAdmin && authUser.branch_id) {
                sql += " AND m.branch_id = ? AND m.academy_id = ?";
                params.push(authUser.branch_id, authUser.academy_id);
            } else if (authUser.isAcademyAdmin && authUser.academy_id) {
                sql += " AND m.academy_id = ?";
                params.push(authUser.academy_id);
                const branchIdParam = searchParams.get("branch_id");
                if (branchIdParam) {
                    sql += " AND m.branch_id = ?";
                    params.push(Number(branchIdParam));
                }
            } else if (authUser.isAccountant && authUser.academy_id) {
                sql += " AND m.academy_id = ?";
                params.push(authUser.academy_id);
                if (authUser.branch_id) {
                    sql += " AND m.branch_id = ?";
                    params.push(authUser.branch_id);
                } else if (authUser.accessibleBranchIds && authUser.accessibleBranchIds.length > 0) {
                    sql += ` AND m.branch_id IN (${authUser.accessibleBranchIds.map(() => "?").join(",")})`;
                    params.push(...authUser.accessibleBranchIds);
                }
            } else if (!authUser.isSuperAdmin && authUser.academy_id) {
                sql += " AND m.academy_id = ?";
                params.push(authUser.academy_id);
                if (authUser.accessibleBranchIds && authUser.accessibleBranchIds.length > 0) {
                    sql += ` AND (m.branch_id IS NULL OR m.branch_id IN (${authUser.accessibleBranchIds.map(() => "?").join(",")}))`;
                    params.push(...authUser.accessibleBranchIds);
                }
            } else if (authUser.isSuperAdmin) {
                const academyIdParam = searchParams.get("academy_id");
                if (academyIdParam) {
                    sql += " AND m.academy_id = ?";
                    params.push(Number(academyIdParam));
                }
                const branchIdParam = searchParams.get("branch_id");
                if (branchIdParam) {
                    sql += " AND m.branch_id = ?";
                    params.push(Number(branchIdParam));
                }
            }
        }

        if (match_id) {
            sql += " AND mi.match_id = ?";
            params.push(match_id);
        }

        if (team_id) {
            const teamIdNumber = Number(team_id);
            if (!Number.isInteger(teamIdNumber) || teamIdNumber <= 0) {
                return NextResponse.json(
                    { success: false, message: "team_id must be a positive integer." },
                    { status: 400 }
                );
            }
            sql += " AND (mi.batting_team_id = ? OR mi.bowling_team_id = ?)";
            params.push(teamIdNumber, teamIdNumber);
        }

        if (innings_status) {
            sql += " AND mi.innings_status = ?";
            params.push(innings_status);
        }

        sql += " ORDER BY mi.match_id DESC, mi.innings_no ASC";

        connection = await pool.getConnection();

        if (match_id) {
            await checkAndUpdateInningsAndMatchCompletion(connection, match_id);
        }

        const [rows] = await connection.execute(sql, params);

        return NextResponse.json({
            success: true,
            data: rows,
        });
    } catch (error) {
        console.error("GET Match Innings Error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch match innings",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// POST: Create match innings
export async function POST(request) {
    const authUser = await getAuthenticatedUser(request);
    if (!authUser) {
        return NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
    }
    if (authUser.isCoach || authUser.isPlayer || authUser.role === "PLAYER" || String(authUser.user_type || "").toLowerCase().includes("player")) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players and coaches cannot manage match innings." },
            { status: 403 }
        );
    }

    let connection;

    try {
        const body = await request.json();

        const {
            match_id,
            innings_no,
            batting_team_id,
            bowling_team_id,
            total_runs = 0,
            total_wickets = 0,
            total_overs = 0,
            total_balls = 0,
            extras = 0,
            wides = 0,
            no_balls = 0,
            byes = 0,
            leg_byes = 0,
            penalty_runs = 0,
            target_runs = null,
            innings_status = "Not Started",
        } = body;

        // Required field validation
        const errors = {};
        if (!match_id) errors.match_id = "Please select a match.";
        if (!innings_no) errors.innings_no = "Innings number is required.";
        if (!batting_team_id) errors.batting_team_id = "Please select a batting team.";
        if (!bowling_team_id) errors.bowling_team_id = "Please select a bowling team.";
        if (batting_team_id && bowling_team_id && Number(batting_team_id) === Number(bowling_team_id)) {
            errors.bowling_team_id = "Batting team and bowling team must be different.";
        }

        const validStatuses = [
            "Not Started",
            "In Progress",
            "Completed",
        ];

        if (innings_status && !validStatuses.includes(innings_status)) {
            errors.innings_status = "Invalid innings status.";
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                { success: false, message: Object.values(errors)[0], errors },
                { status: 400 }
            );
        }

        const numericFields = {
            innings_no,
            total_runs,
            total_wickets,
            total_overs,
            total_balls,
            extras,
            wides,
            no_balls,
            byes,
            leg_byes,
            penalty_runs,
        };

        for (const [key, value] of Object.entries(numericFields)) {
            if (!Number.isFinite(Number(value)) || Number(value) < 0) {
                return NextResponse.json(
                    {
                        success: false,
                        message: `${key} must be a non - negative number`,
                    },
                    { status: 400 }
                );
            }
        }

        if (
            !Number.isInteger(Number(innings_no)) ||
            Number(innings_no) < 1 ||
            Number(innings_no) > 255
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "innings_no must be an integer between 1 and 255",
                },
                { status: 400 }
            );
        }

        if (
            target_runs !== null &&
            (!Number.isInteger(Number(target_runs)) ||
                Number(target_runs) < 0)
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "target_runs must be null or a non-negative integer",
                },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();

        // Verify match exists
        const [matches] = await connection.execute(
            "SELECT id, academy_id, branch_id, overs, match_date FROM cst_matches WHERE id = ?",
            [match_id]
        );

        if (matches.length === 0) {
            return NextResponse.json(
                { success: false, message: "Match not found" },
                { status: 404 }
            );
        }

        // Rule: Innings cannot be created before match date
        const dateCheck = validateMatchDateForScoring(matches[0].match_date, "Innings");
        if (!dateCheck.allowed) {
            return NextResponse.json(
                { success: false, message: dateCheck.message, errors: { match_id: dateCheck.message } },
                { status: 400 }
            );
        }

        // Rule: Both teams must meet the minimum match squad size before adding innings/score
        const squadCheck = await validateMatchSquadMinPlayers(connection, match_id, "Match innings");
        if (!squadCheck.allowed) {
            return NextResponse.json(
                {
                    success: false,
                    message: squadCheck.message,
                    errors: { match_id: squadCheck.message },
                    team_a_players_count: squadCheck.teamACount,
                    team_b_players_count: squadCheck.teamBCount,
                    min_required_players: squadCheck.minRequired,
                },
                { status: squadCheck.status || 400 }
            );
        }

        const matchOvers = matches[0].overs ? Number(matches[0].overs) : 20;

        // Validate overs against match limit
        if (total_overs !== undefined && total_overs !== null && total_overs !== "") {
            const numOvers = Number(total_overs);
            const completeOvers = Math.floor(numOvers);
            const remBalls = Math.round((numOvers - completeOvers) * 10);
            if (remBalls < 0 || remBalls > 5) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Invalid overs format. Decimal part (balls) must be between .0 and .5 (e.g. 19.5, 20.0).",
                        errors: { total_overs: "Invalid overs format. Decimal part must be between .0 and .5." },
                    },
                    { status: 400 }
                );
            }
            const enteredBalls = completeOvers * 6 + remBalls;
            const maxAllowedBalls = matchOvers * 6;
            if (enteredBalls > maxAllowedBalls) {
                return NextResponse.json(
                    {
                        success: false,
                        message: `Overs mismatch! Innings total overs (${total_overs}) cannot exceed the match limit of ${matchOvers} overs (${maxAllowedBalls} balls).`,
                        errors: { total_overs: `Total overs (${total_overs}) exceeds match limit of ${matchOvers} overs.` },
                    },
                    { status: 400 }
                );
            }
        }

        if (total_balls !== undefined && total_balls !== null && total_balls !== "") {
            const maxAllowedBalls = matchOvers * 6;
            if (Number(total_balls) > maxAllowedBalls) {
                return NextResponse.json(
                    {
                        success: false,
                        message: `Overs mismatch! Innings total balls (${total_balls}) cannot exceed the match limit of ${matchOvers} overs (${maxAllowedBalls} balls).`,
                    },
                    { status: 400 }
                );
            }
        }

        if (!verifyRecordAccess(authUser, { academy_id: matches[0].academy_id, branch_id: matches[0].branch_id })) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Match belongs to another academy or branch." },
                { status: 403 }
            );
        }

        // Verify both teams exist
        const [teams] = await connection.execute(
            "SELECT id FROM cst_teams WHERE id IN (?, ?)",
            [batting_team_id, bowling_team_id]
        );

        if (teams.length !== 2) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Batting team or bowling team not found",
                },
                { status: 404 }
            );
        }

        // Ensure both teams are registered for this match
        const [matchTeams] = await connection.execute(
            `SELECT team_id
             FROM cst_match_teams
             WHERE match_id = ?
    AND team_id IN(?, ?)`,
            [match_id, batting_team_id, bowling_team_id]
        );

        if (matchTeams.length !== 2) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Both teams must be registered for this match",
                },
                { status: 400 }
            );
        }

        const finalOvers = (total_overs !== undefined && total_overs !== null && Number(total_overs) > 0)
            ? Number(total_overs)
            : matchOvers;
        const finalBalls = (total_balls !== undefined && total_balls !== null && Number(total_balls) > 0)
            ? Number(total_balls)
            : Math.floor(finalOvers) * 6 + Math.round((finalOvers - Math.floor(finalOvers)) * 10);

        // Innings 1 never has a target; Innings 2 target = (Innings 1 total_runs + 1) unless explicitly overridden
        let finalTargetRuns = null;
        if (Number(innings_no) >= 2) {
            if (target_runs !== null && target_runs !== undefined && target_runs !== "" && Number(target_runs) > 0) {
                finalTargetRuns = Number(target_runs);
            } else if (Number(innings_no) === 2) {
                const [inn1Rows] = await connection.execute(
                    `SELECT total_runs, innings_status
                     FROM cst_match_innings
                     WHERE match_id = ? AND innings_no = 1
                     LIMIT 1`,
                    [match_id]
                );
                if (inn1Rows.length > 0 && (inn1Rows[0].innings_status === "Completed" || Number(inn1Rows[0].total_runs) > 0)) {
                    finalTargetRuns = (Number(inn1Rows[0].total_runs) || 0) + 1;
                }
            }
        }

        // Create innings
        const [result] = await connection.execute(
            `INSERT INTO cst_match_innings(
        match_id,
        innings_no,
        batting_team_id,
        bowling_team_id,
        total_runs,
        total_wickets,
        total_overs,
        total_balls,
        extras,
        wides,
        no_balls,
        byes,
        leg_byes,
        penalty_runs,
        target_runs,
        innings_status
    ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                match_id,
                innings_no,
                batting_team_id,
                bowling_team_id,
                total_runs,
                total_wickets,
                finalOvers,
                finalBalls,
                extras,
                wides,
                no_balls,
                byes,
                leg_byes,
                penalty_runs,
                finalTargetRuns,
                innings_status,
            ]
        );

        await checkAndUpdateInningsAndMatchCompletion(connection, match_id, result.insertId);

        return NextResponse.json(
            {
                success: true,
                message: "Match innings created successfully",
                id: result.insertId,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("POST Match Innings Error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message: "This innings number already exists for this match",
                    errors: { innings_no: "This innings number already exists for this match" },
                },
                { status: 409 }
            );
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid match or team reference",
                },
                { status: 400 }
            );
        }

        return NextResponse.json(
            {
                success: false,
                message: "Failed to create match innings",
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
