import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import pool from "./db.js";
import { getAuthenticatedUser, validateBranchBelongsToAcademy } from "./tenant-isolation.js";
import { validateUploadedFile } from "./upload-validation.js";
import { deleteUploadedFile, saveUploadedFile } from "./upload-fs.js";
import { normalizeUploadUrl } from "./upload-path.js";

const BATCH_UPLOAD_DIR = path.join(process.cwd(), "public", "images", "uploads", "batches");
const MAX_BATCH_IMAGE_BYTES = 2 * 1024 * 1024;
const VALID_DAYS = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
];

/**
 * Parses either multipart/form-data or application/json from a batch POST/PUT request.
 */
export async function parseBatchRequest(request) {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
        const formData = await request.formData();
        const has = (key) => formData.has(key);
        const getVal = (key) => {
            if (!has(key)) return undefined;
            const v = formData.get(key);
            return typeof v === "string" ? v : undefined;
        };

        const imageFieldName = has("branch_image")
            ? "branch_image"
            : has("batch_image")
              ? "batch_image"
              : null;

        const hasImageField = Boolean(imageFieldName) || has("remove_branch_image");
        const removeRequested =
            formData.get("remove_branch_image") === "1" ||
            formData.get("remove_branch_image") === "true";

        let batchImageFile = null;
        let batchImageString = null;

        if (imageFieldName) {
            const img = formData.get(imageFieldName);
            if (img && typeof img === "object" && typeof img.arrayBuffer === "function" && img.size > 0) {
                batchImageFile = img;
            } else if (typeof img === "string") {
                const trimmed = img.trim();
                batchImageString = trimmed === "null" ? "" : trimmed;
            }
        }

        return {
            id: getVal("id"),
            academy_id: getVal("academy_id"),
            branch_id: getVal("branch_id"),
            program_id: getVal("program_id"),
            age_group_id: getVal("age_group_id"),
            batch_name: getVal("batch_name"),
            batch_code: getVal("batch_code"),
            start_time: getVal("start_time"),
            end_time: getVal("end_time"),
            training_days: getVal("training_days"),
            max_players: getVal("max_players"),
            start_date: has("start_date") ? getVal("start_date") : undefined,
            end_date: has("end_date") ? getVal("end_date") : undefined,
            status: has("status") ? Number(getVal("status")) : undefined,
            is_deleted: has("is_deleted") ? Number(getVal("is_deleted")) : undefined,
            remarks: has("remarks") ? getVal("remarks") : undefined,
            batchImageFile,
            batchImageString,
            hasImageField,
            removeRequested,
        };
    }

    const body = await request.json();
    const hasImageField =
        "branch_image" in body ||
        "batch_image" in body ||
        Boolean(body.remove_branch_image);
    const removeRequested =
        body.remove_branch_image === true || body.remove_branch_image === "1";

    const rawImg = "branch_image" in body ? body.branch_image : body.batch_image;
    let batchImageString = null;
    if ("branch_image" in body || "batch_image" in body) {
        if (typeof rawImg === "string") {
            const trimmed = rawImg.trim();
            batchImageString = trimmed === "null" ? "" : trimmed;
        } else if (rawImg === null) {
            batchImageString = "";
        }
    }

    return {
        ...body,
        batchImageFile: null,
        batchImageString,
        hasImageField,
        removeRequested,
    };
}

/**
 * Validates a batch image file before writing to disk.
 */
export async function validateBatchImageFile(file) {
    return validateUploadedFile(file, {
        allowGif: true,
        maxBytes: MAX_BATCH_IMAGE_BYTES,
        label: "batch image",
    });
}

/**
 * Saves an already-validated batch image to disk and persistent DB storage.
 */
export async function saveValidatedBatchImage(validated) {
    await fs.mkdir(BATCH_UPLOAD_DIR, { recursive: true });
    const fileName = `batch_${Date.now()}_${Math.random().toString(10).substring(2, 8)}${validated.extension}`;
    const diskPath = path.join(BATCH_UPLOAD_DIR, fileName);
    const publicUrl = `/images/uploads/batches/${fileName}`;

    await saveUploadedFile({
        diskPath,
        publicUrl,
        buffer: validated.buffer,
        mimeType: validated.mimeType,
    });

    return publicUrl;
}

