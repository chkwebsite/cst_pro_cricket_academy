import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import {
    normalizeBranchRow,
    parseBranchRequest,
    saveValidatedBranchImage,
    validateBranchImageFile,
    validateBranchPayload,
} from "@/app/components/lib/branches";
import { deleteUploadedFile } from "@/app/components/lib/upload-fs";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";

/* =====================================================
   GET SINGLE BRANCH
===================================================== */

export async function GET(request, { params }) {

    const connection = await pool.getConnection();

    try {

        const { id } =
            await params;


        const [rows] =
            await connection.query(
                `
                SELECT
                    b.id,
                    b.academy_id,

                    a.academy_name,
                    a.academy_code,

                    b.branch_name,
                    b.branch_code,
                    b.branch_image,
                    b.directions,
                    b.email,
                    b.phone,
                    b.address,
                    b.city,
                    b.state,
                    b.pin_code,
                    b.status,
                    b.created_at,
                    b.updated_at

                FROM cst_branch b

                INNER JOIN cst_academy a
                    ON a.id = b.academy_id

                WHERE b.id = ?
                AND b.is_deleted = 0

                LIMIT 1
                `,
                [id]
            );


        if (rows.length === 0) {

            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Branch not found",
                },
                { status: 404 }
            );
        }

        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser.isSuperAdmin) {
            if (authUser.isAcademyAdmin && Number(rows[0].academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json({ success: false, message: "Branch not found or access denied" }, { status: 403 });
            }
            if (authUser.isBranchAdmin && Number(id) !== Number(authUser.branch_id)) {
                return NextResponse.json({ success: false, message: "Access denied: You can only access your assigned branch" }, { status: 403 });
            }
            if (!authUser.isAcademyAdmin && !authUser.isBranchAdmin) {
                const allowedBranches = authUser.assignedBranchIds || (authUser.branch_id ? [authUser.branch_id] : []);
                if (!allowedBranches.includes(Number(id)) || Number(rows[0].academy_id) !== Number(authUser.academy_id)) {
                    return NextResponse.json({ success: false, message: "Access denied: Branch not authorized" }, { status: 403 });
                }
            }
        }


        return NextResponse.json({
            success: true,
            data: normalizeBranchRow(rows[0]),
        });

    } catch (error) {

        console.error(
            "GET SINGLE BRANCH ERROR:",
            error
        );

        return NextResponse.json(
            {
                success: false,
                message:
                    "Failed to fetch branch",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}


/* =====================================================
   PUT - UPDATE BRANCH
===================================================== */

export async function PUT(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin) {
        return NextResponse.json(
            { success: false, message: "Forbidden: Only Academy Admin and Super Admin can update branches" },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();
    let newSavedImageUrl = null;
    try {

        const { id } =
            await params;

        const parsed = await parseBranchRequest(request);

        if (authUser.isAcademyAdmin) {
            parsed.academy_id = authUser.academy_id;
        }

        const {
            branch_name,
            branch_code,
            directions,
            email,
            phone,
            address,
            city,
            state,
            pin_code,
            status = 1,
            branchImageFile,
            branchImageString,
            hasImageField,
            removeRequested,
        } = parsed;


        /* =========================================
           CHECK BRANCH
        ========================================= */

        const [branchRows] =
            await connection.query(
                `
                SELECT id, academy_id, branch_image
                FROM cst_branch
                WHERE id = ?
                AND is_deleted = 0
                LIMIT 1
                `,
                [id]
            );


        if (branchRows.length === 0) {

            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Branch not found",
                },
                { status: 404 }
            );
        }

        const existingBranch = branchRows[0];

        if (authUser.isAcademyAdmin && Number(existingBranch.academy_id) !== Number(authUser.academy_id)) {
            return NextResponse.json(
                { success: false, message: "Access denied: Branch belongs to another academy" },
                { status: 403 }
            );
        }


        /* =========================================
           VALIDATION
        ========================================= */

        const validation = validateBranchPayload(parsed);
        if (!validation.ok) {
            return NextResponse.json(
                {
                    success: false,
                    message: validation.message,
                    ...(validation.errors ? { errors: validation.errors } : {}),
                },
                { status: validation.status }
            );
        }

        const { academyIdNumber } = validation;

        let validatedImage = null;
        if (branchImageFile) {
            validatedImage = await validateBranchImageFile(branchImageFile);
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


        /* =========================================
           CHECK ACADEMY
        ========================================= */

        const [academyRows] =
            await connection.query(
                `
                SELECT id
                FROM cst_academy
                WHERE id = ?
                AND is_deleted = 0
                AND status = 1
                LIMIT 1
                `,
                [academyIdNumber]
            );


        if (academyRows.length === 0) {

            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Academy not found or inactive",
                },
                { status: 404 }
            );
        }


        /* =========================================
           MAX 2 BRANCHES PER ACADEMY VALIDATION
           When moving branch to a different academy
        ========================================= */

        if (Number(academyIdNumber) !== Number(existingBranch.academy_id)) {
            const [branchCountRows] = await connection.query(
                `
                SELECT COUNT(*) AS branch_count
                FROM cst_branch
                WHERE academy_id = ?
                  AND is_deleted = 0
                  AND id != ?
                `,
                [academyIdNumber, id]
            );
            if (Number(branchCountRows?.[0]?.branch_count || 0) >= 2) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Maximum 2 branches allowed per academy. Selected academy already has 2 branches.",
                        errors: {
                            academy_id: "Maximum 2 branches allowed per academy (limit 2/2 reached).",
                        },
                    },
                    { status: 400 }
                );
            }
        }


        /* =========================================
           DUPLICATE BRANCH CODE
           Exclude current branch
        ========================================= */

        const [existing] =
            await connection.query(
                `
                SELECT id
                FROM cst_branch
                WHERE academy_id = ?
                AND branch_code = ?
                AND id != ?
                LIMIT 1
                `,
                [
                    academyIdNumber,
                    branch_code.trim(),
                    id,
                ]
            );


        if (existing.length > 0) {

            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Branch code already exists for this academy",
                    errors: { branch_code: "Branch code already exists for this academy." },
                },
                { status: 409 }
            );
        }

        /* =========================================
           DUPLICATE BRANCH NAME
           Exclude current branch
        ========================================= */

        const [existingName] =
            await connection.query(
                `
                SELECT id
                FROM cst_branch
                WHERE academy_id = ?
                AND LOWER(TRIM(branch_name)) = LOWER(TRIM(?))
                AND id != ?
                LIMIT 1
                `,
                [
                    academyIdNumber,
                    branch_name.trim(),
                    id,
                ]
            );

        if (existingName.length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "A branch with this name already exists in this academy",
                    errors: { branch_name: "A branch with this name already exists in this academy." },
                },
                { status: 409 }
            );
        }


        /* =========================================
           SAVE IMAGE & UPDATE
        ========================================= */

        let finalImageValue = existingBranch.branch_image;
        let shouldDeleteOldImage = false;

        if (validatedImage) {
            newSavedImageUrl = await saveValidatedBranchImage(validatedImage);
            finalImageValue = newSavedImageUrl;
            shouldDeleteOldImage = Boolean(existingBranch.branch_image);
        } else if (removeRequested || (hasImageField && !branchImageString)) {
            finalImageValue = null;
            shouldDeleteOldImage = Boolean(existingBranch.branch_image);
        } else if (hasImageField && branchImageString) {
            finalImageValue = normalizeUploadUrl(branchImageString, "branches") || existingBranch.branch_image;
        }

        await connection.query(
            `
            UPDATE cst_branch
            SET
                academy_id = ?,
                branch_name = ?,
                branch_code = ?,
                branch_image = ?,
                directions = ?,
                email = ?,
                phone = ?,
                address = ?,
                city = ?,
                state = ?,
                pin_code = ?,
                status = ?
            WHERE id = ?
            `,
            [
                academyIdNumber,
                branch_name.trim(),
                branch_code.trim(),
                finalImageValue,
                directions !== undefined && directions !== null ? (typeof directions === "string" ? directions.trim() || null : null) : null,
                email.trim(),
                phone.trim(),
                address.trim(),
                city ? city.trim() : null,
                state ? state.trim() : null,
                pin_code ? pin_code.trim() : null,
                Number(status),
                id,
            ]
        );

        if (shouldDeleteOldImage && existingBranch.branch_image && existingBranch.branch_image !== finalImageValue) {
            await deleteUploadedFile(existingBranch.branch_image, "branches");
        }


        /* =========================================
           GET UPDATED DATA
        ========================================= */

        const [rows] =
            await connection.query(
                `
                SELECT
                    b.id,
                    b.academy_id,
                    a.academy_name,
                    a.academy_code,
                    b.branch_name,
                    b.branch_code,
                    b.branch_image,
                    b.directions,
                    b.email,
                    b.phone,
                    b.address,
                    b.city,
                    b.state,
                    b.pin_code,
                    b.status,
                    b.created_at,
                    b.updated_at

                FROM cst_branch b

                INNER JOIN cst_academy a
                    ON a.id = b.academy_id

                WHERE b.id = ?
                `,
                [id]
            );


        return NextResponse.json({
            success: true,
            message:
                "Branch updated successfully",
            data: normalizeBranchRow(rows[0]),
        });

    } catch (error) {
        if (newSavedImageUrl) {
            await deleteUploadedFile(newSavedImageUrl, "branches");
        }

        console.error(
            "UPDATE BRANCH ERROR:",
            error
        );

        if (error.code === "ER_DUP_ENTRY") {
            const isNameDup = error.message?.includes("uq_branch_name") || error.sqlMessage?.includes("uq_branch_name");
            return NextResponse.json(
                {
                    success: false,
                    message: isNameDup
                        ? "A branch with this name already exists in this academy"
                        : "Branch code already exists for this academy",
                    errors: isNameDup
                        ? { branch_name: "A branch with this name already exists in this academy." }
                        : { branch_code: "Branch code already exists for this academy." },
                },
                { status: 409 }
            );
        }

        return NextResponse.json(
            {
                success: false,
                message:
                    "Failed to update branch",
                error: error.message,
            },
            { status: 500 }
        );

    } finally {

        if (connection) {
            connection.release();
        }
    }
}


