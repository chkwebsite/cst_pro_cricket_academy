import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import fs from "fs/promises";
import path from "path";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser, validateBranchBelongsToAcademy } from "@/app/components/lib/tenant-isolation";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import { deleteUploadedFile, saveUploadedFile } from "@/app/components/lib/upload-fs";
import { findDuplicateUserContact } from "@/app/components/lib/user-uniqueness";
import { computeUpdatedFieldLabels, notifyUserRegistration } from "@/app/components/lib/email";

// =====================================================
// GET SINGLE USER
// =====================================================

export async function GET(
    request,
    { params }
) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    let connection;

    try {
        connection = await pool.getConnection();

        const { id } = await params;

        const [rows] = await connection.query(
            `
            SELECT
                u.id,
                u.appointment_no,
                u.academy_id,
                a.academy_name,
                u.branch_id,
                b.branch_name,
                u.first_name,
                u.last_name,
                u.email,
                u.phone,
                u.profile_image,
                u.user_type,
                (
                    SELECT r.role_name
                    FROM cst_user_roles ur
                    JOIN cst_roles r ON r.id = ur.role_id
                    WHERE ur.user_id = u.id
                    ORDER BY ur.id DESC
                    LIMIT 1
                ) AS role_name,
                u.status,
                u.is_deleted,
                u.last_login_at,
                u.created_at,
                u.updated_at
            FROM cst_users u
            LEFT JOIN cst_academy a
                ON a.id = u.academy_id
            LEFT JOIN cst_branch b
                ON b.id = u.branch_id
            WHERE u.id = ?
            AND u.is_deleted = 0
            LIMIT 1
            `,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "User not found"
                },
                {
                    status: 404
                }
            );
        }

        const targetUser = rows[0];

        // Strict Tenant Isolation Check
        if (!authUser.isSuperAdmin) {
            if (authUser.isPlayer && Number(authUser.id) !== Number(targetUser.id)) {
                return NextResponse.json(
                    { success: false, message: "Access denied: You can only view your own user profile" },
                    { status: 403 }
                );
            }
            if (targetUser.academy_id && Number(targetUser.academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json(
                    { success: false, message: "Access denied: User belongs to another academy" },
                    { status: 403 }
                );
            }
            if (authUser.isBranchAdmin && Number(targetUser.branch_id) !== Number(authUser.branch_id)) {
                return NextResponse.json(
                    { success: false, message: "Access denied: User belongs to another branch" },
                    { status: 403 }
                );
            }
            if (!authUser.isAcademyAdmin && !authUser.isBranchAdmin && !authUser.isPlayer) {
                const allowedBranches = authUser.assignedBranchIds || (authUser.branch_id ? [authUser.branch_id] : []);
                if (targetUser.branch_id && !allowedBranches.includes(Number(targetUser.branch_id))) {
                    return NextResponse.json(
                        { success: false, message: "Access denied: User belongs to an unauthorized branch" },
                        { status: 403 }
                    );
                }
            }
        }

        return NextResponse.json(
            {
                success: true,
                message: "User fetched successfully",
                data: {
                    ...rows[0],
                    profile_image: rows[0].profile_image
                        ? normalizeUploadUrl(rows[0].profile_image, "users")
                        : null,
                }
            },
            {
                status: 200
            }
        );

    } catch (error) {

        console.error(
            "Get Single User Error:",
            error
        );

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch user",
                error:
                    process.env.NODE_ENV === "development"
                        ? error.message
                        : undefined
            },
            {
                status: 500
            }
        );

    } finally {

        if (connection) {
            connection.release();
        }
    }
}


// =====================================================
// PUT - UPDATE USER
// =====================================================






