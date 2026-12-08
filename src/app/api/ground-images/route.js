import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { saveUploadedFile } from "@/app/components/lib/upload-fs";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";

const MAX_GROUND_IMAGES = 4;
const MAX_GROUND_IMAGE_SIZE = 2 * 1024 * 1024;

async function verifyGroundOwnership(connection, groundId, authUser) {
    const [rows] = await connection.query(
        `SELECT id, academy_id, branch_id FROM cst_ground WHERE id = ? AND is_deleted = 0 LIMIT 1`,
        [groundId]
    );
    if (rows.length === 0) return { allowed: false, notFound: true };
    const g = rows[0];
    if (authUser.isSuperAdmin) return { allowed: true, ground: g };
    if (authUser.isPlayer) return { allowed: false, ground: g };
    if (Number(g.academy_id) !== Number(authUser.academy_id)) return { allowed: false, ground: g };
    if (authUser.isAcademyAdmin) return { allowed: true, ground: g };
    if (authUser.isBranchAdmin) return { allowed: Number(g.branch_id) === Number(authUser.branch_id), ground: g };
    const allowedBranches = (authUser.assignedBranchIds || [authUser.branch_id]).map(Number);
    return { allowed: allowedBranches.includes(Number(g.branch_id)), ground: g };
}

// ======================================================
// GET GROUND IMAGES
// ======================================================
export async function GET(request) {
    let connection;

    try {
        connection = await pool.getConnection();

        const { searchParams } = new URL(request.url);

        const groundId = searchParams.get("ground_id")?.trim() || "";
        const academyId = searchParams.get("academy_id")?.trim() || "";
        const branchId = searchParams.get("branch_id")?.trim() || "";
        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        let sql = `
            SELECT
                gi.id,
                gi.ground_id,
                gi.ground_image,
                gi.is_primary,
                gi.status,
                gi.created_at,
                g.ground_name,
                g.ground_code,
                g.academy_id,
                g.branch_id
            FROM cst_ground_images gi
            INNER JOIN cst_ground g ON g.id = gi.ground_id
            WHERE gi.status = 1 AND g.is_deleted = 0
        `;

        const values = [];

        // If authenticated user (cookie or Bearer token), apply scoping unless public
        const authUser = isPublicScope ? null : (await getAuthenticatedUser(request)).user;
        if (authUser && !authUser.isSuperAdmin && !authUser.isPlayer) {
            sql += " AND g.academy_id = ?";
            values.push(authUser.academy_id);
            if (authUser.isBranchAdmin && authUser.branch_id) {
                sql += " AND g.branch_id = ?";
                values.push(authUser.branch_id);
            } else if (!authUser.isAcademyAdmin) {
                const allowed = authUser.assignedBranchIds && authUser.assignedBranchIds.length > 0
                    ? authUser.assignedBranchIds
                    : (authUser.branch_id ? [authUser.branch_id] : [-1]);
                sql += ` AND g.branch_id IN (${allowed.map(() => "?").join(",")})`;
                values.push(...allowed);
            }
        }

        if (groundId) {
            if (isNaN(groundId)) {
                return NextResponse.json(
                    { success: false, message: "Invalid ground ID" },
                    { status: 400 }
                );
            }
            sql += ` AND gi.ground_id = ?`;
            values.push(groundId);
        }

        if (academyId && !isNaN(academyId)) {
            sql += ` AND g.academy_id = ?`;
            values.push(academyId);
        }

        if (branchId && !isNaN(branchId)) {
            sql += ` AND g.branch_id = ?`;
            values.push(branchId);
        }

        sql += ` ORDER BY gi.is_primary DESC, gi.id DESC`;

        const [rows] = await connection.execute(sql, values);
        const normalizedRows = rows.map((row) => ({
            ...row,
            ground_image: normalizeUploadUrl(row.ground_image, "grounds"),
        }));

        return NextResponse.json({
            success: true,
            message: "Ground images fetched successfully",
            data: normalizedRows,
            total: normalizedRows.length
        });

    } catch (error) {
        console.error("GET GROUND IMAGES ERROR:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch ground images",
                error: error.message
            },
            { status: 500 }
        );
    } finally {
        if (connection) {
            connection.release();
        }
    }
}