/* =====================================================
   DELETE - SOFT DELETE
===================================================== */

export async function DELETE(
    request,
    { params }
) {

    let connection = null;

    try {

        const { id } =
            await params;


        connection =
            await pool.getConnection();


        const [rows] =
            await connection.execute(
                `
                SELECT id, academy_id
                FROM cst_branch
                WHERE id = ?
                AND is_deleted = 0
                LIMIT 1
                `,
                [id]
            );


        if (rows.length === 0) {

            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Branch not found",
                },
                { status: 404 }
            );
        }

        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin and Academy Admin can delete branches" },
                { status: 403 }
            );
        }

        if (!authUser.isSuperAdmin && Number(rows[0].academy_id) !== Number(authUser.academy_id)) {
            return NextResponse.json({ success: false, message: "Access denied: Branch belongs to another academy" }, { status: 403 });
        }


        await connection.execute(
            `
            UPDATE cst_branch
            SET
                is_deleted = 1,
                status = 0
            WHERE id = ?
            `,
            [id]
        );


        return NextResponse.json({
            success: true,
            message:
                "Branch deleted successfully",
        });

    } catch (error) {

        console.error(
            "DELETE BRANCH ERROR:",
            error
        );

        return NextResponse.json(
            {
                success: false,
                message:
                    "Failed to delete branch",
                error: error.message,
            },
            { status: 500 }
        );

    } finally {

        if (connection) {
            connection.release();
        }
    }
}