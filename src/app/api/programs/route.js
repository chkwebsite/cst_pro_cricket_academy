import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import fs from "fs/promises";
import path from "path";
import { getAuthenticatedUser, validateBranchBelongsToAcademy } from "@/app/components/lib/tenant-isolation";

const UPLOAD_DIR = path.join(process.cwd(), "public", "images", "uploads", "programs");
const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif"
];
const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2MB

async function saveProgramImage(file) {
    if (!file || typeof file !== "object" || !file.name || typeof file.arrayBuffer !== "function") {
        return null;
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
        throw new Error("Only JPG, JPEG, PNG, WEBP and GIF images are allowed");
    }

    if (file.size > MAX_FILE_SIZE) {
        throw new Error("Program image must be less than 2MB");
    }

    const extension = (path.extname(file.name) || ".jpg").toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(extension)) {
        throw new Error("Invalid program image extension");
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });

    const fileName = `program_${Date.now()}_${Math.floor(Math.random() * 1000000)}${extension}`;
    const filePath = path.join(UPLOAD_DIR, fileName);

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await fs.writeFile(filePath, buffer);

    return {
        dbPath: `/images/uploads/programs/${fileName}`,
        filePath
    };
}

// =====================================================
// GET ALL PROGRAMS
// =====================================================
export async function GET(request) {
    let connection = null;

    try {
        const { searchParams } = new URL(request.url);

        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        const authUser = isPublicScope ? null : (await getAuthenticatedUser(request)).user;

        connection = await pool.getConnection();

        const academy_id = searchParams.get("academy_id");
        const branch_id = searchParams.get("branch_id");
        const status = searchParams.get("status");

        let sql = `
            SELECT
                p.id,
                p.academy_id,
                a.academy_name,

                p.branch_id,
                b.branch_name,

                p.program_name,
                p.program_code,
                p.program_features,
                p.program_image,
                p.description,

                p.program_fee,
                p.registration_fee,
                p.daily_fee,
                p.kit_fee,

                p.status,
                p.is_deleted,

                p.created_at,
                p.updated_at

            FROM cst_programs p

            INNER JOIN cst_academy a
                ON a.id = p.academy_id

            LEFT JOIN cst_branch b
                ON b.id = p.branch_id

            WHERE p.is_deleted = 0
        `;

        const values = [];

        // Tenant Isolation
        if (authUser && !isPublicScope) {
            if (!authUser.isSuperAdmin) {
                sql += ` AND p.academy_id = ? `;
                values.push(authUser.academy_id);

                if (authUser.isBranchAdmin) {
                    sql += ` AND (p.branch_id = ? OR p.branch_id IS NULL) `;
                    values.push(authUser.branch_id);
                } else if (authUser.isPlayer) {
                    if (authUser.branch_id) {
                        sql += ` AND (p.branch_id = ? OR p.branch_id IS NULL) `;
                        values.push(authUser.branch_id);
                    }
                } else if (!authUser.isAcademyAdmin) {
                    // Staff / Coach
                    const allowedBranches = authUser.assignedBranchIds || (authUser.branch_id ? [authUser.branch_id] : []);
                    if (allowedBranches.length > 0) {
                        sql += ` AND (p.branch_id IN (?) OR p.branch_id IS NULL) `;
                        values.push(allowedBranches);
                    }
                } else {
                    // Academy Admin can view all or filter by branch
                    if (branch_id && branch_id !== "all") {
                        sql += ` AND (p.branch_id = ? OR p.branch_id IS NULL) `;
                        values.push(branch_id);
                    }
                }
            } else {
                // Super Admin
                if (academy_id && academy_id !== "all") {
                    sql += ` AND p.academy_id = ? `;
                    values.push(academy_id);
                }
                if (branch_id && branch_id !== "all") {
                    sql += ` AND (p.branch_id = ? OR p.branch_id IS NULL) `;
                    values.push(branch_id);
                }
            }
        } else {
            // Public website access or scope=all: list all academies' active programs
            if (academy_id && academy_id !== "all") {
                sql += ` AND p.academy_id = ? `;
                values.push(Number(academy_id));
            }
            if (branch_id && branch_id !== "all") {
                sql += ` AND (p.branch_id = ? OR p.branch_id IS NULL) `;
                values.push(Number(branch_id));
            }
        }

        // Status filter
        if (status !== null && status !== "" && status !== "all") {
            sql += ` AND p.status = ? `;
            values.push(status);
        } else if (!authUser || isPublicScope) {
            // For public website, show active programs by default
            sql += ` AND p.status = 1 `;
        }

        sql += ` ORDER BY p.id DESC`;

        const [rows] = await connection.query(sql, values);

        return NextResponse.json({
            success: true,
            count: rows.length,
            data: rows
        });

    } catch (error) {
        console.error("GET PROGRAMS ERROR:", error);

        return NextResponse.json({
            success: false,
            message: "Failed to fetch programs"
        }, { status: 500 });

    } finally {
        if (connection) connection.release();
    }
}


