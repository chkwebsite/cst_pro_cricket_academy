import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import fs from "fs/promises";
import path from "path";
import { syncOnUserProgramInsert, syncOnUserProgramUpdate } from "@/app/components/lib/playerFlowSync.js";
import { syncPlayerUserAndRole } from "@/app/components/lib/playerUserSync.js";
import { ensurePlayerAccess } from "@/app/components/lib/playerAccessInit.js";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import { deleteUploadedFile, saveUploadedFile } from "@/app/components/lib/upload-fs";
import { computeUpdatedFieldLabels, notifyPlayerAdmission } from "@/app/components/lib/email";

const uploadDir = path.join(
    process.cwd(),
    "public",
    "images",
    "uploads",
    "admission-players"
);

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

/* =========================================================
   HELPERS
========================================================= */

function toNullable(value) {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    return value;
}

function toNumberOrNull(value) {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

async function saveAadhaarFile(file) {
    if (
        !file ||
        typeof file !== "object" ||
        !file.name ||
        file.size <= 0
    ) {
        return null;
    }

    const validated = await validateUploadedFile(file, {
        allowPdf: true,
        maxBytes: MAX_FILE_SIZE,
        label: "Aadhaar card file",
    });

    if (!validated.ok) {
        throw new Error(validated.message);
    }

    await fs.mkdir(uploadDir, {
        recursive: true,
    });

    const fileName =
        `aadhaar_${Date.now()}_${Math.floor(
            Math.random() * 1000000
        )}${validated.extension}`;

    const filePath = path.join(
        uploadDir,
        fileName
    );

    const publicUrl = `/images/uploads/admission-players/${fileName}`;

    await saveUploadedFile({
        diskPath: filePath,
        publicUrl,
        buffer: validated.buffer,
        mimeType: validated.mimeType,
    });

    return {
        url: publicUrl,
        filePath,
    };
}

async function deleteFileByUrl(fileUrl) {
    await deleteUploadedFile(fileUrl, "admission-players");
}

async function validateBranchRoleProgram(
    connection,
    branch_id,
    role_id,
    program_id
) {
    /* -----------------------------
       BRANCH
    ----------------------------- */

    const [branches] = await connection.query(
        `
        SELECT id
        FROM cst_branch
        WHERE id = ?
          AND status = 1
        LIMIT 1
        `,
        [branch_id]
    );

    if (branches.length === 0) {
        throw new Error("Branch not found");
    }

    /* -----------------------------
       ROLE
    ----------------------------- */

    const [roles] = await connection.query(
        `
        SELECT id
        FROM cst_roles
        WHERE id = ?
          AND status = 1
        LIMIT 1
        `,
        [role_id]
    );

    if (roles.length === 0) {
        throw new Error("Role not found");
    }

    /* -----------------------------
       PROGRAM
       IMPORTANT:
       Program must belong to branch
    ----------------------------- */

    const [programs] = await connection.query(
        `
        SELECT id
        FROM cst_programs
        WHERE id = ?
          AND status = 1
          AND branch_id = ?
        LIMIT 1
        `,
        [program_id, branch_id]
    );

    if (programs.length === 0) {
        throw new Error(
            "Program not found for the selected branch"
        );
    }
}

async function validateUser(connection, user_id) {
    if (!user_id) {
        return;
    }

    const [users] = await connection.query(
        `
        SELECT id
        FROM cst_users
        WHERE id = ?
        LIMIT 1
        `,
        [user_id]
    );

    if (users.length === 0) {
        throw new Error("User not found");
    }
}

async function generateAdmissionNumber(connection) {
    const year = new Date().getFullYear();

    /*
     * Random admission number.
     * Database should also have UNIQUE(admission_no)
     * to completely protect against concurrent requests.
     */

    for (let attempt = 0; attempt < 20; attempt++) {
        const random = Math.floor(
            100000 + Math.random() * 900000
        );

        const admissionNo =
            `ADM-${year}-${random}`;

        const [existing] = await connection.query(
            `
            SELECT id
            FROM cst_admission_players
            WHERE admission_no = ?
            LIMIT 1
            `,
            [admissionNo]
        );

        if (existing.length === 0) {
            return admissionNo;
        }
    }

    throw new Error(
        "Unable to generate unique admission number"
    );
}

function validateRequiredFields({
    first_name,
    branch_id,
    role_id,
    program_id,
    email,
    phone,
    address,
    under_age,
    age_group_id,
    aadhaar_no,
}) {
    const errors = {};

    if (!first_name || !String(first_name).trim()) {
        errors.first_name = "First name is required";
    }

    if (!branch_id) {
        errors.branch_id = "Branch ID is required";
    }

    if (!role_id) {
        errors.role_id = "Role ID is required";
    }

    if (!program_id) {
        errors.program_id = "Program ID is required";
    }

    if (!email || !String(email).trim()) {
        errors.email = "Email is required";
    } else {
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!emailRegex.test(String(email).trim())) {
            errors.email = "Invalid email format";
        }
    }

    if (!phone || !String(phone).trim()) {
        errors.phone = "Phone number is required";
    } else {
        const phoneDigits = String(phone).replace(/\D/g, "");
        if (phoneDigits.length < 10) {
            errors.phone = "Phone number must have at least 10 digits";
        }
    }

    if (!address || !String(address).trim()) {
        errors.address = "Address is required";
    }

    if (
        under_age === null ||
        under_age === undefined ||
        under_age === "" ||
        (Number(under_age) !== 0 && Number(under_age) !== 1)
    ) {
        errors.under_age = "Under Age selection is required (Yes or No)";
    }

    if (!age_group_id || Number(age_group_id) <= 0) {
        errors.age_group_id = "Age Group is required";
    }

    if (!aadhaar_no || !String(aadhaar_no).trim()) {
        errors.aadhaar_no = "Aadhaar number is required";
    }

    return errors;
}

