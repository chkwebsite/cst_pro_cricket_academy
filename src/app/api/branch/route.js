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
   GET - BRANCH LIST
   Search + Filter + Sorting
===================================================== */

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);

        const academyId =
            searchParams.get("academy_id")?.trim() || "";

        const search =
            searchParams.get("search")?.trim() || "";

        const branchCode =
            searchParams.get("branch_code")?.trim() || "";

        const city =
            searchParams.get("city")?.trim() || "";

        const state =
            searchParams.get("state")?.trim() || "";

        const statusParam =
            searchParams.get("status");


        /* =========================================
           SORTING
        ========================================= */

        const allowedSortColumns = [
            "id",
            "branch_name",
            "branch_code",
            "academy_id",
            "city",
            "state",
            "status",
            "created_at",
            "updated_at",
        ];

        const requestedSort =
            searchParams.get("sortBy") || "id";

        const sortBy =
            allowedSortColumns.includes(requestedSort)
                ? requestedSort
                : "id";

        const sortOrder =
            searchParams
                .get("sortOrder")
                ?.toUpperCase() === "ASC"
                ? "ASC"
                : "DESC";


        /* =========================================
           WHERE
        ========================================= */

        let where = `
            WHERE b.is_deleted = 0
              AND a.is_deleted = 0
        `;

        const params = [];


        /* =========================================
           ACADEMY / BRANCH ROLE SCOPE FILTER
        ========================================= */

        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        const authUser = isPublicScope ? null : (await getAuthenticatedUser(request)).user;

        if (authUser && !isPublicScope) {
            if (authUser.isBranchAdmin && authUser.branch_id) {
                // Branch Admin: strictly their assigned branch
                where += ` AND b.id = ? AND b.academy_id = ? `;
                params.push(authUser.branch_id, authUser.academy_id);
            } else if (authUser.isAcademyAdmin && authUser.academy_id) {
                // Academy Admin: strictly their academy's branches
                where += ` AND b.academy_id = ? `;
                params.push(authUser.academy_id);
            } else if (!authUser.isSuperAdmin && authUser.academy_id) {
                where += ` AND b.academy_id = ? `;
                params.push(authUser.academy_id);
                const allowedBranches = authUser.assignedBranchIds && authUser.assignedBranchIds.length > 0
                    ? authUser.assignedBranchIds
                    : (authUser.branch_id ? [authUser.branch_id] : []);
                if (allowedBranches.length > 0) {
                    where += ` AND b.id IN (?) `;
                    params.push(allowedBranches);
                } else {
                    where += ` AND 1 = 0 `;
                }
            } else if (academyId && academyId !== "all") {
                const academyIdNumber = Number(academyId);
                if (!Number.isInteger(academyIdNumber) || academyIdNumber <= 0) {
                    return NextResponse.json(
                        {
                            success: false,
                            message: "Invalid academy_id",
                        },
                        { status: 400 }
                    );
                }
                where += ` AND b.academy_id = ? `;
                params.push(academyIdNumber);
            }
        } else {
            // Public website access: list active branches of active academies
            where += ` AND b.status = 1 AND a.status = 1`;
            if (academyId && academyId !== "all") {
                const academyIdNumber = Number(academyId);
                if (Number.isInteger(academyIdNumber) && academyIdNumber > 0) {
                    where += ` AND b.academy_id = ? `;
                    params.push(academyIdNumber);
                }
            }
        }


        /* =========================================
           GLOBAL SEARCH
        ========================================= */

        if (search) {

            where += `
                AND (
                    b.branch_name LIKE ?
                    OR b.branch_code LIKE ?
                    OR b.email LIKE ?
                    OR b.phone LIKE ?
                    OR b.city LIKE ?
                    OR b.state LIKE ?
                    OR a.academy_name LIKE ?
                    OR a.academy_code LIKE ?
                )
            `;

            const value = `%${search}%`;

            params.push(
                value,
                value,
                value,
                value,
                value,
                value,
                value,
                value
            );
        }


        /* =========================================
           BRANCH CODE
        ========================================= */

        if (branchCode) {

            where += `
                AND b.branch_code LIKE ?
            `;

            params.push(
                `%${branchCode}%`
            );
        }


        /* =========================================
           CITY
        ========================================= */

        if (city) {

            where += `
                AND b.city = ?
            `;

            params.push(city);
        }


        /* =========================================
           STATE
        ========================================= */

        if (state) {

            where += `
                AND b.state = ?
            `;

            params.push(state);
        }


        /* =========================================
           STATUS
        ========================================= */

        if (
            statusParam !== null &&
            statusParam !== ""
        ) {

            const status =
                Number(statusParam);

            if (
                status !== 0 &&
                status !== 1
            ) {
                return NextResponse.json(
                    {
                        success: false,
                        message:
                            "Status must be 0 or 1",
                    },
                    { status: 400 }
                );
            }

            where += `
                AND b.status = ?
            `;

            params.push(status);
        }


        /* =========================================
           FETCH BRANCHES
           Academy information included
        ========================================= */

        const [rows] =
            await pool.query(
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

                ${where}

                ORDER BY
                    b.${sortBy} ${sortOrder}
                `,
                params
            );


        return NextResponse.json({
            success: true,

            message:
                "Branches fetched successfully",

            count: rows.length,

            data: rows.map(normalizeBranchRow),

            filters: {
                academy_id:
                    academyId
                        ? Number(academyId)
                        : null,

                search,

                branch_code:
                    branchCode,

                city,

                state,

                status:
                    statusParam !== null
                        ? Number(statusParam)
                        : null,
            },

            sorting: {
                sortBy,
                sortOrder,
            },
        });

    } catch (error) {

        console.error(
            "GET BRANCH ERROR:",
            error
        );

        return NextResponse.json(
            {
                success: false,
                message:
                    "Failed to fetch branches",
                error: error.message,
            },
            { status: 500 }
        );
    }
}


/* =====================================================
   POST - CREATE BRANCH
===================================================== */

export async function POST(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin) {
        return NextResponse.json(
            { success: false, message: "Only Academy Admin and Super Admin can create branches" },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();
    let savedImageUrl = null;

    try {
        const parsed = await parseBranchRequest(request);

        // If Academy Admin, strictly enforce their own academy_id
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
        } = parsed;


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
                SELECT
                    id,
                    academy_name,
                    academy_code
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
        ========================================= */

        const [branchCountRows] = await connection.query(
            `
            SELECT COUNT(*) AS branch_count
            FROM cst_branch
            WHERE academy_id = ?
              AND is_deleted = 0
            `,
            [academyIdNumber]
        );

        const existingBranchCount = Number(branchCountRows?.[0]?.branch_count || 0);
        if (existingBranchCount >= 2) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Maximum 2 branches allowed per academy. This academy already has 2 branches.",
                    errors: {
                        academy_id: "Maximum 2 branches allowed per academy (limit 2/2 reached).",
                    },
                },
                { status: 400 }
            );
        }


        /* =========================================
           CHECK DUPLICATE BRANCH CODE
           Unique per academy
        ========================================= */

        const [existing] =
            await connection.query(
                `
                SELECT id
                FROM cst_branch
                WHERE academy_id = ?
                AND branch_code = ?
                LIMIT 1
                `,
                [
                    academyIdNumber,
                    branch_code.trim(),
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
           CHECK DUPLICATE BRANCH NAME
           Unique per academy
        ========================================= */

        const [existingName] =
            await connection.query(
                `
                SELECT id
                FROM cst_branch
                WHERE academy_id = ?
                AND LOWER(TRIM(branch_name)) = LOWER(TRIM(?))
                LIMIT 1
                `,
                [
                    academyIdNumber,
                    branch_name.trim(),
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
           SAVE IMAGE & INSERT
        ========================================= */

        let branchImageValue = null;
        if (validatedImage) {
            savedImageUrl = await saveValidatedBranchImage(validatedImage);
            branchImageValue = savedImageUrl;
        } else if (branchImageString) {
            branchImageValue = normalizeUploadUrl(branchImageString, "branches") || null;
        }

        const [result] =
            await connection.query(
                `
                INSERT INTO cst_branch (
                    academy_id,
                    branch_name,
                    branch_code,
                    branch_image,
                    directions,
                    email,
                    phone,
                    address,
                    city,
                    state,
                    pin_code,
                    status
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `,
                [
                    academyIdNumber,
                    branch_name.trim(),
                    branch_code.trim(),
                    branchImageValue,
                    directions ? directions.trim() : null,
                    email.trim(),
                    phone.trim(),
                    address.trim(),
                    city ? city.trim() : null,
                    state ? state.trim() : null,
                    pin_code ? pin_code.trim() : null,
                    Number(status),
                ]
            );


        /* =========================================
           GET CREATED BRANCH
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
                [result.insertId]
            );


        return NextResponse.json(
            {
                success: true,
                message:
                    "Branch created successfully",
                data: normalizeBranchRow(rows[0]),
            },
            { status: 201 }
        );

    } catch (error) {
        if (savedImageUrl) {
            await deleteUploadedFile(savedImageUrl, "branches");
        }

        console.error(
            "CREATE BRANCH ERROR:",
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
                    "Failed to create branch",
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