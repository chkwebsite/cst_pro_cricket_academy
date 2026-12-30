import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

const MAX_PHOTO_SIZE = 2 * 1024 * 1024;

export async function GET(request, { params }) {
    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        const { id } = await params;
        const playerId = typeof id === "string" ? id.trim() : "";
        if (!/^\d+$/.test(playerId) || /^0+$/.test(playerId)) {
            return NextResponse.json(
                { success: false, message: "Valid Player ID is required" },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();
        const [rows] = await connection.execute(
            `SELECT
                p.*,
                a.academy_name,
                b.branch_name,
                t.tournament_name,
                CONCAT('Match ', m.match_no) AS match_name,
                tm.team_name
             FROM cst_external_team_players p
             LEFT JOIN cst_academy a ON a.id = p.academy_id
             LEFT JOIN cst_branch b ON b.id = p.branch_id
             LEFT JOIN cst_tournaments t ON t.id = p.tournament_id
             LEFT JOIN cst_matches m ON m.id = p.match_id
             LEFT JOIN cst_teams tm ON tm.id = p.team_id
             WHERE p.id = ?
             LIMIT 1`,
            [playerId]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "External team player not found" },
                { status: 404 }
            );
        }

        if (!authUser.isSuperAdmin && Number(rows[0].academy_id) !== Number(authUser.academy_id)) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Access denied for this academy player." },
                { status: 403 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "External team player fetched successfully",
            data: rows[0],
        });
    } catch (error) {
        console.error("GET External Team Player Error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch external team player" },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

export async function PUT(request, context) {
    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;
        if (authUser.isPlayer || authUser.isUmpire) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only authorized academy staff can update external team players." },
                { status: 403 }
            );
        }

        connection = await pool.getConnection();

        const routeParams = await context?.params;
        const formData = await request.formData();

        const id = formData.get("id") || routeParams?.id;

        if (!id || !Number.isInteger(Number(id)) || Number(id) <= 0) {
            return NextResponse.json({
                success: false,
                message: "Valid Player ID is required"
            }, { status: 400 });
        }

        // Get Existing Player
        const [existing] = await connection.execute(
            `SELECT * FROM cst_external_team_players WHERE id = ?`,
            [id]
        );

        if (existing.length === 0) {
            return NextResponse.json({
                success: false,
                message: "External team player not found"
            }, { status: 404 });
        }

        const oldPlayer = existing[0];
        if (!authUser.isSuperAdmin && Number(oldPlayer.academy_id) !== Number(authUser.academy_id)) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Cross-academy update is not permitted." },
                { status: 403 }
            );
        }

        // Form Fields
        const reqAcademyId = formData.get("academy_id");
        const academy_id = authUser.isSuperAdmin ? reqAcademyId : String(oldPlayer.academy_id);
        const branch_id = formData.get("branch_id");
        const tournament_id = formData.get("tournament_id") || null;
        const match_id = formData.get("match_id") || null;
        const team_id = formData.get("team_id");

        const player_name = formData.get("player_name");
        const father_name = formData.get("father_name") || null;
        const dob = formData.get("dob") || null;
        const gender = formData.get("gender") || "Male";

        const mobile = formData.get("mobile") || null;
        const email = formData.get("email") || null;
        const address = formData.get("address") || null;

        const player_role = formData.get("player_role") || null;
        const batting_style = formData.get("batting_style") || null;
        const bowling_style = formData.get("bowling_style") || null;

        const jersey_number = formData.get("jersey_number") || null;
        const status = formData.get("status") ?? 1;

        // Required Validation
        if (!academy_id || !branch_id || !team_id || !player_name) {
            return NextResponse.json({
                success: false,
                message: "Academy, Branch, Team and Player Name are required"
            }, { status: 400 });
        }

        // Photo Upload
        let photoPath = oldPlayer.photo;
        let oldPhotoToDelete = null;

        const photo = formData.get("photo");

        if (photo && typeof photo !== "string" && photo.size > 0) {

            const allowedTypes = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            if (!allowedTypes.includes(photo.type)) {
                return NextResponse.json({
                    success: false,
                    message: "Only JPG, PNG and WEBP images are allowed"
                }, { status: 400 });
            }

            if (photo.size > MAX_PHOTO_SIZE) {
                return NextResponse.json({
                    success: false,
                    message: "Maximum photo size is 2MB"
                }, { status: 400 });
            }

            const fs = await import("fs/promises");
            const path = await import("path");
            const crypto = await import("crypto");

            const uploadDir = path.join(
                process.cwd(),
                "public/images/uploads/external-players"
            );

            await fs.mkdir(uploadDir, { recursive: true });

            const ext = photo.type === "image/jpeg" ? ".jpg" :
                photo.type === "image/png" ? ".png" : ".webp";

            const fileName = `${Date.now()}_${crypto.randomBytes(5).toString("hex")}${ext}`;

            await fs.writeFile(
                path.join(uploadDir, fileName),
                Buffer.from(await photo.arrayBuffer())
            );

            photoPath = `/images/uploads/external-players/${fileName}`;
            oldPhotoToDelete = oldPlayer.photo;
        }

        // Update Database
        await connection.execute(
            `UPDATE cst_external_team_players SET
                academy_id = ?,
                branch_id = ?,
                tournament_id = ?,
                match_id = ?,
                team_id = ?,
                player_name = ?,
                father_name = ?,
                dob = ?,
                gender = ?,
                mobile = ?,
                email = ?,
                address = ?,
                player_role = ?,
                batting_style = ?,
                bowling_style = ?,
                jersey_number = ?,
                photo = ?,
                status = ?
            WHERE id = ?`,
            [
                academy_id,
                branch_id,
                tournament_id,
                match_id,
                team_id,
                player_name,
                father_name,
                dob,
                gender,
                mobile,
                email,
                address,
                player_role,
                batting_style,
                bowling_style,
                jersey_number,
                photoPath,
                status,
                id
            ]
        );

        // Delete Old Photo After Successful Update
        if (oldPhotoToDelete) {
            const fs = await import("fs/promises");
            const path = await import("path");

            const oldPath = path.join(
                process.cwd(),
                "public",
                oldPhotoToDelete.replace(/^\/+/, "")
            );

            await fs.unlink(oldPath).catch(() => { });
        }

        return NextResponse.json({
            success: true,
            message: "External team player updated successfully",
            data: {
                id,
                photo: photoPath
            }
        });

    } catch (error) {

        console.error("External Player Update Error:", error);

        return NextResponse.json({
            success: false,
            message: "Failed to update external team player"
        }, { status: 500 });

    } finally {
        if (connection) connection.release();
    }
}