async function validateAgeGroup(connection, age_group_id) {
    if (!age_group_id) {
        throw new Error("Age Group is required");
    }

    const [rows] = await connection.query(
        `
        SELECT id
        FROM cst_age_groups
        WHERE id = ?
          AND (is_deleted = 0 OR is_deleted IS NULL)
        LIMIT 1
        `,
        [Number(age_group_id)]
    );

    if (rows.length === 0) {
        throw new Error("Selected age group does not exist");
    }
}

/* =========================================================
   GET ALL PLAYERS
========================================================= */

export async function GET(request) {
    const connection = await pool.getConnection();

    try {
        const { searchParams } =
            new URL(request.url);

        const branch_id =
            searchParams.get("branch_id");

        const academy_id =
            searchParams.get("academy_id");

        const role_id =
            searchParams.get("role_id");

        const status =
            searchParams.get("status");

        const under_age =
            searchParams.get("under_age");

        const search =
            searchParams.get("search");

        let sql = `
            SELECT
                p.id,
                p.user_id,
                p.admission_no,

                p.first_name,
                p.last_name,
                p.father_name,
                p.mother_name,

                p.email,
                p.phone,

                p.address,
                p.city,
                p.state,
                p.pin_code,

                p.under_age,
                p.age_group_id,
                ag.age_group,
                p.gender,

                p.aadhaar_no,
                p.aadhaar_card,

                p.playing_academy,
                p.date_of_joining,
                p.date_of_appointment,

                p.branch_id,
                b.branch_name,
                b.academy_id,
                a.academy_name,

                p.role_id,
                r.role_name,

                p.status,
                p.is_deleted,

                p.created_at,
                p.updated_at

            FROM cst_admission_players p

            INNER JOIN cst_branch b
                ON b.id = p.branch_id

            LEFT JOIN cst_academy a
                ON a.id = b.academy_id

            INNER JOIN cst_roles r
                ON r.id = p.role_id

            LEFT JOIN cst_age_groups ag
                ON ag.id = p.age_group_id

            WHERE p.is_deleted = 0
        `;

        const values = [];

        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (authUser.isPlayer) {
            sql += " AND p.user_id = ?";
            values.push(authUser.id);
        } else if (authUser.isCoach) {
            // Coach only sees players enrolled in their assigned batches
            sql += ` AND p.id IN (
                SELECT up.admission_players_id
                FROM cst_user_programs up
                JOIN cst_batch_players bp ON bp.user_program_id = up.id
                JOIN cst_batch_coaches bc ON bc.batch_id = bp.batch_id
                WHERE bc.coach_user_id = ? AND bc.status = 1 AND bc.is_deleted = 0
            )`;
            values.push(authUser.id);
        } else if (authUser.isBranchAdmin && authUser.branch_id) {
            sql += ` AND p.branch_id = ? AND b.academy_id = ? `;
            values.push(authUser.branch_id, authUser.academy_id);
        } else if (authUser.isAcademyAdmin && authUser.academy_id) {
            sql += ` AND b.academy_id = ? `;
            values.push(authUser.academy_id);
            if (branch_id) {
                sql += ` AND p.branch_id = ? `;
                values.push(branch_id);
            }
        } else if (!authUser.isSuperAdmin && authUser.academy_id) {
            sql += ` AND b.academy_id = ? `;
            values.push(authUser.academy_id);
            const allowed = authUser.assignedBranchIds && authUser.assignedBranchIds.length > 0
                ? authUser.assignedBranchIds
                : (authUser.branch_id ? [authUser.branch_id] : [-1]);
            if (branch_id) {
                if (allowed.includes(Number(branch_id))) {
                    sql += ` AND p.branch_id = ? `;
                    values.push(branch_id);
                } else {
                    sql += ` AND p.branch_id = -1 `;
                }
            } else {
                sql += ` AND p.branch_id IN (${allowed.map(() => "?").join(",")}) `;
                values.push(...allowed);
            }
        } else {
            if (academy_id) {
                const academyIdNumber = Number(academy_id);
                if (!Number.isInteger(academyIdNumber) || academyIdNumber <= 0) {
                    return NextResponse.json({ success: false, message: "Invalid academy ID" }, { status: 400 });
                }
                sql += ` AND b.academy_id = ? `;
                values.push(academyIdNumber);
            }
            if (branch_id) {
                sql += ` AND p.branch_id = ? `;
                values.push(branch_id);
            }
        }

        if (role_id) {
            sql += `
                AND p.role_id = ?
            `;

            values.push(role_id);
        }

        if (
            status !== null &&
            status !== ""
        ) {
            sql += `
                AND p.status = ?
            `;

            values.push(status);
        }

        if (
            under_age !== null &&
            under_age !== ""
        ) {
            sql += `
                AND p.under_age = ?
            `;

            values.push(under_age);
        }

        if (search) {
            sql += `
                AND (
                    p.admission_no LIKE ?
                    OR p.first_name LIKE ?
                    OR p.last_name LIKE ?
                    OR p.father_name LIKE ?
                    OR p.phone LIKE ?
                    OR p.email LIKE ?
                )
            `;

            const searchValue =
                `%${search}%`;

            values.push(
                searchValue,
                searchValue,
                searchValue,
                searchValue,
                searchValue,
                searchValue
            );
        }

        sql += `
            ORDER BY p.id DESC
        `;

        const [rows] =
            await connection.query(
                sql,
                values
            );

        const normalizedRows = rows.map((row) => ({
            ...row,
            aadhaar_card: row.aadhaar_card
                ? normalizeUploadUrl(
                      row.aadhaar_card.startsWith("/uploads/admission-players/")
                          ? `/images${row.aadhaar_card}`
                          : row.aadhaar_card,
                      "admission-players"
                  )
                : null,
        }));

        return NextResponse.json({
            success: true,
            count: normalizedRows.length,
            data: normalizedRows,
        });

    } catch (error) {
        console.error(
            "GET ADMISSION PLAYERS ERROR:",
            error
        );

        return NextResponse.json(
            {
                success: false,
                message:
                    "Failed to fetch admission players",
            },
            {
                status: 500,
            }
        );

    } finally {
        connection.release();
    }
}