/**
 * Normalizes a batch row's `branch_image` URL for API responses.
 */
export function normalizeBatchRow(row) {
    if (!row) return row;
    return {
        ...row,
        branch_image: row.branch_image ? normalizeUploadUrl(row.branch_image, "batches") : null,
    };
}

/**
 * Shared PUT handler for /api/batches and /api/batches/[id] (supports JSON and multipart/form-data).
 */
export async function handleBatchPut(request, idOverride = null) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (
        authUser.isCoach ||
        authUser.isPlayer ||
        (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin)
    ) {
        return NextResponse.json(
            { success: false, message: "Forbidden: You are not authorized to update batches" },
            { status: 403 }
        );
    }

    let connection;
    let newSavedImageUrl = null;

    try {
        const parsed = await parseBatchRequest(request);
        const id = idOverride ?? parsed.id ?? new URL(request.url).searchParams.get("id");

        let {
            academy_id,
            branch_id,
            program_id,
            age_group_id,
            batch_name,
            batch_code,
            start_time,
            end_time,
            training_days,
            max_players,
            start_date,
            end_date,
            status,
            is_deleted,
            remarks,
            batchImageFile,
            batchImageString,
            hasImageField,
            removeRequested,
        } = parsed;

        if (!id) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Batch id is required",
                },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();

        const [existingRows] = await connection.query(
            "SELECT * FROM cst_batches WHERE id = ?",
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Batch not found",
                },
                { status: 404 }
            );
        }

        const existing = existingRows[0];

        // Tenant access check
        if (!authUser.isSuperAdmin) {
            if (existing.academy_id && Number(existing.academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json(
                    { success: false, message: "Access denied: Batch belongs to another academy" },
                    { status: 403 }
                );
            }
            if (authUser.isBranchAdmin && Number(existing.branch_id) !== Number(authUser.branch_id)) {
                return NextResponse.json(
                    { success: false, message: "Access denied: Batch belongs to another branch" },
                    { status: 403 }
                );
            }

            if (authUser.isAcademyAdmin) {
                academy_id = authUser.academy_id;
                if (branch_id) {
                    const isValidBranch = await validateBranchBelongsToAcademy(
                        connection,
                        branch_id,
                        authUser.academy_id
                    );
                    if (!isValidBranch) {
                        return NextResponse.json(
                            { success: false, message: "Branch does not belong to your academy" },
                            { status: 400 }
                        );
                    }
                }
            } else if (authUser.isBranchAdmin) {
                academy_id = authUser.academy_id;
                branch_id = authUser.branch_id;
            }
        }

        const updated = {
            academy_id: academy_id ?? existing.academy_id,
            branch_id: branch_id ?? existing.branch_id,
            program_id: program_id ?? existing.program_id,
            age_group_id: age_group_id ?? existing.age_group_id,
            batch_name: batch_name ?? existing.batch_name,
            batch_code: batch_code ?? existing.batch_code,
            start_time: start_time ?? existing.start_time,
            end_time: end_time ?? existing.end_time,
            training_days: training_days ?? existing.training_days,
            max_players: max_players ?? existing.max_players,
            start_date:
                start_date === undefined
                    ? existing.start_date
                    : start_date || null,
            end_date:
                end_date === undefined
                    ? existing.end_date
                    : end_date || null,
            status: status ?? existing.status,
            is_deleted: is_deleted ?? existing.is_deleted,
            remarks: remarks === undefined ? existing.remarks : remarks || null,
        };

        const updateErrors = {};
        if (!updated.batch_name?.trim()) updateErrors.batch_name = "Please enter a batch name.";
        if (!updated.batch_code?.trim()) updateErrors.batch_code = "Please enter a batch code.";
        if (!updated.start_time) updateErrors.start_time = "Start time is required.";
        if (!updated.end_time) updateErrors.end_time = "End time is required.";

        if (Object.keys(updateErrors).length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Batch name, code and timing are required",
                    errors: updateErrors,
                },
                { status: 400 }
            );
        }

        if (updated.start_time >= updated.end_time) {
            return NextResponse.json(
                {
                    success: false,
                    message: "end_time must be later than start_time",
                    errors: { end_time: "End time must be after start time." },
                },
                { status: 400 }
            );
        }

        if (
            !Number.isInteger(Number(updated.max_players)) ||
            Number(updated.max_players) < 1
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "max_players must be a positive integer",
                    errors: { max_players: "Max players must be at least 1." },
                },
                { status: 400 }
            );
        }

        if (
            updated.start_date &&
            updated.end_date &&
            updated.end_date < updated.start_date
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "end_date cannot be before start_date",
                    errors: { end_date: "End date cannot be earlier than start date." },
                },
                { status: 400 }
            );
        }

        const days = Array.isArray(updated.training_days)
            ? updated.training_days
            : String(updated.training_days).split(",");

        if (
            days.length === 0 ||
            days.some((day) => !VALID_DAYS.includes(day))
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid training_days value",
                },
                { status: 400 }
            );
        }

        let validatedImage = null;
        if (batchImageFile) {
            validatedImage = await validateBatchImageFile(batchImageFile);
            if (!validatedImage.ok) {
                return NextResponse.json(
                    {
                        success: false,
                        message: validatedImage.message,
                        errors: { branch_image: validatedImage.message },
                    },
                    { status: 400 }
                );
            }
        }

        const [validRecords] = await connection.query(
            `
            SELECT br.id
            FROM cst_branch br
            INNER JOIN cst_programs p
                ON p.id = ?
               AND p.academy_id = br.academy_id
               AND (p.branch_id IS NULL OR p.branch_id = br.id)
               AND p.is_deleted = 0
               AND p.status = 1
            INNER JOIN cst_age_groups ag
                ON ag.id = ?
            WHERE br.id = ?
              AND br.academy_id = ?
            `,
            [
                updated.program_id,
                updated.age_group_id,
                updated.branch_id,
                updated.academy_id,
            ]
        );

        if (validRecords.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid academy, branch, program or age group combination",
                },
                { status: 400 }
            );
        }

        let finalImageValue = existing.branch_image;
        let shouldDeleteOldImage = false;

        if (validatedImage) {
            newSavedImageUrl = await saveValidatedBatchImage(validatedImage);
            finalImageValue = newSavedImageUrl;
            shouldDeleteOldImage = Boolean(existing.branch_image);
        } else if (removeRequested || (hasImageField && !batchImageString)) {
            finalImageValue = null;
            shouldDeleteOldImage = Boolean(existing.branch_image);
        } else if (hasImageField && batchImageString) {
            finalImageValue = normalizeUploadUrl(batchImageString, "batches") || existing.branch_image;
        }

        const [result] = await connection.query(
            `
            UPDATE cst_batches
            SET
                academy_id = ?,
                branch_id = ?,
                program_id = ?,
                age_group_id = ?,
                batch_name = ?,
                batch_code = ?,
                branch_image = ?,
                start_time = ?,
                end_time = ?,
                training_days = ?,
                max_players = ?,
                start_date = ?,
                end_date = ?,
                status = ?,
                is_deleted = ?,
                remarks = ?
            WHERE id = ?
            `,
            [
                updated.academy_id,
                updated.branch_id,
                updated.program_id,
                updated.age_group_id,
                updated.batch_name.trim(),
                updated.batch_code.trim(),
                finalImageValue,
                updated.start_time,
                updated.end_time,
                days.join(","),
                Number(updated.max_players),
                updated.start_date,
                updated.end_date,
                updated.status,
                updated.is_deleted,
                updated.remarks,
                id,
            ]
        );

        if (shouldDeleteOldImage && existing.branch_image && existing.branch_image !== finalImageValue) {
            await deleteUploadedFile(existing.branch_image, "batches");
        }

        return NextResponse.json({
            success: true,
            message: "Batch updated successfully",
            affectedRows: result.affectedRows,
            data: {
                id: Number(id),
                branch_image: finalImageValue ? normalizeUploadUrl(finalImageValue, "batches") : null,
            },
        });
    } catch (error) {
        if (newSavedImageUrl) {
            await deleteUploadedFile(newSavedImageUrl, "batches");
        }

        console.error("PUT batches error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message: "This batch code already exists in the selected branch",
                },
                { status: 409 }
            );
        }

        return NextResponse.json(
            {
                success: false,
                message: "Failed to update batch",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