export async function POST(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Players cannot upload ground images." },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();

    try {
        const formData = await request.formData();

        const ground_id = formData.get("ground_id");
        const files = formData.getAll("ground_images").filter(
            (file) => file && typeof file.arrayBuffer === "function" && file.size > 0
        );

        const errors = {};
        if (!ground_id) {
            errors.ground_id = "Please select a ground.";
        }
        if (!files || files.length === 0) {
            errors.ground_images = "At least one image is required.";
        }
        if (files.length > MAX_GROUND_IMAGES) {
            errors.ground_images = `A ground can have a maximum of ${MAX_GROUND_IMAGES} images.`;
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: Object.values(errors)[0],
                    errors,
                },
                { status: 400 }
            );
        }

        // Check ground ownership
        const ownership = await verifyGroundOwnership(connection, ground_id, authUser);
        if (!ownership.allowed) {
            return NextResponse.json(
                {
                    success: false,
                    message: ownership.notFound ? "Ground not found" : "Unauthorized: Ground does not belong to your academy/branch",
                    errors: { ground_id: ownership.notFound ? "Ground not found" : "Unauthorized: Ground does not belong to your academy/branch" },
                },
                { status: ownership.notFound ? 404 : 403 }
            );
        }

        // Upload directory
        const uploadDir = path.join(
            process.cwd(),
            "public",
            "images",
            "uploads",
            "grounds"
        );

        await fs.mkdir(uploadDir, {
            recursive: true,
        });

        await connection.beginTransaction();

        const [lockedGround] = await connection.query(
            `SELECT id
             FROM cst_ground
             WHERE id = ? AND is_deleted = 0
             FOR UPDATE`,
            [ground_id]
        );
        if (lockedGround.length === 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Ground not found" },
                { status: 404 }
            );
        }

        const [countRows] = await connection.query(
            `SELECT COUNT(*) AS total
             FROM cst_ground_images
             WHERE ground_id = ? AND status = 1`,
            [ground_id]
        );
        const existingImageCount = Number(countRows[0]?.total || 0);
        if (existingImageCount + files.length > MAX_GROUND_IMAGES) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: `A ground can have up to ${MAX_GROUND_IMAGES} images. This ground already has ${existingImageCount}; you can upload ${Math.max(MAX_GROUND_IMAGES - existingImageCount, 0)} more.`,
                },
                { status: 400 }
            );
        }

        // Check if ground already has an active primary image
        const [primaryRows] = await connection.query(
            `SELECT id
             FROM cst_ground_images
             WHERE ground_id = ?
             AND status = 1
             AND is_primary = 1
             LIMIT 1`,
            [ground_id]
        );
        const hasPrimary = primaryRows.length > 0;

        const uploadedImages = [];

        for (const file of files) {
            if (!file || typeof file.arrayBuffer !== "function") {
                continue;
            }

            const validated = await validateUploadedFile(file, {
                maxBytes: MAX_GROUND_IMAGE_SIZE,
                label: "ground image",
            });

            if (!validated.ok) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: validated.message,
                    },
                    { status: 400 }
                );
            }

            const extension = validated.extension;

            const fileName =
                `${Date.now()}-${Math.floor(Math.random() * 1000000)}${extension}`;

            const filePath = path.join(uploadDir, fileName);

            const isPrimary =
                !hasPrimary && uploadedImages.length === 0 ? 1 : 0;

            const imagePath =
                `/images/uploads/grounds/${fileName}`;

            await saveUploadedFile({
                diskPath: filePath,
                publicUrl: imagePath,
                buffer: validated.buffer,
                mimeType: validated.mimeType,
            });

            const [result] = await connection.query(
                `INSERT INTO cst_ground_images
                (
                    ground_id,
                    ground_image,
                    is_primary,
                    status
                )
                VALUES (?, ?, ?, 1)`,
                [
                    ground_id,
                    imagePath,
                    isPrimary,
                ]
            );

            uploadedImages.push({
                id: result.insertId,
                ground_id: Number(ground_id),
                ground_image: imagePath,
                is_primary: isPrimary,
            });
        }

        await connection.commit();

        return NextResponse.json(
            {
                success: true,
                message: "Ground images uploaded successfully",
                data: uploadedImages,
            },
            { status: 201 }
        );
    } catch (error) {
        await connection.rollback();
        console.error("GROUND IMAGE UPLOAD ERROR:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to upload ground images",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}