export async function PUT(request, { params }) {

    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    const { id } = await params;
    const userId = Number(id);

    const isSelf = Number(authUser.id) === userId;
    const isAdmin = authUser.isSuperAdmin || authUser.isAcademyAdmin || authUser.isBranchAdmin;
    if (!isSelf && !isAdmin) {
        return NextResponse.json(
            { success: false, message: "Access denied. Insufficient privileges to update this user." },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();

    let transactionStarted = false;

    // New uploaded image
    let newUploadedFilePath = null;

    // Old image path
    let oldImagePath = null;


    try {

        if (!userId || Number.isNaN(userId)) {

            return NextResponse.json(
                {
                    success: false,
                    message: "Valid user id is required"
                },
                {
                    status: 400
                }
            );

        }


        // =====================================================
        // FORM DATA
        // =====================================================

        const formData = await request.formData();


        const appointment_no =
            formData.get("appointment_no")
                ?.toString()
                .trim();


        let academy_id =
            formData.get("academy_id") || null;


        let branch_id =
            formData.get("branch_id") || null;


        const first_name =
            formData.get("first_name")
                ?.toString()
                .trim();


        const last_name =
            formData.get("last_name")
                ?.toString()
                .trim() || null;


        const email =
            formData.get("email")
                ?.toString()
                .trim() || null;


        const phone =
            formData.get("phone")
                ?.toString()
                .trim() || null;


        const passwordValue =
            formData.get("password");


        const password =
            passwordValue
                ? passwordValue.toString()
                : null;


        let user_type =
            formData.get("user_type")
                ?.toString()
                .trim();


        const status =
            formData.get("status") !== null
                ? Number(formData.get("status"))
                : 1;


        const profile_image =
            formData.get("profile_image");


        // =====================================================
        // VALIDATION
        // =====================================================

        if (!appointment_no) {

            return NextResponse.json(
                {
                    success: false,
                    message: "Appointment number is required"
                },
                {
                    status: 400
                }
            );

        }


        if (!first_name) {

            return NextResponse.json(
                {
                    success: false,
                    message: "First name is required"
                },
                {
                    status: 400
                }
            );

        }


        if (!user_type) {

            return NextResponse.json(
                {
                    success: false,
                    message: "User type is required"
                },
                {
                    status: 400
                }
            );

        }


        // =====================================================
        // PLAYER CHECK
        // FormData always returns string
        // =====================================================

        const isPlayer =
            user_type === "7" ||
            user_type.toLowerCase() === "player" ||
            user_type.toLowerCase().includes("player");


        // =====================================================
        // GET EXISTING USER
        // =====================================================

        const [existingRows] =
            await connection.query(
                `
                SELECT
                    id,
                    appointment_no,
                    academy_id,
                    branch_id,
                    first_name,
                    last_name,
                    email,
                    phone,
                    password,
                    profile_image,
                    user_type,
                    status
                FROM cst_users
                WHERE id = ?
                AND is_deleted = 0
                LIMIT 1
                `,
                [userId]
            );


        if (existingRows.length === 0) {

            return NextResponse.json(
                {
                    success: false,
                    message: "User not found"
                },
                {
                    status: 404
                }
            );

        }


        const existingUser = existingRows[0];

        // Strict Tenant Isolation Check on existing user
        if (!authUser.isSuperAdmin) {
            if (isSelf) {
                // If user updates self, prevent non-admin from changing academy_id, branch_id, or user_type
                if (!authUser.isAcademyAdmin && !authUser.isBranchAdmin) {
                    academy_id = existingUser.academy_id;
                    branch_id = existingUser.branch_id;
                    user_type = existingUser.user_type;
                }
            } else {
                if (existingUser.academy_id && Number(existingUser.academy_id) !== Number(authUser.academy_id)) {
                    return NextResponse.json(
                        { success: false, message: "Access denied: User belongs to another academy" },
                        { status: 403 }
                    );
                }
                if (authUser.isBranchAdmin && Number(existingUser.branch_id) !== Number(authUser.branch_id)) {
                    return NextResponse.json(
                        { success: false, message: "Access denied: User belongs to another branch" },
                        { status: 403 }
                    );
                }
            }

            if (authUser.isAcademyAdmin) {
                academy_id = authUser.academy_id;
                if (branch_id) {
                    const isValidBranch = await validateBranchBelongsToAcademy(connection, branch_id, authUser.academy_id);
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


        // =====================================================
        // SAVE OLD IMAGE PATH
        // =====================================================

        if (existingUser.profile_image) {

            const normalizedOldImg = existingUser.profile_image.replace(/^\/+/, "");
            oldImagePath = normalizedOldImg.includes("/")
                ? path.join(
                    process.cwd(),
                    "public",
                    normalizedOldImg.replace(/\//g, path.sep)
                )
                : path.join(
                    process.cwd(),
                    "public",
                    "images",
                    "uploads",
                    "users",
                    normalizedOldImg
                );

        }


        // =====================================================
        // DUPLICATE APPOINTMENT NUMBER
        // Exclude current user
        // =====================================================

        const [appointmentRows] =
            await connection.query(
                `
                SELECT id
                FROM cst_users
                WHERE appointment_no = ?
                AND id != ?
                AND is_deleted = 0
                LIMIT 1
                `,
                [
                    appointment_no,
                    userId
                ]
            );


        if (appointmentRows.length > 0) {

            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Appointment number already exists"
                },
                {
                    status: 409
                }
            );

        }


        // =====================================================
        // DUPLICATE EMAIL & PHONE
        // =====================================================

        const duplicateContact = await findDuplicateUserContact(connection, {
            email,
            phone,
            excludeUserId: userId,
        });
        if (duplicateContact) {
            return NextResponse.json(
                {
                    success: false,
                    message: duplicateContact.message,
                    errors: duplicateContact.errors,
                },
                { status: 409 }
            );
        }


        // =====================================================
        // CHECK RELATED RECORD
        // =====================================================

        let playerId = null;
        let hasStaffRecord = false;


        if (isPlayer) {

            // =================================================
            // PLAYER
            // =================================================

            const [playerRows] =
                await connection.query(
                    `
                    SELECT
                        id,
                        admission_no,
                        user_id
                    FROM cst_admission_players
                    WHERE admission_no = ?
                    AND is_deleted = 0
                    LIMIT 1
                    `,
                    [appointment_no]
                );


            if (playerRows.length === 0) {

                return NextResponse.json(
                    {
                        success: false,
                        message:
                            "Player admission not found"
                    },
                    {
                        status: 404
                    }
                );

            }


            playerId =
                playerRows[0].id;


            // -------------------------------------------------
            // Check another user is already linked
            // -------------------------------------------------

            if (
                playerRows[0].user_id !== null &&
                Number(playerRows[0].user_id) !== userId
            ) {

                return NextResponse.json(
                    {
                        success: false,
                        message:
                            "This player is already linked with another user"
                    },
                    {
                        status: 409
                    }
                );

            }

        } else {

            // =================================================
            // STAFF / ADMIN / OTHER
            // =================================================

            const [staffRows] =
                await connection.query(
                    `
                    SELECT
                        id,
                        appointment_no,
                        user_id
                    FROM cst_staff
                    WHERE appointment_no = ?
                    AND is_deleted = 0
                    LIMIT 1
                    `,
                    [appointment_no]
                );


            if (staffRows.length > 0) {

                hasStaffRecord = true;

                // -------------------------------------------------
                // Check another user is already linked
                // -------------------------------------------------

                if (
                    staffRows[0].user_id !== null &&
                    Number(staffRows[0].user_id) !== userId
                ) {

                    return NextResponse.json(
                        {
                            success: false,
                            message:
                                "This staff is already linked with another user"
                        },
                        {
                            status: 409
                        }
                    );

                }

            } else {

                // Academy Admins (e.g. self-registered ACAD-* accounts), Super Admins,
                // and direct admin accounts do not have a cst_staff HR row.
                const isAdminAccount =
                    /^ACAD-/i.test(appointment_no) ||
                    /admin/i.test(String(user_type || "")) ||
                    /admin/i.test(String(existingUser.user_type || ""));

                const isUnchangedAppointment =
                    String(existingUser.appointment_no || "").trim() === appointment_no;

                if (!isAdminAccount && !isUnchangedAppointment) {

                    return NextResponse.json(
                        {
                            success: false,
                            message:
                                "Staff record not found"
                        },
                        {
                            status: 404
                        }
                    );

                }

            }

        }


        // =====================================================
        // PASSWORD
        // =====================================================

        let hashedPassword =
            existingUser.password;


        if (password) {

            hashedPassword =
                await bcrypt.hash(
                    password,
                    10
                );

        }


        // =====================================================
        // IMAGE UPLOAD
        // =====================================================

        let imageName =
            existingUser.profile_image || null;


        if (
            profile_image &&
            typeof profile_image === "object" &&
            profile_image.size > 0
        ) {
            const validated = await validateUploadedFile(profile_image, {
                maxBytes: 5 * 1024 * 1024,
                label: "profile image",
            });

            if (!validated.ok) {
                return NextResponse.json(
                    {
                        success: false,
                        message: validated.message
                    },
                    {
                        status: 400
                    }
                );
            }

            // -------------------------------------------------
            // UPLOAD DIRECTORY
            // -------------------------------------------------

            const uploadDir =
                path.join(
                    process.cwd(),
                    "public",
                    "images",
                    "uploads",
                    "users"
                );


            await fs.mkdir(
                uploadDir,
                {
                    recursive: true
                }
            );


            const extension = validated.extension;

            const fileName =
                `${Date.now()}-${Math.round(
                    Math.random() * 1000000
                )}${extension}`;


            newUploadedFilePath =
                path.join(
                    uploadDir,
                    fileName
                );


            // -------------------------------------------------
            // SAVE FILE
            // -------------------------------------------------

            const bytes =
                await profile_image.arrayBuffer();


            const buffer =
                Buffer.from(bytes);


            imageName = `/images/uploads/users/${fileName}`;

            await saveUploadedFile({
                diskPath: newUploadedFilePath,
                publicUrl: imageName,
                buffer,
                mimeType: validated.mimeType,
            });

        }


        // =====================================================
        // START TRANSACTION
        // =====================================================

        await connection.beginTransaction();

        transactionStarted = true;

        const txDuplicateContact = await findDuplicateUserContact(connection, {
            email,
            phone,
            excludeUserId: userId,
            forUpdate: true,
        });
        if (txDuplicateContact) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json(
                {
                    success: false,
                    message: txDuplicateContact.message,
                    errors: txDuplicateContact.errors,
                },
                { status: 409 }
            );
        }


        // =====================================================
        // UPDATE USER
        // =====================================================

        await connection.query(
            `
            UPDATE cst_users
            SET
                appointment_no = ?,
                academy_id = ?,
                branch_id = ?,
                first_name = ?,
                last_name = ?,
                email = ?,
                phone = ?,
                password = ?,
                profile_image = ?,
                user_type = ?,
                status = ?
            WHERE id = ?
            `,
            [
                appointment_no,
                academy_id,
                branch_id,
                first_name,
                last_name,
                email,
                phone,
                hashedPassword,
                imageName,
                user_type,
                status,
                userId
            ]
        );


        // =====================================================
        // CLEAN OLD USER MAPPING
        //
        // Important when user_type is changed
        // player -> staff
        // staff -> player
        // =====================================================

        // -----------------------------------------------------
        // Remove current user from player mapping
        // -----------------------------------------------------

        await connection.query(
            `
            UPDATE cst_admission_players
            SET user_id = NULL
            WHERE user_id = ?
            `,
            [userId]
        );


        // -----------------------------------------------------
        // Remove current user from staff mapping
        // -----------------------------------------------------

        await connection.query(
            `
            UPDATE cst_staff
            SET user_id = NULL
            WHERE user_id = ?
            `,
            [userId]
        );


        // -----------------------------------------------------
        // Remove current user from programs
        // -----------------------------------------------------

        await connection.query(
            `
            UPDATE cst_user_programs
            SET user_id = NULL
            WHERE user_id = ?
            `,
            [userId]
        );


        // =====================================================
        // PLAYER
        // =====================================================

        if (isPlayer) {

            // -------------------------------------------------
            // UPDATE PLAYER
            // -------------------------------------------------

            const [playerUpdate] =
                await connection.query(
                    `
                    UPDATE cst_admission_players
                    SET user_id = ?
                    WHERE id = ?
                    AND is_deleted = 0
                    `,
                    [
                        userId,
                        playerId
                    ]
                );


            if (
                playerUpdate.affectedRows === 0
            ) {

                throw new Error(
                    "Player user mapping failed"
                );

            }


            // -------------------------------------------------
            // UPDATE USER BRANCH
            //
            // Your current POST API uses
            // appointment_no in cst_user_branches
            // -------------------------------------------------

            const [branchUpdate] =
                await connection.query(
                    `
                    UPDATE cst_user_branches
                    SET user_id = ?
                    WHERE appointment_no = ?
                    `,
                    [
                        userId,
                        appointment_no
                    ]
                );


            if (
                branchUpdate.affectedRows === 0
            ) {

                throw new Error(
                    "User branch mapping failed"
                );

            }


            // -------------------------------------------------
            // UPDATE USER PROGRAMS
            //
            // cst_user_programs uses
            // admission_players_id
            // -------------------------------------------------

            const [programUpdate] =
                await connection.query(
                    `
                    UPDATE cst_user_programs
                    SET user_id = ?
                    WHERE admission_players_id = ?
                    AND is_deleted = 0
                    `,
                    [
                        userId,
                        playerId
                    ]
                );


            // -------------------------------------------------
            // Program record may not exist
            // so don't throw error here
            // -------------------------------------------------


        } else {

            // =================================================
            // STAFF / ADMIN / OTHER USER
            // =================================================

            // -------------------------------------------------
            // UPDATE STAFF (only when a cst_staff record exists)
            // -------------------------------------------------

            if (hasStaffRecord) {

                const [staffUpdate] =
                    await connection.query(
                        `
                        UPDATE cst_staff
                        SET user_id = ?,
                            email = COALESCE(NULLIF(TRIM(email), ''), ?)
                        WHERE appointment_no = ?
                        AND is_deleted = 0
                        `,
                        [
                            userId,
                            email ? String(email).trim().toLowerCase() : null,
                            appointment_no
                        ]
                    );


                if (
                    staffUpdate.affectedRows === 0
                ) {

                    throw new Error(
                        "Staff user mapping failed"
                    );

                }

            }


            // -------------------------------------------------
            // UPDATE USER BRANCH (only when cst_user_branches rows exist)
            // -------------------------------------------------

            const [existingUserBranches] =
                await connection.query(
                    `
                    SELECT id
                    FROM cst_user_branches
                    WHERE appointment_no = ?
                    LIMIT 1
                    `,
                    [appointment_no]
                );

            if (existingUserBranches.length > 0) {

                await connection.query(
                    `
                    UPDATE cst_user_branches
                    SET user_id = ?
                    WHERE appointment_no = ?
                    `,
                    [
                        userId,
                        appointment_no
                    ]
                );

            }

        }


        // -------------------------------------------------
        // SYNC USER ROLE
        // -------------------------------------------------
        try {
            const trimmedUserType = String(user_type || "").trim();
            const baseUserType = trimmedUserType.replace(/\s*\([^)]*\)/g, "").trim();
            const isNum = /^\d+$/.test(trimmedUserType);
            const roleSql = academy_id
                ? `SELECT id FROM cst_roles
                   WHERE (academy_id = ? OR academy_id IS NULL)
                     AND (
                         role_name = ?
                         OR LOWER(role_name) = LOWER(?)
                         OR id = ?
                         OR LOWER(role_name) LIKE LOWER(?)
                     )
                   ORDER BY (role_name = ?) DESC, (LOWER(role_name) = LOWER(?)) DESC, (academy_id = ?) DESC
                   LIMIT 1`
                : `SELECT id FROM cst_roles
                   WHERE role_name = ?
                      OR LOWER(role_name) = LOWER(?)
                      OR id = ?
                      OR LOWER(role_name) LIKE LOWER(?)
                   ORDER BY (role_name = ?) DESC, (LOWER(role_name) = LOWER(?)) DESC
                   LIMIT 1`;
            const roleParams = academy_id
                ? [
                      Number(academy_id),
                      trimmedUserType,
                      trimmedUserType,
                      isNum ? Number(trimmedUserType) : -1,
                      `%${baseUserType}%`,
                      trimmedUserType,
                      trimmedUserType,
                      Number(academy_id),
                  ]
                : [
                      trimmedUserType,
                      trimmedUserType,
                      isNum ? Number(trimmedUserType) : -1,
                      `%${baseUserType}%`,
                      trimmedUserType,
                      trimmedUserType,
                  ];
            const [matchedRoles] = await connection.query(roleSql, roleParams);
            if (matchedRoles.length > 0) {
                const roleId = matchedRoles[0].id;
                await connection.query(`DELETE FROM cst_user_roles WHERE user_id = ?`, [userId]);
                await connection.query(
                    `INSERT INTO cst_user_roles (user_id, role_id) VALUES (?, ?)`,
                    [userId, roleId]
                );
            }
        } catch (roleErr) {
            console.warn("Failed to sync cst_user_roles in PUT /api/users/[id]:", roleErr);
        }

        // =====================================================
        // COMMIT
        // =====================================================

        await connection.commit();

        transactionStarted = false;


        // =====================================================
        // DELETE OLD IMAGE
        // Only after successful DB update
        // =====================================================

        if (
            newUploadedFilePath &&
            existingUser.profile_image
        ) {
            await deleteUploadedFile(existingUser.profile_image, "users");
        }

        const updatedFields = computeUpdatedFieldLabels(
            existingUser,
            {
                appointment_no,
                academy_id,
                branch_id,
                first_name,
                last_name,
                email,
                phone,
                user_type,
                status,
            },
            {
                appointment_no: "Appointment No",
                academy_id: "Academy",
                branch_id: "Branch",
                first_name: "First Name",
                last_name: "Last Name",
                email: "Email",
                phone: "Phone",
                user_type: "Role / User Type",
                status: "Status",
            },
            Boolean(password)
        );

        const emailNotification = await notifyUserRegistration({
            email,
            previousEmail: existingUser.email,
            name: [first_name, last_name].filter(Boolean).join(" ").trim() || appointment_no,
            phone,
            appointmentNo: appointment_no,
            roleName: user_type,
            academyId: academy_id ? Number(academy_id) : null,
            branchId: branch_id ? Number(branch_id) : null,
            status,
            userId: Number(userId),
            isUpdate: true,
            updatedFields,
        });


        // =====================================================
        // SUCCESS
        // =====================================================

        return NextResponse.json(
            {
                success: true,

                message:
                    "User updated successfully",

                email_notification: emailNotification,

                data: {
                    id: userId,

                    appointment_no:
                        appointment_no,

                    academy_id:
                        academy_id,

                    branch_id:
                        branch_id,

                    first_name:
                        first_name,

                    last_name:
                        last_name,

                    email:
                        email,

                    phone:
                        phone,

                    user_type:
                        user_type,

                    status:
                        status,

                    profile_image:
                        imageName
                            ? normalizeUploadUrl(imageName, "users")
                            : null
                }
            },
            {
                status: 200
            }
        );


    } catch (error) {

        // =====================================================
        // ROLLBACK
        // =====================================================

        if (transactionStarted) {

            try {

                await connection.rollback();

            } catch {}

        }


        // =====================================================
        // DELETE NEW UPLOADED IMAGE
        // =====================================================

        if (newUploadedFilePath) {

            try {

                await fs.unlink(
                    newUploadedFilePath
                );

            } catch {}

        }


        // =====================================================
        // ERROR
        // =====================================================

        console.error(
            "Update User Error:",
            error
        );

        if (error.code === "ER_DUP_ENTRY") {
            const msg = String(error.message || "");
            const isEmailDup = msg.toLowerCase().includes("email");
            const isPhoneDup = msg.toLowerCase().includes("phone");
            return NextResponse.json(
                {
                    success: false,
                    message: isEmailDup
                        ? "Email already exists"
                        : isPhoneDup
                        ? "Phone number already exists"
                        : "Duplicate user record",
                    errors: isEmailDup
                        ? { email: "A user with this email address already exists." }
                        : isPhoneDup
                        ? { phone: "A user with this phone number already exists." }
                        : undefined,
                },
                { status: 409 }
            );
        }


        return NextResponse.json(
            {
                success: false,

                message:
                    error.message ||
                    "Failed to update user",

                error:
                    process.env.NODE_ENV === "development"
                        ? error.message
                        : undefined
            },
            {
                status: 500
            }
        );


    } finally {

        // =====================================================
        // RELEASE CONNECTION
        // =====================================================

        connection.release();

    }

}

// =====================================================
// DELETE - SOFT DELETE USER
// =====================================================
export async function DELETE(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    const isAdmin = authUser.isSuperAdmin || authUser.isAcademyAdmin || authUser.isBranchAdmin;
    if (!isAdmin) {
        return NextResponse.json(
            { success: false, message: "Access denied. Administrator authorization required to delete users." },
            { status: 403 }
        );
    }

    let connection;
    try {
        const { id } = await params;
        const userId = Number(id);

        if (!userId || Number.isNaN(userId)) {
            return NextResponse.json(
                { success: false, message: "Valid user id is required" },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();

        const [rows] = await connection.query(
            `SELECT id, academy_id, branch_id FROM cst_users WHERE id = ? AND is_deleted = 0 LIMIT 1`,
            [userId]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "User not found" },
                { status: 404 }
            );
        }

        const targetUser = rows[0];

        if (!authUser.isSuperAdmin) {
            if (targetUser.academy_id && Number(targetUser.academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json(
                    { success: false, message: "Access denied: User belongs to another academy" },
                    { status: 403 }
                );
            }
            if (authUser.isBranchAdmin && Number(targetUser.branch_id) !== Number(authUser.branch_id)) {
                return NextResponse.json(
                    { success: false, message: "Access denied: User belongs to another branch" },
                    { status: 403 }
                );
            }
        }

        await connection.query(
            `UPDATE cst_users SET is_deleted = 1, status = 0, updated_at = NOW() WHERE id = ?`,
            [userId]
        );

        return NextResponse.json({
            success: true,
            message: "User deleted successfully",
        });
    } catch (error) {
        console.error("Delete User Error:", error);
        return NextResponse.json(
            { success: false, message: error.message || "Failed to delete user" },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
