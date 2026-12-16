import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { isExternalPlayerAllowedTeamType } from "@/app/components/lib/team-types.js";

// Helper to check team access
function isTeamAuthorized(team, authUser) {
    if (authUser.isSuperAdmin) return true;
    if (!team.academy_id && !team.branch_id) return true;
    if (Number(team.academy_id) !== Number(authUser.academy_id)) return false;
    if (authUser.isAcademyAdmin) return true;
    if (authUser.isBranchAdmin) {
        return Number(team.branch_id) === Number(authUser.branch_id) || !team.branch_id;
    }
    const allowed = (authUser.assignedBranchIds || [authUser.branch_id]).map(Number);
    return allowed.includes(Number(team.branch_id)) || !team.branch_id;
}

/*
|--------------------------------------------------------------------------
| GET SINGLE TEAM PLAYER
|--------------------------------------------------------------------------
*/

export async function GET(request, { params }) {
    const connection = await pool.getConnection();

    try {
        const { id } = await params;

        if (!id || isNaN(Number(id))) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Valid team player ID is required"
                },
                { status: 400 }
            );
        }

        const [rows] = await connection.query(
            `
            SELECT
                tp.id,
                tp.team_id,

                t.team_name,
                t.team_code,
                t.team_type,
                t.academy_id,
                a.academy_name,
                t.branch_id,
                b.branch_name,

                tp.user_id,
                CASE
                    WHEN tp.user_id IS NOT NULL
                    THEN CONCAT_WS(
                        ' ',
                        u.first_name,
                        u.last_name
                    )
                    ELSE NULL
                END AS player_name,

                u.email AS player_email,
                u.phone AS player_phone,
                u.profile_image AS user_profile_image,

                tp.outside_player_id,
                op.player_name AS outside_player_name,
                op.phone AS outside_player_phone,
                op.email AS outside_player_email,
                op.profile_image AS outside_profile_image,

                tp.external_team_player_id,
                etp.player_name AS external_team_player_name,
                etp.mobile AS external_team_player_mobile,
                etp.email AS external_team_player_email,
                etp.jersey_number AS external_team_player_jersey_number,

                tp.jersey_no,
                tp.player_role,
                tp.joined_date,
                tp.left_date,
                tp.status,
                tp.is_deleted,
                tp.created_at,
                tp.updated_at

            FROM cst_team_players tp

            INNER JOIN cst_teams t
                ON t.id = tp.team_id

            LEFT JOIN cst_academy a
                ON a.id = t.academy_id

            LEFT JOIN cst_branch b
                ON b.id = t.branch_id

            LEFT JOIN cst_users u
                ON u.id = tp.user_id

            LEFT JOIN cst_outside_players op
                ON op.id = tp.outside_player_id

            LEFT JOIN cst_external_team_players etp
                ON etp.id = tp.external_team_player_id

            WHERE tp.id = ?
            AND tp.is_deleted = 0

            LIMIT 1
            `,
            [Number(id)]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Team player not found"
                },
                { status: 404 }
            );
        }

        const player = rows[0];

        // Check authentication & tenant authorization
        const authHeader = request.headers.get("authorization");
        if (authHeader) {
            const { user: authUser } = await getAuthenticatedUser(request);
            if (authUser) {
                if (authUser.isPlayer && Number(player.user_id) !== Number(authUser.id)) {
                    if (!isTeamAuthorized(player, authUser)) {
                        return NextResponse.json(
                            { success: false, message: "Team player not found or access denied" },
                            { status: 404 }
                        );
                    }
                } else if (!isTeamAuthorized(player, authUser)) {
                    return NextResponse.json(
                        { success: false, message: "Team player not found or access denied" },
                        { status: 404 }
                    );
                }
            }
        }

        return NextResponse.json({
            success: true,
            message: "Team player fetched successfully",
            data: player
        });

    } catch (error) {
        console.error("GET SINGLE TEAM PLAYER ERROR:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch team player",
                error: error.message
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}


/*
|--------------------------------------------------------------------------
| UPDATE TEAM PLAYER
|--------------------------------------------------------------------------
*/

export async function PUT(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players cannot update team players." },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();

    try {
        const { id } = await params;
        const teamPlayerId = Number(id);

        if (!teamPlayerId || isNaN(teamPlayerId)) {
            return NextResponse.json(
                { success: false, message: "Valid team player ID is required" },
                { status: 400 }
            );
        }

        // Verify existing team player & authorization
        const [existingRows] = await connection.query(
            `
            SELECT tp.*, t.academy_id, t.branch_id, t.team_type
            FROM cst_team_players tp
            INNER JOIN cst_teams t ON t.id = tp.team_id
            WHERE tp.id = ? AND tp.is_deleted = 0
            LIMIT 1
            `,
            [teamPlayerId]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Team player not found" },
                { status: 404 }
            );
        }

        const existingPlayer = existingRows[0];
        if (!isTeamAuthorized(existingPlayer, authUser)) {
            return NextResponse.json(
                { success: false, message: "Access denied: Unauthorized to edit this team player" },
                { status: 403 }
            );
        }

        const body = await request.json();
        const {
            team_id,
            user_id,
            outside_player_id,
            external_team_player_id,
            jersey_no,
            player_role,
            joined_date,
            left_date,
            status
        } = body;

        const finalTeamId = team_id ? Number(team_id) : existingPlayer.team_id;
        const [targetTeams] = await connection.query(
            `SELECT id, academy_id, branch_id, team_type
             FROM cst_teams
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [finalTeamId]
        );
        if (targetTeams.length === 0 || !isTeamAuthorized(targetTeams[0], authUser)) {
            return NextResponse.json(
                { success: false, message: "Target team not found or access denied" },
                { status: 403 }
            );
        }

        const finalUserId = user_id !== undefined
            ? (user_id === null || user_id === "" ? null : Number(user_id))
            : existingPlayer.user_id;
        const finalOutsidePlayerId = outside_player_id !== undefined
            ? (outside_player_id === null || outside_player_id === "" ? null : Number(outside_player_id))
            : existingPlayer.outside_player_id;
        const finalExternalTeamPlayerId = external_team_player_id !== undefined
            ? (external_team_player_id === null || external_team_player_id === "" ? null : Number(external_team_player_id))
            : existingPlayer.external_team_player_id;
        const sourceIds = [finalUserId, finalOutsidePlayerId, finalExternalTeamPlayerId];
        if (sourceIds.filter((value) => value !== null && value !== undefined).length !== 1) {
            return NextResponse.json(
                { success: false, message: "Provide exactly one registered, outside, or external team player ID." },
                { status: 400 }
            );
        }

        const selectedSourceId = sourceIds.find((value) => value !== null && value !== undefined);
        if (!Number.isInteger(Number(selectedSourceId)) || Number(selectedSourceId) <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid player ID." },
                { status: 400 }
            );
        }

        if (finalUserId !== null) {
            const [userRows] = await connection.query(
                `SELECT id, academy_id
                 FROM cst_users
                 WHERE id = ? AND is_deleted = 0
                 LIMIT 1`,
                [finalUserId]
            );
            if (userRows.length === 0) {
                return NextResponse.json({ success: false, message: "User/player not found." }, { status: 404 });
            }
            if (!authUser.isSuperAdmin && Number(userRows[0].academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json(
                    { success: false, message: "Selected player does not belong to authorized academy." },
                    { status: 403 }
                );
            }
        }

        if (finalOutsidePlayerId !== null) {
            const [outsideRows] = await connection.query(
                `SELECT id, academy_id
                 FROM cst_outside_players
                 WHERE id = ? AND is_deleted = 0
                 LIMIT 1`,
                [finalOutsidePlayerId]
            );
            if (outsideRows.length === 0) {
                return NextResponse.json({ success: false, message: "Outside player not found." }, { status: 404 });
            }
            if (
                !authUser.isSuperAdmin &&
                outsideRows[0].academy_id &&
                Number(outsideRows[0].academy_id) !== Number(authUser.academy_id)
            ) {
                return NextResponse.json(
                    { success: false, message: "Outside player belongs to another academy." },
                    { status: 403 }
                );
            }
        }

        if (finalExternalTeamPlayerId !== null) {
            if (!isExternalPlayerAllowedTeamType(targetTeams[0].team_type)) {
                return NextResponse.json(
                    { success: false, message: "External team players can only be assigned to non-Academy teams." },
                    { status: 400 }
                );
            }
            const [externalRows] = await connection.query(
                `SELECT id
                 FROM cst_external_team_players
                 WHERE id = ? AND team_id = ? AND status = 1
                 LIMIT 1`,
                [finalExternalTeamPlayerId, finalTeamId]
            );
            if (externalRows.length === 0) {
                return NextResponse.json(
                    { success: false, message: "Active external team player not found for this team." },
                    { status: 404 }
                );
            }
        }

        const finalStatus = status !== null && status !== undefined && status !== ""
            ? Number(status)
            : Number(existingPlayer.status);
        if (![0, 1].includes(finalStatus)) {
            return NextResponse.json(
                { success: false, message: "Status must be 0 or 1." },
                { status: 400 }
            );
        }

        if (finalStatus === 1) {
            const sourceColumn = finalUserId !== null
                ? "user_id"
                : finalOutsidePlayerId !== null
                    ? "outside_player_id"
                    : "external_team_player_id";
            const sourceId = finalUserId ?? finalOutsidePlayerId ?? finalExternalTeamPlayerId;
            const [duplicateRows] = await connection.query(
                `SELECT id
                 FROM cst_team_players
                 WHERE team_id = ?
                   AND ${sourceColumn} = ?
                   AND id <> ?
                   AND is_deleted = 0
                   AND status = 1
                 LIMIT 1`,
                [finalTeamId, sourceId, teamPlayerId]
            );
            if (duplicateRows.length > 0) {
                return NextResponse.json(
                    { success: false, message: "Player already active in this team." },
                    { status: 409 }
                );
            }
        }

        const allowedRoles = [
            "Player",
            "Captain",
            "Vice Captain",
            "Wicket Keeper",
            "All Rounder",
            "Bowler",
            "Batter"
        ];

        const finalRole = player_role && player_role.toString().trim()
            ? player_role.toString().trim()
            : existingPlayer.player_role;

        if (!allowedRoles.includes(finalRole)) {
            return NextResponse.json(
                { success: false, message: "Invalid player role" },
                { status: 400 }
            );
        }

        await connection.query(
            `
            UPDATE cst_team_players
            SET
                team_id = ?,
                user_id = ?,
                outside_player_id = ?,
                external_team_player_id = ?,
                jersey_no = ?,
                player_role = ?,
                joined_date = ?,
                left_date = ?,
                status = ?
            WHERE id = ?
            `,
            [
                finalTeamId,
                finalUserId,
                finalOutsidePlayerId,
                finalExternalTeamPlayerId,
                jersey_no !== null && jersey_no !== undefined && jersey_no !== "" ? Number(jersey_no) : existingPlayer.jersey_no,
                finalRole,
                joined_date !== undefined ? joined_date : existingPlayer.joined_date,
                left_date !== undefined ? left_date : existingPlayer.left_date,
                finalStatus,
                teamPlayerId
            ]
        );

        return NextResponse.json({
            success: true,
            message: "Team player updated successfully",
            data: { id: teamPlayerId }
        });

    } catch (error) {
        console.error("UPDATE TEAM PLAYER ERROR:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update team player", error: error.message },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}


/*
|--------------------------------------------------------------------------
| DELETE TEAM PLAYER - SOFT DELETE
|--------------------------------------------------------------------------
*/

export async function DELETE(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players cannot delete team players." },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();

    try {
        const { id } = await params;
        const teamPlayerId = Number(id);

        if (!teamPlayerId || isNaN(teamPlayerId)) {
            return NextResponse.json(
                { success: false, message: "Valid team player ID is required" },
                { status: 400 }
            );
        }

        const [existingRows] = await connection.query(
            `
            SELECT tp.id, t.academy_id, t.branch_id
            FROM cst_team_players tp
            INNER JOIN cst_teams t ON t.id = tp.team_id
            WHERE tp.id = ? AND tp.is_deleted = 0
            LIMIT 1
            `,
            [teamPlayerId]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Team player not found" },
                { status: 404 }
            );
        }

        if (!isTeamAuthorized(existingRows[0], authUser)) {
            return NextResponse.json(
                { success: false, message: "Access denied: Unauthorized to delete this team player" },
                { status: 403 }
            );
        }

        await connection.query(
            `UPDATE cst_team_players SET is_deleted = 1 WHERE id = ?`,
            [teamPlayerId]
        );

        return NextResponse.json({
            success: true,
            message: "Team player deleted successfully"
        });

    } catch (error) {
        console.error("DELETE TEAM PLAYER ERROR:", error);
        return NextResponse.json(
            { success: false, message: "Failed to delete team player", error: error.message },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}
