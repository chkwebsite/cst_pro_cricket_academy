import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

const MAX_PHOTO_SIZE = 2 * 1024 * 1024;

export async function GET(request) {
    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        connection = await pool.getConnection();

        const { searchParams } = new URL(request.url);

        const requestedAcademyId = searchParams.get("academy_id");
        const requestedBranchId = searchParams.get("branch_id");
        const academy_id = authUser.isSuperAdmin
            ? requestedAcademyId
            : String(authUser.academy_id || "");
        const branch_id = authUser.isBranchAdmin && authUser.branch_id
            ? String(authUser.branch_id)
            : requestedBranchId;
        const tournament_id = searchParams.get("tournament_id");
        const match_id = searchParams.get("match_id");
        const team_id = searchParams.get("team_id");
        const status = searchParams.get("status");
        const search = searchParams.get("search");

        const page = Math.max(1, parseInt(searchParams.get("page")) || 1);
        const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit")) || 50));
        const offset = (page - 1) * limit;

        let where = ["1=1"];
        let params = [];

        // Academy Filter
        if (academy_id) {
            where.push("p.academy_id = ?");
            params.push(academy_id);
        }

        // Branch Filter
        if (branch_id) {
            where.push("p.branch_id = ?");
            params.push(branch_id);
        }

        // Tournament Filter
        if (tournament_id) {
            where.push("p.tournament_id = ?");
            params.push(tournament_id);
        }

        // Match Filter
        if (match_id) {
            where.push("p.match_id = ?");
            params.push(match_id);
        }

        // Team Filter
        if (team_id) {
            where.push("p.team_id = ?");
            params.push(team_id);
        }

        // Status Filter
        if (status !== null && status !== "") {
            where.push("p.status = ?");
            params.push(status);
        }

        // Search Filter
        if (search) {
            where.push(`(
                p.player_name LIKE ?
                OR p.mobile LIKE ?
                OR p.email LIKE ?
            )`);

            params.push(
                `%${search}%`,
                `%${search}%`,
                `%${search}%`
            );
        }

        const whereCondition = where.join(" AND ");

        // Total Records
        const [countResult] = await connection.execute(
            `SELECT COUNT(*) AS total
             FROM cst_external_team_players p
             WHERE ${whereCondition}`,
            params
        );

        // Get Players
        const [rows] = await connection.execute(
            `SELECT
                p.*,
                a.academy_name,
                b.branch_name,
                t.tournament_name,
                CONCAT('Match ', m.match_no) AS match_name,
                tm.team_name

             FROM cst_external_team_players p

             LEFT JOIN cst_academy a
                ON a.id = p.academy_id

             LEFT JOIN cst_branch b
                ON b.id = p.branch_id

             LEFT JOIN cst_tournaments t
                ON t.id = p.tournament_id

             LEFT JOIN cst_matches m
                ON m.id = p.match_id

             LEFT JOIN cst_teams tm
                ON tm.id = p.team_id

             WHERE ${whereCondition}

             ORDER BY p.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        return NextResponse.json({
            success: true,
            message: "External team players fetched successfully",
            total: countResult[0].total,
            page,
            limit,
            totalPages: Math.ceil(countResult[0].total / limit),
            data: rows
        });

    } catch (error) {

        console.error("External Team Players API Error:", error);

        return NextResponse.json({
            success: false,
            message: "Failed to fetch external team players"
        }, { status: 500 });

    } finally {
        if (connection) connection.release();
    }
}

export async function POST(request) {
    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;
        if (authUser.isPlayer || authUser.isUmpire) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only authorized academy staff can manage external team players." },
                { status: 403 }
            );
        }

        connection = await pool.getConnection();

        const formData = await request.formData();

        const reqAcademyId = formData.get("academy_id");
        if (!authUser.isSuperAdmin && reqAcademyId && Number(reqAcademyId) !== Number(authUser.academy_id)) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Cross-academy modification is not permitted." },
                { status: 403 }
            );
        }
        const academy_id = authUser.isSuperAdmin ? reqAcademyId : String(authUser.academy_id || reqAcademyId || "");
        const branch_id = authUser.isBranchAdmin && authUser.branch_id
            ? String(authUser.branch_id)
            : formData.get("branch_id");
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
        const created_by = authUser.id;

        const photo = formData.get("photo");

        if (!academy_id || !branch_id || !team_id || !player_name) {
            return NextResponse.json({
                success: false,
                message: "Academy, Branch, Team and Player Name are required"
            }, { status: 400 });
        }

        let photoPath = null;

        // Photo Upload
        if (photo && photo.size > 0) {

            const allowedTypes = [
                "image/jpeg",
                "image/jpg",
                "image/png",
                "image/webp"
            ];

            if (!allowedTypes.includes(photo.type)) {
                return NextResponse.json({
                    success: false,
                    message: "Only JPG, JPEG, PNG and WEBP images are allowed"
                }, { status: 400 });
            }

            if (photo.size > MAX_PHOTO_SIZE) {
                return NextResponse.json({
                    success: false,
                    message: "Maximum photo size is 2MB"
                }, { status: 400 });
            }

            const bytes = await photo.arrayBuffer();
            const buffer = Buffer.from(bytes);

            const fs = await import("fs/promises");
            const path = await import("path");
            const crypto = await import("crypto");

            const uploadDir = path.join(
                process.cwd(),
                "public/images/uploads/external-players"
            );

            await fs.mkdir(uploadDir, { recursive: true });

            const ext = photo.type === "image/jpeg" ? ".jpg" :
                photo.type === "image/png" ? ".png" :
                    photo.type === "image/webp" ? ".webp" : ".jpg";

            const fileName = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}${ext}`;

            await fs.writeFile(
                path.join(uploadDir, fileName),
                buffer
            );

            photoPath = `/images/uploads/external-players/${fileName}`;
        }

        const [result] = await connection.execute(
            `INSERT INTO cst_external_team_players (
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
                photo,
                status,
                created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
                created_by
            ]
        );

        return NextResponse.json({
            success: true,
            message: "External team player added successfully",
            player_id: result.insertId,
            photo: photoPath
        });

    } catch (error) {

        console.error("POST External Player Error:", error);

        return NextResponse.json({
            success: false,
            message: "Failed to add external team player"
        }, { status: 500 });

    } finally {
        if (connection) connection.release();
    }
}