export async function DELETE(request, context) {

    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;
        if (authUser.isPlayer || authUser.isUmpire) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only authorized academy staff can delete external team players." },
                { status: 403 }
            );
        }

        connection = await pool.getConnection();

        const routeParams = await context?.params;
        const { searchParams } = new URL(request.url);

        const id = routeParams?.id || searchParams.get("id");

        if (!id || !Number.isInteger(Number(id)) || Number(id) <= 0) {
            return NextResponse.json({
                success: false,
                message: "Valid Player ID is required"
            }, { status: 400 });
        }

        // Get Player Details
        const [existing] = await connection.execute(
            `SELECT id, academy_id, photo
             FROM cst_external_team_players
             WHERE id = ?`,
            [id]
        );

        if (existing.length === 0) {
            return NextResponse.json({
                success: false,
                message: "External team player not found"
            }, { status: 404 });
        }

        if (!authUser.isSuperAdmin && Number(existing[0].academy_id) !== Number(authUser.academy_id)) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Cross-academy deletion is not permitted." },
                { status: 403 }
            );
        }

        const player = existing[0];

        // Delete Database Record
        await connection.execute(
            `DELETE FROM cst_external_team_players WHERE id = ?`,
            [id]
        );

        // Delete Uploaded Photo
        if (player.photo) {

            const fs = await import("fs/promises");
            const path = await import("path");

            const uploadDir = path.join(
                process.cwd(),
                "public/images/uploads/external-players"
            );

            const fileName = path.basename(player.photo);

            const photoPath = path.join(uploadDir, fileName);

            await fs.unlink(photoPath).catch(error => {
                console.error("Photo Delete Error:", error);
            });
        }

        return NextResponse.json({
            success: true,
            message: "External team player deleted successfully",
            deleted_id: id
        });

    } catch (error) {

        console.error("External Player Delete Error:", error);

        return NextResponse.json({
            success: false,
            message: "Failed to delete external team player"
        }, { status: 500 });

    } finally {
        if (connection) connection.release();
    }
}