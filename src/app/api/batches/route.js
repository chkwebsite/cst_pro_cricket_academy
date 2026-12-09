import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser, validateBranchBelongsToAcademy, validateProgramBelongsToAcademy } from "@/app/components/lib/tenant-isolation";
import {
    handleBatchPut,
    normalizeBatchRow,
    parseBatchRequest,
    saveValidatedBatchImage,
    validateBatchImageFile,
} from "@/app/components/lib/batches";
import { deleteUploadedFile } from "@/app/components/lib/upload-fs";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";


// GET: Fetch batches with filters
export async function GET(request) {
    let connection;

    try {
        const { searchParams } = new URL(request.url);

        const id = searchParams.get("id");
        const academy_id = searchParams.get("academy_id");
        const branch_id = searchParams.get("branch_id");
        const program_id = searchParams.get("program_id");
        const age_group_id = searchParams.get("age_group_id");
        const status = searchParams.get("status");
        const is_deleted = searchParams.get("is_deleted") ?? "0";
        const search = searchParams.get("search");

        connection = await pool.getConnection();

        let sql = `
SELECT
b.*,
    a.academy_name,
    br.branch_code,
    p.program_name,
    ag.age_group AS age_group_name,
    ag.age_group
            FROM cst_batches b
            INNER JOIN cst_academy a
                ON a.id = b.academy_id
            INNER JOIN cst_branch br
                ON br.id = b.branch_id
            INNER JOIN cst_programs p
                ON p.id = b.program_id
            INNER JOIN cst_age_groups ag
                ON ag.id = b.age_group_id
            WHERE 1 = 1
    `;

        const params = [];

        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (authUser.isPlayer) {
            // Player only sees batches they are enrolled in
            sql += ` AND b.id IN (
                SELECT bp.batch_id FROM cst_batch_players bp
                INNER JOIN cst_user_programs up ON up.id = bp.user_program_id
                WHERE up.user_id = ? AND bp.status = 'Active' AND up.is_deleted = 0
            )`;
            params.push(authUser.id);
        } else if (authUser.isCoach) {
            // Coach only sees their assigned batches
            sql += ` AND b.id IN (
                SELECT batch_id FROM cst_batch_coaches
                WHERE coach_user_id = ? AND status = 1 AND is_deleted = 0
            )`;
            params.push(authUser.id);
        } else if (authUser.isBranchAdmin && authUser.branch_id) {
            sql += " AND b.branch_id = ? AND b.academy_id = ?";
            params.push(authUser.branch_id, authUser.academy_id);
        } else if (authUser.isAcademyAdmin && authUser.academy_id) {
            sql += " AND b.academy_id = ?";
            params.push(authUser.academy_id);
            if (branch_id) {
                sql += " AND b.branch_id = ?";
                params.push(branch_id);
            }
        } else if (!authUser.isSuperAdmin && authUser.academy_id) {
            sql += " AND b.academy_id = ?";
            params.push(authUser.academy_id);
            const allowedBranches = authUser.assignedBranchIds || (authUser.branch_id ? [authUser.branch_id] : []);
            if (branch_id && allowedBranches.includes(Number(branch_id))) {
                sql += " AND b.branch_id = ?";
                params.push(branch_id);
            } else if (allowedBranches.length > 0) {
                sql += " AND b.branch_id IN (?)";
                params.push(allowedBranches);
            } else {
                sql += " AND 1 = 0";
            }
        } else {
            if (academy_id) {
                sql += " AND b.academy_id = ?";
                params.push(academy_id);
            }
            if (branch_id) {
                sql += " AND b.branch_id = ?";
                params.push(branch_id);
            }
        }

        if (program_id) {
            sql += " AND b.program_id = ?";
            params.push(program_id);
        }

        if (age_group_id) {
            sql += " AND b.age_group_id = ?";
            params.push(age_group_id);
        }

        if (status !== null && status !== "") {
            sql += " AND b.status = ?";
            params.push(status);
        }

        if (is_deleted !== "") {
            sql += " AND b.is_deleted = ?";
            params.push(is_deleted);
        }

        if (search) {
            sql += `
AND(
    b.batch_name LIKE ?
    OR b.batch_code LIKE ?
    OR p.program_name LIKE ?
    OR ag.age_group LIKE ?
    OR a.academy_name LIKE ?
    OR br.branch_code LIKE ?
                )
    `;

            const keyword = `%${search.trim()}%`;

            params.push(
                keyword,
                keyword,
                keyword,
                keyword,
                keyword,
                keyword
            );
        }

        sql += " ORDER BY b.id DESC";

        const [rows] = await connection.query(sql, params);

        return NextResponse.json({
            success: true,
            message: "Batches fetched successfully",
            total: rows.length,
            data: rows.map(normalizeBatchRow),
        });
    } catch (error) {
        console.error("GET batches error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch batches",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}


// POST: Create a new batch
export async function POST(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isCoach || authUser.isPlayer || (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin)) {
        return NextResponse.json(
            { success: false, message: "Forbidden: You are not authorized to create batches" },
            { status: 403 }
        );
    }

    let connection;
    let savedImageUrl = null;

    try {
        const parsed = await parseBatchRequest(request);
        connection = await pool.getConnection();

        if (authUser.isAcademyAdmin) {
            parsed.academy_id = authUser.academy_id;
            if (parsed.branch_id) {
                const isValid = await validateBranchBelongsToAcademy(connection, parsed.branch_id, authUser.academy_id);
                if (!isValid) {
                    return NextResponse.json({ success: false, message: "Branch does not belong to your academy" }, { status: 400 });
                }
            }
        } else if (authUser.isBranchAdmin) {
            parsed.academy_id = authUser.academy_id;
            parsed.branch_id = authUser.branch_id;
        }

        const {
            academy_id,
            branch_id,
            program_id,
            age_group_id,
            batch_name,
            batch_code,
            start_time,
            end_time,
            training_days,
            max_players = 25,
            start_date = null,
            end_date = null,
            status = 1,
            remarks = null,
            batchImageFile,
            batchImageString,
        } = parsed;

        const errors = {};
        if (!academy_id) errors.academy_id = "Please select an academy.";
        if (!branch_id) errors.branch_id = "Please select a branch.";
        if (!program_id) errors.program_id = "Please select a program.";
        if (!age_group_id) errors.age_group_id = "Please select an age group.";
        if (!batch_name?.trim()) errors.batch_name = "Please enter a batch name.";
        if (!batch_code?.trim()) errors.batch_code = "Please enter a batch code.";
        if (!start_time) errors.start_time = "Start time is required.";
        if (!end_time) errors.end_time = "End time is required.";
        if (!training_days) errors.training_days = "Please select at least one training day.";

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Please provide all required batch fields",
                    errors,
                },
                { status: 400 }
            );
        }

        const validDays = [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday",
        ];

        const days = Array.isArray(training_days)
            ? training_days
            : String(training_days).split(",");

        if (
            days.length === 0 ||
            days.some((day) => !validDays.includes(day))
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid training_days value",
                },
                { status: 400 }
            );
        }

        if (
            !Number.isInteger(Number(max_players)) ||
            Number(max_players) < 1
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

        if (start_time >= end_time) {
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
            start_date &&
            end_date &&
            end_date < start_date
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

        // Validate academy, branch, program and age group
        const [validRecords] = await connection.query(
            `
SELECT
br.id AS branch_id,
    p.id AS program_id,
        p.academy_id AS program_academy_id,
            p.branch_id AS program_branch_id,
                ag.id AS age_group_id
                FROM cst_branch br
                INNER JOIN cst_programs p
                    ON p.id = ?
    AND p.academy_id = br.academy_id
AND(p.branch_id IS NULL OR p.branch_id = br.id)
                   AND p.is_deleted = 0
                   AND p.status = 1
                INNER JOIN cst_age_groups ag
                    ON ag.id = ?
    WHERE br.id = ?
        AND br.academy_id = ?
            `,
            [
                program_id,
                age_group_id,
                branch_id,
                academy_id,
            ]
        );

        if (validRecords.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Invalid academy, branch, program or age group combination",
                },
                { status: 400 }
            );
        }

        let branchImageValue = null;
        if (validatedImage) {
            savedImageUrl = await saveValidatedBatchImage(validatedImage);
            branchImageValue = savedImageUrl;
        } else if (batchImageString) {
            branchImageValue = normalizeUploadUrl(batchImageString, "batches") || null;
        }

        const [result] = await connection.query(
            `
                INSERT INTO cst_batches(
                academy_id,
                branch_id,
                program_id,
                age_group_id,
                batch_name,
                batch_code,
                branch_image,
                start_time,
                end_time,
                training_days,
                max_players,
                start_date,
                end_date,
                status,
                remarks
            )
VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
            [
                academy_id,
                branch_id,
                program_id,
                age_group_id,
                batch_name.trim(),
                batch_code.trim(),
                branchImageValue,
                start_time,
                end_time,
                days.join(","),
                Number(max_players),
                start_date || null,
                end_date || null,
                status,
                remarks ? remarks.trim() : null,
            ]
        );

        return NextResponse.json(
            {
                success: true,
                message: "Batch created successfully",
                data: {
                    id: result.insertId,
                    academy_id,
                    branch_id,
                    program_id,
                    age_group_id,
                    batch_name: batch_name.trim(),
                    batch_code: batch_code.trim(),
                    branch_image: branchImageValue ? normalizeUploadUrl(branchImageValue, "batches") : null,
                },
            },
            { status: 201 }
        );
    } catch (error) {
        if (savedImageUrl) {
            await deleteUploadedFile(savedImageUrl, "batches");
        }
        console.error("POST batches error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "This batch code already exists in the selected branch",
                },
                { status: 409 }
            );
        }

        return NextResponse.json(
            {
                success: false,
                message: "Failed to create batch",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}


// PUT: Update an existing batch
export async function PUT(request) {
    return handleBatchPut(request);
}


// DELETE: Soft delete a batch
export async function DELETE(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isCoach || authUser.isPlayer || (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin)) {
        return NextResponse.json(
            { success: false, message: "Forbidden: You are not authorized to delete batches" },
            { status: 403 }
        );
    }

    let connection;

    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get("id");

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

        const [rows] = await connection.query(
            "SELECT id, academy_id, branch_id FROM cst_batches WHERE id = ? AND is_deleted = 0",
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Batch not found",
                },
                { status: 404 }
            );
        }

        const batch = rows[0];
        if (!authUser.isSuperAdmin) {
            if (batch.academy_id && Number(batch.academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json(
                    { success: false, message: "Access denied: Batch belongs to another academy" },
                    { status: 403 }
                );
            }
            if (authUser.isBranchAdmin && Number(batch.branch_id) !== Number(authUser.branch_id)) {
                return NextResponse.json(
                    { success: false, message: "Access denied: Batch belongs to another branch" },
                    { status: 403 }
                );
            }
        }

        const [activePlayers] = await connection.query(
            `
                SELECT COUNT(*) AS total
                FROM cst_batch_players
                WHERE batch_id = ?
    AND status = 'Active'
        `,
            [id]
        );

        if (Number(activePlayers[0].total) > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Cannot delete a batch with active players. Transfer or remove players first.",
                },
                { status: 409 }
            );
        }

        const [activeCoaches] = await connection.query(
            `
                SELECT COUNT(*) AS total
                FROM cst_batch_coaches
                WHERE batch_id = ?
    AND status = 1
                  AND is_deleted = 0
    `,
            [id]
        );

        if (Number(activeCoaches[0].total) > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Please deactivate coach assignments before deleting this batch.",
                },
                { status: 409 }
            );
        }

        await connection.query(
            `
                UPDATE cst_batches
                SET is_deleted = 1, status = 0
                WHERE id = ?
    `,
            [id]
        );

        return NextResponse.json({
            success: true,
            message: "Batch deleted successfully",
        });
    } catch (error) {
        console.error("DELETE batches error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to delete batch",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
