import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import fs from "fs/promises";
import path from "path";
import { getAuthenticatedUser, verifyRecordAccess } from "@/app/components/lib/tenant-isolation";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { saveUploadedFile } from "@/app/components/lib/upload-fs";

const MAX_IMAGE_SIZE = 2 * 1024 * 1024; // 2 MB
const MAX_IMAGES_PER_ALBUM = 10;

async function saveImage(file) {
    const validated = await validateUploadedFile(file, {
        maxBytes: MAX_IMAGE_SIZE,
        label: "gallery image",
    });
    if (!validated.ok) {
        throw Object.assign(new Error(validated.message), { statusCode: 400 });
    }

    const uploadDir = path.join(process.cwd(), "public", "images", "uploads", "gallery-images");
    await fs.mkdir(uploadDir, { recursive: true });

    const fileName = `gallery-${Date.now()}-${crypto.randomUUID()}${validated.extension}`;
    const publicUrl = `/images/uploads/gallery-images/${fileName}`;
    await saveUploadedFile({
        diskPath: path.join(uploadDir, fileName),
        publicUrl,
        buffer: validated.buffer,
        mimeType: validated.mimeType,
        flag: "wx",
    });
    return publicUrl;
}

// GET /api/gallery-images?album_id=1&status=1
export async function GET(request) {
    let connection;
    try {
        const { searchParams } = new URL(request.url);
        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        const authResult = isPublicScope ? null : await getAuthenticatedUser(request);
        const authUser = authResult?.user || authResult;
        const album_id = searchParams.get("album_id");
        const academy_id = searchParams.get("academy_id");
        const branch_id = searchParams.get("branch_id");
        const status = searchParams.get("status");
        const search = (searchParams.get("search") || "").trim();

        connection = await pool.getConnection();
        let sql = `
            SELECT gi.*, ga.album_title, ga.category_id, ga.academy_id, ga.branch_id, CONCAT_WS(' ', u.first_name, u.last_name) AS uploaded_by_name
            FROM cst_gallery_images gi
            INNER JOIN cst_gallery_albums ga ON ga.id = gi.album_id AND ga.is_deleted = 0
            LEFT JOIN cst_users u ON u.id = gi.uploaded_by
            WHERE gi.is_deleted = 0
        `;
        const values = [];

        if (authUser) {
            const roleId = Number(authUser.role_id);
            if (authUser.isSuperAdmin || roleId === 1) {
                if (academy_id) {
                    sql += " AND ga.academy_id = ?";
                    values.push(academy_id);
                }
                if (branch_id) {
                    sql += " AND ga.branch_id = ?";
                    values.push(branch_id);
                }
            } else if (authUser.isAcademyAdmin || roleId === 2) {
                sql += " AND (ga.academy_id = ? OR ga.academy_id IS NULL)";
                values.push(authUser.academy_id);
                if (branch_id) {
                    sql += " AND ga.branch_id = ?";
                    values.push(branch_id);
                }
            } else if (authUser.isBranchAdmin || roleId === 3) {
                sql += " AND (ga.branch_id = ? OR (ga.academy_id = ? AND ga.branch_id IS NULL))";
                values.push(authUser.branch_id, authUser.academy_id);
            } else {
                if (authUser.branchIds && authUser.branchIds.length > 0) {
                    const placeholders = authUser.branchIds.map(() => "?").join(", ");
                    sql += ` AND (ga.branch_id IN (${placeholders}) OR (ga.academy_id = ? AND ga.branch_id IS NULL))`;
                    values.push(...authUser.branchIds, authUser.academy_id);
                } else if (authUser.branch_id) {
                    sql += " AND (ga.branch_id = ? OR (ga.academy_id = ? AND ga.branch_id IS NULL))";
                    values.push(authUser.branch_id, authUser.academy_id);
                }
            }
        } else {
            sql += " AND gi.status = 1";
        }

        if (album_id) {
            sql += " AND gi.album_id = ?";
            values.push(album_id);
        }
        if (status !== null && status !== "") {
            sql += " AND gi.status = ?";
            values.push(status);
        }
        if (search) {
            sql += " AND (gi.image_caption LIKE ? OR gi.alt_text LIKE ?)";
            values.push(`%${search}%`, `%${search}%`);
        }
        sql += " ORDER BY gi.sort_order ASC, gi.id DESC";

        const [rows] = await connection.execute(sql, values);
        return NextResponse.json({ success: true, data: rows });
    } catch (error) {
        console.error("GET Gallery Images Error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch gallery images" },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// POST /api/gallery-images — multipart/form-data
// Required: album_id, image. Optional: image_caption, alt_text, sort_order, status, uploaded_by.
export async function POST(request) {
    let connection;
    let imagePath = null;
    let transactionStarted = false;
    try {
        const formData = await request.formData();
        const album_id = formData.get("album_id");
        const image = formData.get("image");
        const image_caption = formData.get("image_caption")?.toString().trim() || null;
        const alt_text = formData.get("alt_text")?.toString().trim() || null;
        const sort_order = formData.get("sort_order")?.toString() || "0";
        const status = formData.get("status")?.toString() || "1";
        const uploaded_by = formData.get("uploaded_by")?.toString() || null;

        const errors = {};
        if (!album_id) {
            errors.album_id = "Please select an album.";
        }
        if (!image || typeof image.arrayBuffer !== "function" || image.size <= 0) {
            errors.image = "Image file is required.";
        } else {
            const validatedImage = await validateUploadedFile(image, {
                maxBytes: MAX_IMAGE_SIZE,
                label: "gallery image",
            });
            if (!validatedImage.ok) {
                errors.image = validatedImage.message;
            }
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json({
                success: false,
                message: Object.values(errors)[0],
                errors
            }, { status: 400 });
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;
        const [albumRows] = await connection.execute(
            "SELECT id, academy_id, branch_id FROM cst_gallery_albums WHERE id = ? AND is_deleted = 0 LIMIT 1 FOR UPDATE",
            [album_id]
        );
        if (!albumRows.length) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json({
                success: false,
                message: "Selected gallery album does not exist.",
                errors: { album_id: "Selected gallery album does not exist." }
            }, { status: 400 });
        }

        const authUser = await getAuthenticatedUser(request);
        if (authUser && !verifyRecordAccess(authUser, { academy_id: albumRows[0].academy_id, branch_id: albumRows[0].branch_id })) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json({
                success: false,
                message: "Forbidden. Gallery album belongs to another academy or branch."
            }, { status: 403 });
        }

        // Validate uploader when supplied, so the foreign key error is handled cleanly.
        if (uploaded_by) {
            const [userRows] = await connection.execute(
                "SELECT id FROM cst_users WHERE id = ? LIMIT 1", [uploaded_by]
            );
            if (!userRows.length) {
                await connection.rollback();
                transactionStarted = false;
                return NextResponse.json({ success: false, message: "Invalid uploaded_by user" }, { status: 400 });
            }
        }

        const [countRows] = await connection.execute(
            "SELECT COUNT(*) AS image_count FROM cst_gallery_images WHERE album_id = ? AND is_deleted = 0",
            [album_id]
        );
        if (Number(countRows[0]?.image_count || 0) >= MAX_IMAGES_PER_ALBUM) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json({
                success: false,
                message: `This album already has the maximum of ${MAX_IMAGES_PER_ALBUM} images. Delete an image before uploading another.`,
                errors: { album_id: `Each album can contain at most ${MAX_IMAGES_PER_ALBUM} images.` },
            }, { status: 400 });
        }

        imagePath = await saveImage(image);
        const [result] = await connection.execute(
            `INSERT INTO cst_gallery_images
                (album_id, image_path, image_caption, alt_text, sort_order, status, uploaded_by)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [album_id, imagePath, image_caption, alt_text, Number(sort_order), Number(status), uploaded_by]
        );
        await connection.commit();
        transactionStarted = false;

        return NextResponse.json({
            success: true,
            message: "Gallery image uploaded successfully",
            data: { id: result.insertId, album_id: Number(album_id), image_path: imagePath }
        }, { status: 201 });
    } catch (error) {
        console.error("POST Gallery Image Error:", error);
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Rollback Gallery Image Error:", rollbackError);
            }
        }
        if (imagePath) {
            await fs.unlink(path.join(process.cwd(), "public", imagePath.replace(/^\//, ""))).catch(() => {});
        }
        if (error.statusCode) {
            return NextResponse.json({ success: false, message: error.message }, { status: error.statusCode });
        }
        return NextResponse.json({ success: false, message: "Failed to upload gallery image" }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}