/* =========================================================
   CREATE PLAYER
========================================================= */

export async function POST(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (authUser.isPlayer) {
        return NextResponse.json({ success: false, message: "Forbidden: Players cannot create admission players." }, { status: 403 });
    }

    const connection =
        await pool.getConnection();

    let uploadedFile = null;
    let committed = false;

    try {
        const formData =
            await request.formData();

        const user_id =
            toNumberOrNull(
                formData.get("user_id")
            );

        const program_id =
            toNumberOrNull(
                formData.get("program_id")
            );

        const batch_id =
            toNumberOrNull(
                formData.get("batch_id")
            );

        const first_name =
            formData.get("first_name");

        const last_name =
            formData.get("last_name");

        const father_name =
            formData.get("father_name");

        const mother_name =
            formData.get("mother_name");

        const email =
            formData.get("email");

        const phone =
            formData.get("phone");

        const address =
            formData.get("address");

        const city =
            formData.get("city");

        const state =
            formData.get("state");

        const pin_code =
            formData.get("pin_code");

        const under_age =
            toNumberOrNull(
                formData.get("under_age")
            );

        const age_group_id =
            toNumberOrNull(
                formData.get("age_group_id")
            );

        const gender =
            formData.get("gender");

        const aadhaar_no =
            formData.get("aadhaar_no");

        const playing_academy =
            formData.get("playing_academy");

        const date_of_joining =
            toNullable(
                formData.get("date_of_joining")
            );

        const date_of_appointment =
            toNullable(
                formData.get("date_of_appointment")
            );

        let branch_id =
            toNumberOrNull(
                formData.get("branch_id")
            );

        // Force/Verify tenant authorization
        if (authUser.isBranchAdmin) {
            branch_id = Number(authUser.branch_id);
        } else if (authUser.isAcademyAdmin) {
            if (branch_id) {
                const [bRows] = await connection.query(
                    "SELECT id FROM cst_branch WHERE id = ? AND academy_id = ? AND status = 1 LIMIT 1",
                    [branch_id, authUser.academy_id]
                );
                if (bRows.length === 0) {
                    return NextResponse.json({ success: false, message: "Selected branch does not belong to your academy" }, { status: 400 });
                }
            }
        } else if (!authUser.isSuperAdmin) {
            const allowed = authUser.assignedBranchIds || [Number(authUser.branch_id)];
            if (!allowed.includes(Number(branch_id))) {
                return NextResponse.json({ success: false, message: "Forbidden: Unauthorized branch" }, { status: 403 });
            }
        }

        const role_id =
            toNumberOrNull(
                formData.get("role_id")
            );



        const start_date =
            toNullable(
                formData.get("start_date") || date_of_joining || new Date().toISOString().slice(0, 10)
            );

        const end_date =
            toNullable(
                formData.get("end_date")
            );

        const status =
            toNumberOrNull(
                formData.get("status")
            ) ?? 1;

        const paid_amount =
            toNumberOrNull(
                formData.get("paid_amount") ||
                formData.get("initial_payment")
            );

        const payment_mode =
            formData.get("payment_mode") || "Cash";

        const transaction_no =
            formData.get("transaction_no") || null;

        const payment_remarks =
            formData.get("payment_remarks") || null;

        const discount_amount =
            toNumberOrNull(
                formData.get("discount_amount")
            ) || 0;

        const aadhaarFile =
            formData.get("aadhaar_card");

        /* -----------------------------
           VALIDATION
        ----------------------------- */

        const errors = validateRequiredFields({
            first_name,
            branch_id,
            role_id,
            program_id,
            email,
            phone,
            address,
            under_age,
            age_group_id,
            aadhaar_no,
        });

        if (branch_id) {
            const [branches] = await connection.query(
                `SELECT id FROM cst_branch WHERE id = ? AND status = 1 LIMIT 1`,
                [branch_id]
            );
            if (branches.length === 0) {
                errors.branch_id = "Selected branch is inactive or does not exist";
            }
        }

        if (role_id) {
            const [roles] = await connection.query(
                `SELECT id FROM cst_roles WHERE id = ? AND status = 1 LIMIT 1`,
                [role_id]
            );
            if (roles.length === 0) {
                errors.role_id = "Selected role is inactive or does not exist";
            }
        }

        if (program_id && branch_id) {
            const [programs] = await connection.query(
                `SELECT id FROM cst_programs WHERE id = ? AND status = 1 AND branch_id = ? LIMIT 1`,
                [program_id, branch_id]
            );
            if (programs.length === 0) {
                errors.program_id = "Program not found for the selected branch";
            }
        }

        if (age_group_id) {
            const [agRows] = await connection.query(
                `SELECT id FROM cst_age_groups WHERE id = ? AND (is_deleted = 0 OR is_deleted IS NULL) LIMIT 1`,
                [Number(age_group_id)]
            );
            if (agRows.length === 0) {
                errors.age_group_id = "Selected age group does not exist";
            }
        }

        if (user_id) {
            const [users] = await connection.query(
                `SELECT id FROM cst_users WHERE id = ? LIMIT 1`,
                [user_id]
            );
            if (users.length === 0) {
                errors.user_id = "User not found";
            }
        }

        if (aadhaar_no && String(aadhaar_no).trim()) {
            const [existingAadhaar] = await connection.query(
                `SELECT id FROM cst_admission_players WHERE aadhaar_no = ? AND is_deleted = 0 LIMIT 1`,
                [String(aadhaar_no).trim()]
            );
            if (existingAadhaar.length > 0) {
                errors.aadhaar_no = "A player with this Aadhaar number already exists";
            }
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

        /* -----------------------------
           UPLOAD FILE
        ----------------------------- */

        if (
            aadhaarFile &&
            typeof aadhaarFile === "object" &&
            aadhaarFile.name
        ) {
            uploadedFile =
                await saveAadhaarFile(
                    aadhaarFile
                );
        }

        /* -----------------------------
           ADMISSION NUMBER
        ----------------------------- */

        const admissionNo =
            await generateAdmissionNumber(
                connection
            );

        /* -----------------------------
           TRANSACTION
        ----------------------------- */

        await connection.beginTransaction();

        try {
            await ensurePlayerAccess(connection);

            const { userId: syncedUserId, defaultPassword: playerDefaultPassword } = await syncPlayerUserAndRole({
                connection,
                admissionNo,
                userId: user_id,
                firstName: first_name,
                lastName: last_name,
                email,
                phone,
                branchId: branch_id,
                roleId: role_id,
                status,
            });

            const [result] =
                await connection.query(
                    `
                    INSERT INTO cst_admission_players
                    (
                        user_id,
                        program_id,
                        admission_no,

                        first_name,
                        last_name,
                        father_name,
                        mother_name,

                        email,
                        phone,

                        address,
                        city,
                        state,
                        pin_code,

                        under_age,
                        age_group_id,
                        gender,

                        aadhaar_no,
                        aadhaar_card,

                        playing_academy,
                        date_of_joining,
                        date_of_appointment,

                        branch_id,
                        role_id,

                        status
                    )
                    VALUES
                    (
                        ?, ?, ?,
                        ?, ?, ?, ?,
                        ?, ?,
                        ?, ?, ?, ?,
                        ?, ?, ?,
                        ?, ?,
                        ?,
                        ?, ?,
                        ?, ?,
                        ?
                    )
                    `,
                    [
                        syncedUserId,
                        program_id,
                        admissionNo,

                        String(first_name).trim(),
                        toNullable(last_name),
                        toNullable(father_name),
                        toNullable(mother_name),

                        String(email).trim(),
                        String(phone).trim(),

                        String(address).trim(),
                        toNullable(city),
                        toNullable(state),
                        toNullable(pin_code),

                        Number(under_age),
                        Number(age_group_id),
                        toNullable(gender),

                        String(aadhaar_no).trim(),
                        uploadedFile
                            ? uploadedFile.url
                            : null,

                        toNullable(
                            playing_academy
                        ),
                        date_of_joining,
                        date_of_appointment,

                        branch_id,
                        role_id,

                        status,
                    ]
                );

            const insertedPlayerId =
                result.insertId;

            /* -----------------------------
               PROGRAM ENROLLMENT
            ----------------------------- */

            const [userProgramResult] = await connection.query(
                `
                INSERT INTO cst_user_programs
                (
                    user_id,
                    appointment_no,
                    program_id,
                    branch_id,
                    admission_players_id,
                    start_date,
                    end_date,
                    status
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `,
                [
                    syncedUserId,
                    admissionNo,
                    program_id,
                    branch_id,
                    insertedPlayerId,
                    start_date,
                    end_date,
                    status,
                ]
            );

            await connection.query(`
                INSERT INTO cst_user_branches (
                    branch_id,
                    appointment_no,
                    user_id
                ) VALUES (?, ?, ?)
                `, [Number(branch_id), admissionNo, syncedUserId]);

            // Automatically sync fee invoice, initial payment (if any), and player attendance
            try {
                await syncOnUserProgramInsert({
                    connection,
                    userProgramId: userProgramResult.insertId,
                    admissionPlayersId: insertedPlayerId,
                    programId: program_id,
                    branchId: branch_id,
                    userId: syncedUserId,
                    startDate: start_date,
                    endDate: end_date,
                    status,
                    initialPayment: paid_amount ? {
                        paid_amount,
                        payment_mode,
                        transaction_no,
                        remarks: payment_remarks,
                        discount_amount,
                    } : null,
                });
            } catch (syncErr) {
                console.error("ADMISSION PLAYER FLOW SYNC ERROR:", syncErr);
            }

            await connection.commit();
            committed = true;

            const createdRow = await (async () => {
                /* -----------------------------
                   GET CREATED PLAYER
                ----------------------------- */

                const [rows] =
                    await connection.query(
                        `
                        SELECT
                            p.id,
                            p.user_id,
                            p.admission_no,

                            p.first_name,
                            p.last_name,
                            p.father_name,
                            p.mother_name,

                            p.email,
                            p.phone,

                            p.address,
                            p.city,
                            p.state,
                            p.pin_code,

                            p.under_age,
                            p.age_group_id,
                            ag.age_group,
                            p.gender,

                            p.aadhaar_no,
                            p.aadhaar_card,

                            p.playing_academy,

                            p.branch_id,
                            b.branch_name,

                            p.role_id,
                            r.role_name,

                            p.status,
                            p.is_deleted,

                            p.created_at,
                            p.updated_at

                        FROM cst_admission_players p

                        INNER JOIN cst_branch b
                            ON b.id = p.branch_id

                        INNER JOIN cst_roles r
                            ON r.id = p.role_id

                        LEFT JOIN cst_age_groups ag
                            ON ag.id = p.age_group_id

                        WHERE p.id = ?

                        LIMIT 1
                        `,
                        [insertedPlayerId]
                    );
                return rows[0];
            })();

            const playerFullName = [first_name, last_name].filter(Boolean).join(" ").trim() || admissionNo;
            let emailNotification = null;
            try {
                emailNotification = await notifyPlayerAdmission({
                    email,
                    playerName: playerFullName,
                    guardianName: father_name || mother_name || null,
                    admissionNo,
                    academyId: authUser?.academy_id || null,
                    branchId: branch_id ? Number(branch_id) : null,
                    programId: program_id ? Number(program_id) : null,
                    batchId: batch_id ? Number(batch_id) : null,
                    ageGroupId: age_group_id ? Number(age_group_id) : null,
                    gender: gender || null,
                    phone: phone || null,
                    city: city || null,
                    state: state || null,
                    feePaid: paid_amount ? Number(paid_amount) : 0,
                    paymentMode: payment_mode,
                    transactionNo: transaction_no,
                    status,
                    userId: syncedUserId || null,
                    defaultPassword: playerDefaultPassword || null,
                    isUpdate: false,
                });
            } catch (emailErr) {
                console.error("ADMISSION PLAYER EMAIL NOTIFY ERROR:", emailErr);
            }

            return NextResponse.json(
                {
                    success: true,
                    message:
                        "Admission player created and enrolled successfully",
                    data: createdRow,
                    email_notification: emailNotification,
                },
                {
                    status: 201,
                }
            );

        } catch (transactionError) {
            await connection.rollback();
            throw transactionError;
        }

    } catch (error) {
        console.error(
            "CREATE ADMISSION PLAYER ERROR:",
            error
        );

        /* Delete uploaded file only if DB commit did not succeed */
        if (!committed && uploadedFile?.url) {
            await deleteFileByUrl(
                uploadedFile.url
            );
        }

        return NextResponse.json(
            {
                success: false,
                message:
                    error.message ||
                    "Failed to create admission player",
            },
            {
                status: 500,
            }
        );

    } finally {
        connection.release();
    }
}

/* =========================================================
   UPDATE PLAYER
   Frontend calls:
   PUT /api/admission-players/:id
========================================================= */

export async function PUT(request, context) {
    const connection =
        await pool.getConnection();

    let uploadedFile = null;
    let committed = false;

    try {
        const { id } = await context.params;

        const playerId =
            Number(id);

        if (
            !Number.isInteger(playerId) ||
            playerId <= 0
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Invalid player ID",
                },
                {
                    status: 400,
                }
            );
        }

        const formData =
            await request.formData();

        const user_id =
            toNumberOrNull(
                formData.get("user_id")
            );
        const program_id = toNumberOrNull(
            formData.get("program_id")
        );
        const batch_id = toNumberOrNull(
            formData.get("batch_id")
        );
        const first_name =
            formData.get("first_name");

        const last_name =
            formData.get("last_name");

        const father_name =
            formData.get("father_name");

        const mother_name =
            formData.get("mother_name");

        const email =
            formData.get("email");

        const phone =
            formData.get("phone");

        const address =
            formData.get("address");

        const city =
            formData.get("city");

        const state =
            formData.get("state");

        const pin_code =
            formData.get("pin_code");

        const under_age =
            toNumberOrNull(
                formData.get("under_age")
            );

        const age_group_id =
            toNumberOrNull(
                formData.get("age_group_id")
            );

        const gender =
            formData.get("gender");

        const aadhaar_no =
            formData.get("aadhaar_no");

        const playing_academy =
            formData.get("playing_academy");

        const branch_id =
            toNumberOrNull(
                formData.get("branch_id")
            );

        const role_id =
            toNumberOrNull(
                formData.get("role_id")
            );

        const date_of_joining =
            toNullable(
                formData.get("date_of_joining")
            );

        const start_date =
            toNullable(
                formData.get("start_date") || date_of_joining || new Date().toISOString().slice(0, 10)
            );

        const end_date =
            toNullable(
                formData.get("end_date")
            );

        const status =
            toNumberOrNull(
                formData.get("status")
            ) ?? 1;

        const paid_amount =
            toNumberOrNull(
                formData.get("paid_amount") ||
                formData.get("initial_payment")
            );

        const payment_mode =
            formData.get("payment_mode") || "Cash";

        const transaction_no =
            formData.get("transaction_no") || null;

        const payment_remarks =
            formData.get("payment_remarks") || null;

        const discount_amount =
            toNumberOrNull(
                formData.get("discount_amount")
            ) || 0;

        const aadhaarFile =
            formData.get("aadhaar_card");

        /* -----------------------------
           GET EXISTING PLAYER
        ----------------------------- */

        const [existingRows] =
            await connection.query(
                `
                SELECT
                    id,
                    admission_no,
                    aadhaar_card
                FROM cst_admission_players
                WHERE id = ?
                  AND is_deleted = 0
                LIMIT 1
                `,
                [playerId]
            );

        if (existingRows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Admission player not found",
                },
                {
                    status: 404,
                }
            );
        }

        const existingPlayer =
            existingRows[0];

        /* -----------------------------
           VALIDATION
        ----------------------------- */

        const errors = validateRequiredFields({
            first_name,
            branch_id,
            role_id,
            program_id,
            email,
            phone,
            address,
            under_age,
            age_group_id,
            aadhaar_no,
        });

        if (branch_id) {
            const [branches] = await connection.query(
                `SELECT id FROM cst_branch WHERE id = ? AND status = 1 LIMIT 1`,
                [branch_id]
            );
            if (branches.length === 0) {
                errors.branch_id = "Selected branch is inactive or does not exist";
            }
        }

        if (role_id) {
            const [roles] = await connection.query(
                `SELECT id FROM cst_roles WHERE id = ? AND status = 1 LIMIT 1`,
                [role_id]
            );
            if (roles.length === 0) {
                errors.role_id = "Selected role is inactive or does not exist";
            }
        }

        if (program_id && branch_id) {
            const [programs] = await connection.query(
                `SELECT id FROM cst_programs WHERE id = ? AND status = 1 AND branch_id = ? LIMIT 1`,
                [program_id, branch_id]
            );
            if (programs.length === 0) {
                errors.program_id = "Program not found for the selected branch";
            }
        }

        if (age_group_id) {
            const [agRows] = await connection.query(
                `SELECT id FROM cst_age_groups WHERE id = ? AND (is_deleted = 0 OR is_deleted IS NULL) LIMIT 1`,
                [Number(age_group_id)]
            );
            if (agRows.length === 0) {
                errors.age_group_id = "Selected age group does not exist";
            }
        }

        if (user_id) {
            const [users] = await connection.query(
                `SELECT id FROM cst_users WHERE id = ? LIMIT 1`,
                [user_id]
            );
            if (users.length === 0) {
                errors.user_id = "User not found";
            }
        }

        if (aadhaar_no && String(aadhaar_no).trim()) {
            const [existingAadhaar] = await connection.query(
                `SELECT id FROM cst_admission_players WHERE aadhaar_no = ? AND id != ? AND is_deleted = 0 LIMIT 1`,
                [String(aadhaar_no).trim(), playerId]
            );
            if (existingAadhaar.length > 0) {
                errors.aadhaar_no = "A player with this Aadhaar number already exists";
            }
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

        /* -----------------------------
           OPTIONAL NEW AADHAAR
        ----------------------------- */

        if (
            aadhaarFile &&
            typeof aadhaarFile === "object" &&
            aadhaarFile.name
        ) {
            uploadedFile =
                await saveAadhaarFile(
                    aadhaarFile
                );
        }

        await connection.beginTransaction();

        try {
            await ensurePlayerAccess(connection);

            const { userId: syncedUserId, defaultPassword: playerDefaultPassword } = await syncPlayerUserAndRole({
                connection,
                admissionPlayerId: playerId,
                admissionNo: existingPlayer.admission_no,
                userId: user_id,
                firstName: first_name,
                lastName: last_name,
                email,
                phone,
                branchId: branch_id,
                roleId: role_id,
                status,
            });

            /* -----------------------------
               UPDATE PLAYER
            ----------------------------- */

            await connection.query(
                `
                UPDATE cst_admission_players
                SET
                    user_id = ?,

                    first_name = ?,
                    last_name = ?,
                    father_name = ?,
                    mother_name = ?,

                    email = ?,
                    phone = ?,

                    address = ?,
                    city = ?,
                    state = ?,
                    pin_code = ?,

                    under_age = ?,
                    age_group_id = ?,
                    gender = ?,

                    aadhaar_no = ?,

                    aadhaar_card = ?,

                    playing_academy = ?,

                    branch_id = ?,
                    role_id = ?,

                    status = ?

                WHERE id = ?
                  AND is_deleted = 0
                `,
                [
                    syncedUserId,

                    String(first_name).trim(),
                    toNullable(last_name),
                    toNullable(father_name),
                    toNullable(mother_name),

                    String(email).trim(),
                    String(phone).trim(),

                    String(address).trim(),
                    toNullable(city),
                    toNullable(state),
                    toNullable(pin_code),

                    Number(under_age),
                    Number(age_group_id),
                    toNullable(gender),

                    String(aadhaar_no).trim(),

                    uploadedFile
                        ? uploadedFile.url
                        : existingPlayer.aadhaar_card,

                    toNullable(
                        playing_academy
                    ),

                    branch_id,
                    role_id,

                    status,

                    playerId,
                ]
            );

            /* -----------------------------
               UPDATE PROGRAM ENROLLMENT
            ----------------------------- */

            const [programRows] =
                await connection.query(
                    `
                    SELECT id
                    FROM cst_user_programs
                    WHERE admission_players_id = ?
                    LIMIT 1
                    `,
                    [playerId]
                );

            if (programRows.length > 0) {
                await connection.query(
                    `
                    UPDATE cst_user_programs
                    SET
                        user_id = ?,
                        program_id = ?,
                        branch_id = ?,
                        start_date = ?,
                        end_date = ?,
                        status = ?
                    WHERE admission_players_id = ?
                    `,
                    [
                        syncedUserId,
                        program_id,
                        branch_id,
                        start_date,
                        end_date,
                        status,
                        playerId,
                    ]
                );

                await connection.query(
                    `UPDATE cst_user_branches
                     SET branch_id = ?, user_id = COALESCE(?, user_id)
                     WHERE appointment_no = ?`,
                    [Number(branch_id), syncedUserId, existingPlayer.admission_no]
                );

                // Automatically sync updated fees and attendance
                try {
                    await syncOnUserProgramUpdate({
                        connection,
                        userProgramId: programRows[0].id,
                        admissionPlayersId: playerId,
                        programId: program_id,
                        branchId: branch_id,
                        userId: syncedUserId,
                        startDate: start_date,
                        endDate: end_date,
                        status,
                    });
                } catch (syncErr) {
                    console.error("ADMISSION PLAYER UPDATE SYNC ERROR:", syncErr);
                }
            } else {
                const [newProgResult] = await connection.query(
                    `
                    INSERT INTO cst_user_programs
                    (
                        user_id,
                        program_id,
                        branch_id,
                        admission_players_id,
                        start_date,
                        end_date,
                        status
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    `,
                    [
                        user_id,
                        program_id,
                        branch_id,
                        playerId,
                        start_date,
                        end_date,
                        status,
                    ]
                );

                try {
                    await syncOnUserProgramInsert({
                        connection,
                        userProgramId: newProgResult.insertId,
                        admissionPlayersId: playerId,
                        programId: program_id,
                        branchId: branch_id,
                        userId: user_id,
                        startDate: start_date,
                        endDate: end_date,
                        status,
                    });
                } catch (syncErr) {
                    console.error("ADMISSION PLAYER INSERT SYNC ERROR:", syncErr);
                }
            }

            await connection.commit();
            committed = true;

        } catch (transactionError) {
            await connection.rollback();
            throw transactionError;
        }

        /* -----------------------------
           DELETE OLD FILE
           ONLY AFTER SUCCESSFUL COMMIT
        ----------------------------- */

        if (
            uploadedFile &&
            existingPlayer.aadhaar_card &&
            existingPlayer.aadhaar_card !==
            uploadedFile.url
        ) {
            await deleteFileByUrl(
                existingPlayer.aadhaar_card
            );
        }

        /* -----------------------------
           GET UPDATED PLAYER
        ----------------------------- */

        const [rows] =
            await connection.query(
                `
                SELECT
                    p.id,
                    p.user_id,
                    p.admission_no,

                    p.first_name,
                    p.last_name,
                    p.father_name,
                    p.mother_name,

                    p.email,
                    p.phone,

                    p.address,
                    p.city,
                    p.state,
                    p.pin_code,

                    p.under_age,
                    p.gender,

                    p.aadhaar_no,
                    p.aadhaar_card,

                    p.playing_academy,

                    p.branch_id,
                    b.branch_name,

                    p.role_id,
                    r.role_name,

                    p.status,
                    p.is_deleted,

                    p.created_at,
                    p.updated_at

                FROM cst_admission_players p

                INNER JOIN cst_branch b
                    ON b.id = p.branch_id

                INNER JOIN cst_roles r
                    ON r.id = p.role_id

                WHERE p.id = ?

                LIMIT 1
                `,
                [playerId]
            );

        const updatedFields = computeUpdatedFieldLabels(
            existingPlayer,
            {
                first_name,
                last_name,
                father_name,
                mother_name,
                email,
                phone,
                address,
                city,
                state,
                pin_code,
                age_group_id,
                gender,
                playing_academy,
                branch_id,
                status,
            },
            {
                first_name: "First Name",
                last_name: "Last Name",
                father_name: "Father Name",
                mother_name: "Mother Name",
                email: "Email",
                phone: "Phone",
                address: "Address",
                city: "City",
                state: "State",
                pin_code: "Pin Code",
                age_group_id: "Age Group",
                gender: "Gender",
                playing_academy: "Playing Academy",
                branch_id: "Branch",
                status: "Status",
            }
        );

        const playerFullName = [first_name, last_name].filter(Boolean).join(" ").trim() || existingPlayer.admission_no;
        let emailNotification = null;
        try {
            emailNotification = await notifyPlayerAdmission({
                email,
                previousEmail: existingPlayer.email,
                playerName: playerFullName,
                guardianName: father_name || mother_name || null,
                admissionNo: existingPlayer.admission_no,
                academyId: null,
                branchId: branch_id ? Number(branch_id) : null,
                programId: program_id ? Number(program_id) : null,
                batchId: batch_id ? Number(batch_id) : null,
                ageGroupId: age_group_id ? Number(age_group_id) : null,
                gender: gender || null,
                phone: phone || null,
                city: city || null,
                state: state || null,
                feePaid: paid_amount ? Number(paid_amount) : 0,
                paymentMode: payment_mode,
                transactionNo: transaction_no,
                status,
                userId: rows[0]?.user_id || existingPlayer.user_id || null,
                isUpdate: true,
                updatedFields,
            });
        } catch (emailErr) {
            console.error("ADMISSION PLAYER UPDATE EMAIL NOTIFY ERROR:", emailErr);
        }

        return NextResponse.json(
            {
                success: true,
                message:
                    "Admission player updated successfully",
                data: rows[0],
                email_notification: emailNotification,
            },
            {
                status: 200,
            }
        );

    } catch (error) {
        console.error(
            "UPDATE ADMISSION PLAYER ERROR:",
            error
        );

        /*
         * New file was uploaded but DB update failed.
         * Remove it so we don't leave orphan files.
         */
        if (!committed && uploadedFile?.url) {
            await deleteFileByUrl(
                uploadedFile.url
            );
        }

        return NextResponse.json(
            {
                success: false,
                message:
                    error.message ||
                    "Failed to update admission player",
            },
            {
                status: 500,
            }
        );

    } finally {
        connection.release();
    }
}

/* =========================================================
   DELETE PLAYER
   Soft delete
========================================================= */

export async function DELETE(request, context) {
    const connection =
        await pool.getConnection();

    try {
        const { id } = await context.params;

        const playerId =
            Number(id);

        if (
            !Number.isInteger(playerId) ||
            playerId <= 0
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Invalid player ID",
                },
                {
                    status: 400,
                }
            );
        }

        const [result] =
            await connection.query(
                `
                UPDATE cst_admission_players
                SET
                    is_deleted = 1
                WHERE id = ?
                  AND is_deleted = 0
                `,
                [playerId]
            );

        if (result.affectedRows === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Admission player not found",
                },
                {
                    status: 404,
                }
            );
        }

        return NextResponse.json({
            success: true,
            message:
                "Admission player deleted successfully",
        });

    } catch (error) {
        console.error(
            "DELETE ADMISSION PLAYER ERROR:",
            error
        );

        return NextResponse.json(
            {
                success: false,
                message:
                    "Failed to delete admission player",
            },
            {
                status: 500,
            }
        );

    } finally {
        connection.release();
    }
}