// =====================================================
// CREATE PROGRAM
// =====================================================
export async function POST(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer || (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin)) {
        return NextResponse.json(
            { success: false, message: "Forbidden: You are not authorized to create programs" },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();
    let uploadedFilePath = null;

    try {
        const contentType = request.headers.get("content-type") || "";

        let academy_id;
        let branch_id;
        let program_name;
        let program_code;
        let program_features;
        let description;
        let program_fee;
        let registration_fee;
        let daily_fee;
        let kit_fee;
        let status;
        let programImageFile = null;
        let programImageString = null;

        if (contentType.includes("multipart/form-data")) {
            const formData = await request.formData();
            academy_id = formData.get("academy_id");
            branch_id = formData.get("branch_id");
            program_name = formData.get("program_name");
            program_code = formData.get("program_code");
            program_features = formData.get("program_features");
            description = formData.get("description");
            program_fee = formData.get("program_fee");
            registration_fee = formData.get("registration_fee");
            daily_fee = formData.get("daily_fee");
            kit_fee = formData.get("kit_fee");
            status = formData.get("status");

            const img = formData.get("program_image");
            if (img && typeof img === "object" && img.size > 0) {
                programImageFile = img;
            } else if (typeof img === "string" && img.trim() && img.trim() !== "null") {
                programImageString = img.trim();
            }
        } else {
            const body = await request.json();
            academy_id = body.academy_id;
            branch_id = body.branch_id;
            program_name = body.program_name;
            program_code = body.program_code;
            program_features = body.program_features;
            description = body.description;
            program_fee = body.program_fee;
            registration_fee = body.registration_fee;
            daily_fee = body.daily_fee;
            kit_fee = body.kit_fee;
            status = body.status;

            if (typeof body.program_image === "string" && body.program_image.trim() && body.program_image.trim() !== "null") {
                programImageString = body.program_image.trim();
            }
        }

        // Force and validate tenant scoping
        if (authUser.isAcademyAdmin) {
            academy_id = authUser.academy_id;
            if (branch_id) {
                const isValid = await validateBranchBelongsToAcademy(connection, branch_id, authUser.academy_id);
                if (!isValid) {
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

        // =================================================
        // VALIDATION
        // =================================================

        if (!academy_id) {
            return NextResponse.json({
                success: false,
                message: "Academy ID is required",
                errors: { academy_id: "Please select an academy." }
            }, { status: 400 });
        }

        if (!program_name || !program_name.trim()) {
            return NextResponse.json({
                success: false,
                message: "Program name is required",
                errors: { program_name: "Program name is required." }
            }, { status: 400 });
        }

        if (program_fee === undefined || program_fee === null || String(program_fee).trim() === "") {
            return NextResponse.json({
                success: false,
                message: "Program fee is required",
                errors: { program_fee: "Program fee is required." }
            }, { status: 400 });
        }

        if (isNaN(Number(program_fee)) || Number(program_fee) < 0) {
            return NextResponse.json({
                success: false,
                message: "Program fee must be a valid non-negative number",
                errors: { program_fee: "Program fee must be a valid non-negative number." }
            }, { status: 400 });
        }


        // =================================================
        // CHECK ACADEMY
        // =================================================

        const [academy] = await connection.query(
            `
            SELECT id
            FROM cst_academy
            WHERE id = ?
                AND status = 1
                AND is_deleted = 0
            LIMIT 1
            `,
            [academy_id]
        );

        if (academy.length === 0) {
            return NextResponse.json({
                success: false,
                message: "Academy not found"
            }, { status: 404 });
        }


        // =================================================
        // CHECK BRANCH
        // =================================================

        if (branch_id) {
            const [branch] = await connection.query(
                `
                SELECT id
                FROM cst_branch
                WHERE id = ?
                    AND academy_id = ?
                    AND status = 1
                    AND is_deleted = 0
                LIMIT 1
                `,
                [
                    branch_id,
                    academy_id
                ]
            );

            if (branch.length === 0) {
                return NextResponse.json({
                    success: false,
                    message: "Branch does not belong to this academy"
                }, { status: 400 });
            }
        }


        // =================================================
        // CHECK PROGRAM CODE
        // =================================================

        if (program_code && program_code.trim()) {
            const [existingCode] = await connection.query(
                `
                SELECT id
                FROM cst_programs
                WHERE academy_id = ?
                    AND program_code = ?
                    AND is_deleted = 0
                LIMIT 1
                `,
                [
                    academy_id,
                    program_code.trim()
                ]
            );

            if (existingCode.length > 0) {
                return NextResponse.json({
                    success: false,
                    message: "Program code already exists",
                    errors: { program_code: "Program code already exists in this academy." }
                }, { status: 409 });
            }
        }

        // =================================================
        // CHECK DUPLICATE PROGRAM NAME (ACADEMY + BRANCH)
        // =================================================

        let nameCheckSql = `
            SELECT id
            FROM cst_programs
            WHERE academy_id = ?
              AND LOWER(TRIM(program_name)) = LOWER(TRIM(?))
              AND is_deleted = 0
        `;
        const nameCheckParams = [Number(academy_id), program_name.trim()];

        if (branch_id) {
            nameCheckSql += " AND branch_id = ?";
            nameCheckParams.push(Number(branch_id));
        } else {
            nameCheckSql += " AND (branch_id IS NULL OR branch_id = 0)";
        }

        nameCheckSql += " LIMIT 1";

        const [existingName] = await connection.query(nameCheckSql, nameCheckParams);

        if (existingName.length > 0) {
            return NextResponse.json({
                success: false,
                message: branch_id
                    ? "A program with this name already exists for the selected branch"
                    : "A program with this name already exists for this academy",
                errors: {
                    program_name: branch_id
                        ? "A program with this name already exists for the selected branch."
                        : "A program with this name already exists for this academy."
                }
            }, { status: 409 });
        }

        // =================================================
        // HANDLE IMAGE UPLOAD
        // =================================================

        let savedImagePath = null;

        if (programImageFile) {
            const uploadRes = await saveProgramImage(programImageFile);
            if (uploadRes) {
                savedImagePath = uploadRes.dbPath;
                uploadedFilePath = uploadRes.filePath;
            }
        } else if (programImageString) {
            savedImagePath = programImageString;
        }

        // =================================================
        // INSERT PROGRAM
        // =================================================

        const [result] = await connection.query(
            `
            INSERT INTO cst_programs
            (
                academy_id,
                branch_id,
                program_name,
                program_code,
                program_features,
                program_image,
                description,
                program_fee,
                registration_fee,
                daily_fee,
                kit_fee,
                status
            )
            VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                academy_id,
                branch_id || null,
                program_name.trim(),
                program_code ? program_code.trim() : null,
                program_features ? program_features.trim() : null,
                savedImagePath,
                description ? description.trim() : null,
                Number(program_fee),
                registration_fee !== undefined && registration_fee !== "" && registration_fee !== null ? Number(registration_fee) : 0,
                daily_fee !== undefined && daily_fee !== "" && daily_fee !== null ? Number(daily_fee) : 0,
                kit_fee !== undefined && kit_fee !== "" && kit_fee !== null ? Number(kit_fee) : 0,
                status !== undefined && status !== "" && status !== null ? Number(status) : 1
            ]
        );


        // =================================================
        // GET CREATED PROGRAM
        // =================================================

        const [rows] = await connection.query(
            `
            SELECT
                p.id,
                p.academy_id,
                a.academy_name,

                p.branch_id,
                b.branch_name,

                p.program_name,
                p.program_code,
                p.program_features,
                p.program_image,
                p.description,

                p.program_fee,
                p.registration_fee,
                p.daily_fee,
                p.kit_fee,

                p.status,
                p.is_deleted,

                p.created_at,
                p.updated_at

            FROM cst_programs p

            INNER JOIN cst_academy a
                ON a.id = p.academy_id

            LEFT JOIN cst_branch b
                ON b.id = p.branch_id

            WHERE p.id = ?
            LIMIT 1
            `,
            [result.insertId]
        );


        return NextResponse.json({
            success: true,
            message: "Program created successfully",
            data: rows[0]
        }, { status: 201 });


    } catch (error) {
        if (uploadedFilePath) {
            await fs.unlink(uploadedFilePath).catch(() => { });
        }

        console.error("CREATE PROGRAM ERROR:", error);

        if (error.code === "ER_DUP_ENTRY") {
            const isNameDup = error.message?.includes("uq_program_academy_branch_name") || error.sqlMessage?.includes("uq_program_academy_branch_name");
            return NextResponse.json(
                {
                    success: false,
                    message: isNameDup
                        ? "A program with this name already exists for the selected branch"
                        : "Program code already exists in this academy",
                    errors: isNameDup
                        ? { program_name: "A program with this name already exists for the selected branch." }
                        : { program_code: "Program code already exists in this academy." },
                },
                { status: 409 }
            );
        }

        return NextResponse.json({
            success: false,
            message: error.message || "Failed to create program"
        }, { status: 500 });

    } finally {
        if (connection) connection.release();
    }
}
