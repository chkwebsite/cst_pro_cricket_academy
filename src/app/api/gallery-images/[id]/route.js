import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import fs from "fs/promises";
import path from "path";
import { getAuthenticatedUser, verifyRecordAccess } from "@/app/components/lib/tenant-isolation";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { saveUploadedFile } from "@/app/components/lib/upload-fs";

// GET /api/gallery-images/:id
export async function GET(request, { params }) {
    let connection;
    try {
        const { id } = await params;
        connection = await pool.getConnection();
        const [rows] = await connection.execute(
            `SELECT gi.*, ga.album_title, ga.academy_id, ga.branch_id, CONCAT_WS(' ', u.first_name, u.last_name) AS uploaded_by_name
             FROM cst_gallery_images gi
             INNER JOIN cst_gallery_albums ga ON ga.id = gi.album_id AND ga.is_deleted = 0
             LEFT JOIN cst_users u ON u.id = gi.uploaded_by
             WHERE gi.id = ? AND gi.is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (!rows.length) {
            return NextResponse.json({ success: false, message: "Gallery image not found" }, { status: 404 });
        }

        const authUser = await getAuthenticatedUser(request);
        if (authUser && !verifyRecordAccess(authUser, { academy_id: rows[0].academy_id, branch_id: rows[0].branch_id })) {
            return NextResponse.json({
                success: false,
                message: "Forbidden. Gallery image belongs to another academy or branch."
            }, { status: 403 });
        }
        return NextResponse.json({ success: true, data: rows[0] });
    } catch (error) {
        console.error("GET Single Gallery Image Error:", error);
        return NextResponse.json({ success: false, message: "Failed to fetch gallery image" }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// PUT /api/gallery-images/:id — update image details (and optionally replace the image file)
export async function PUT(request, { params }) {
    let connection;
    let newImagePath = null;
    let transactionStarted = false;
    try {
        const { id } = await params;
        const formData = await request.formData();
        const album_id = formData.get("album_id");
        const image_caption = formData.get("image_caption")?.toString().trim() || null;
        const alt_text = formData.get("alt_text")?.toString().trim() || null;
        const sort_order = formData.get("sort_order")?.toString() || "0";
        const status = formData.get("status")?.toString() || "1";
        const imageFile = formData.get("image");

        connection = await pool.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;
        const [existing] = await connection.execute(
            `SELECT gi.*, ga.academy_id, ga.branch_id 
             FROM cst_gallery_images gi 
             INNER JOIN cst_gallery_albums ga ON ga.id = gi.album_id 
             WHERE gi.id = ? AND gi.is_deleted = 0 LIMIT 1 FOR UPDATE`,
            [id]
        );
        if (!existing.length) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json({ success: false, message: "Gallery image not found" }, { status: 404 });
        }
        const currentRecord = existing[0];

        const authUser = await getAuthenticatedUser(request);
        if (authUser && !verifyRecordAccess(authUser, { academy_id: currentRecord.academy_id, branch_id: currentRecord.branch_id })) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json({
                success: false,
                message: "Forbidden. Gallery image belongs to another academy or branch."
            }, { status: 403 });
        }
        const targetAlbumId = album_id || currentRecord.album_id;
        const errors = {};

        if (album_id !== undefined && !album_id) {
            errors.album_id = "Album ID cannot be empty.";
        }

        let validatedImage = null;
        if (imageFile && typeof imageFile.arrayBuffer === "function" && imageFile.size > 0) {
            validatedImage = await validateUploadedFile(imageFile, {
                maxBytes: 2 * 1024 * 1024,
                label: "gallery image",
            });
            if (!validatedImage.ok) {
                errors.image = validatedImage.message;
            }
        }

        const [albumRows] = await connection.execute(
            "SELECT id, academy_id, branch_id FROM cst_gallery_albums WHERE id = ? AND is_deleted = 0 LIMIT 1 FOR UPDATE",
            [targetAlbumId]
        );
        if (!albumRows.length) {
            errors.album_id = "Selected gallery album does not exist.";
        } else if (
            authUser &&
            !verifyRecordAccess(authUser, { academy_id: albumRows[0].academy_id, branch_id: albumRows[0].branch_id })
        ) {
            errors.album_id = "Forbidden. Selected gallery album belongs to another academy or branch.";
        } else if (Number(targetAlbumId) !== Number(currentRecord.album_id)) {
            const [countRows] = await connection.execute(
                "SELECT COUNT(*) AS image_count FROM cst_gallery_images WHERE album_id = ? AND is_deleted = 0",
                [targetAlbumId]
            );
            if (Number(countRows[0]?.image_count || 0) >= 10) {
                errors.album_id = "The selected album already has the maximum of 10 images.";
            }
        }

        if (Object.keys(errors).length > 0) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json({
                success: false,
                message: Object.values(errors)[0],
                errors
            }, { status: 400 });
        }

        if (validatedImage && validatedImage.ok) {
            const uploadDir = path.join(process.cwd(), "public", "images", "uploads", "gallery-images");
            await fs.mkdir(uploadDir, { recursive: true });
            const fileName = `gallery-${Date.now()}-${crypto.randomUUID()}${validatedImage.extension}`;
            newImagePath = `/images/uploads/gallery-images/${fileName}`;
            await saveUploadedFile({
                diskPath: path.join(uploadDir, fileName),
                publicUrl: newImagePath,
                buffer: validatedImage.buffer,
                mimeType: validatedImage.mimeType,
                flag: "wx",
            });
        }

        await connection.execute(
            `UPDATE cst_gallery_images
             SET album_id = ?, image_path = ?, image_caption = ?, alt_text = ?, sort_order = ?, status = ?
             WHERE id = ? AND is_deleted = 0`,
            [
                targetAlbumId,
                newImagePath || currentRecord.image_path,
                image_caption,
                alt_text,
                Number(sort_order),
                Number(status),
                id,
            ]
        );
        await connection.commit();
        transactionStarted = false;

        if (newImagePath && currentRecord.image_path) {
            const uploadPrefix = "/images/uploads/gallery-images/";
            if (currentRecord.image_path.startsWith(uploadPrefix)) {
                const oldFile = path.basename(currentRecord.image_path);
                await fs.unlink(path.join(process.cwd(), "public", "images", "uploads", "gallery-images", oldFile)).catch(() => {});
            }
        }

        return NextResponse.json({ success: true, message: "Gallery image updated successfully" });
    } catch (error) {
        console.error("PUT Gallery Image Error:", error);
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Rollback Gallery Image Error:", rollbackError);
            }
        }
        if (newImagePath) {
            const fileName = path.basename(newImagePath);
            await fs.unlink(path.join(process.cwd(), "public", "images", "uploads", "gallery-images", fileName)).catch(() => {});
        }
        return NextResponse.json({ success: false, message: "Failed to update gallery image" }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// DELETE /api/gallery-images/:id — soft delete the database record and remove its file.
export async function DELETE(request, { params }) {
    let connection;
    try {
        const { id } = await params;
        connection = await pool.getConnection();

        const [rows] = await connection.execute(
            `SELECT gi.id, gi.image_path, ga.academy_id, ga.branch_id 
             FROM cst_gallery_images gi 
             INNER JOIN cst_gallery_albums ga ON ga.id = gi.album_id 
             WHERE gi.id = ? AND gi.is_deleted = 0 LIMIT 1`,
            [id]
        );
        if (!rows.length) {
            return NextResponse.json({ success: false, message: "Gallery image not found" }, { status: 404 });
        }

        const authUser = await getAuthenticatedUser(request);
        if (authUser && !verifyRecordAccess(authUser, { academy_id: rows[0].academy_id, branch_id: rows[0].branch_id })) {
            return NextResponse.json({
                success: false,
                message: "Forbidden. Gallery image belongs to another academy or branch."
            }, { status: 403 });
        }

        await connection.execute(
            "UPDATE cst_gallery_images SET is_deleted = 1 WHERE id = ? AND is_deleted = 0",
            [id]
        );

        // Best-effort file cleanup after the DB update.
        const imagePath = rows[0].image_path;
        const uploadPrefix = "/images/uploads/gallery-images/";
        if (imagePath && imagePath.startsWith(uploadPrefix)) {
            const fileName = path.basename(imagePath);
            await fs.unlink(path.join(process.cwd(), "public", "images", "uploads", "gallery-images", fileName)).catch(() => {});
        }

        return NextResponse.json({ success: true, message: "Gallery image deleted successfully" });
    } catch (error) {
        console.error("DELETE Gallery Image Error:", error);
        return NextResponse.json({ success: false, message: "Failed to delete gallery image" }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}
