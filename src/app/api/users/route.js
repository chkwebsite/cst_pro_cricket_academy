
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import fs from "fs/promises";
import path from "path";
import pool from "@/app/components/lib/db";
import { ensurePlayerAccess } from "@/app/components/lib/playerAccessInit.js";
import { getAuthenticatedUser, validateBranchBelongsToAcademy } from "@/app/components/lib/tenant-isolation";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import { saveUploadedFile } from "@/app/components/lib/upload-fs";
import { findDuplicateUserContact } from "@/app/components/lib/user-uniqueness";
import { notifyUserRegistration } from "@/app/components/lib/email";


// =====================================================
// GET ALL USERS
// =====================================================

export async function GET(request) {

    const connection = await pool.getConnection();

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (authUser.isPlayer) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Players cannot view users list." },
                { status: 403 }
            );
        }

        await ensurePlayerAccess(connection);

        const { searchParams } = new URL(request.url);

        const academy_id = searchParams.get("academy_id");
        const branch_id = searchParams.get("branch_id");
        const user_type = searchParams.get("user_type");
        const status = searchParams.get("status");
        const search = searchParams.get("search");


        let sql = `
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
        SELECT GROUP_CONCAT(DISTINCT r.role_name SEPARATOR ', ')
        FROM cst_user_roles ur
        JOIN cst_roles r ON r.id = ur.role_id
        WHERE ur.user_id = u.id
    ) AS role_name,
    u.status,
    u.is_deleted,
    u.last_login_at,
    u.created_at,
    u.updated_at,
    st.current_salary,
    COALESCE(
        st.date_of_joining,
        (SELECT MIN(up.start_date) FROM cst_user_programs up WHERE up.user_id = u.id AND up.is_deleted = 0 AND up.status = 1 AND up.start_date IS NOT NULL),
        (SELECT MIN(DATE(ap.created_at)) FROM cst_admission_players ap WHERE ap.user_id = u.id AND ap.is_deleted = 0),
        DATE(u.created_at)
    ) AS date_of_joining

            FROM cst_users u

            LEFT JOIN cst_academy a
                ON a.id = u.academy_id

            LEFT JOIN cst_branch b
                ON b.id = u.branch_id

            LEFT JOIN cst_staff st
                ON st.user_id = u.id AND st.is_deleted = 0

            WHERE u.is_deleted = 0
    `;

        const values = [];


        // Role-based Academy & Branch Scoping (RBAC & IDOR Protection)
        if (authUser.isBranchAdmin && authUser.branch_id) {
            sql += ` AND u.academy_id = ? AND (
                u.branch_id = ?
                OR EXISTS (
                    SELECT 1 FROM cst_user_branches ub
                    WHERE ub.user_id = u.id AND ub.branch_id = ? AND ub.status = 1
                )
            )`;
            values.push(authUser.academy_id, authUser.branch_id, authUser.branch_id);
        } else if (authUser.isAcademyAdmin && authUser.academy_id) {
            sql += " AND u.academy_id = ?";
            values.push(authUser.academy_id);
            if (branch_id) {
                sql += " AND u.branch_id = ?";
                values.push(branch_id);
            }
        } else if (!authUser.isSuperAdmin && authUser.academy_id) {
            sql += " AND u.academy_id = ?";
            values.push(authUser.academy_id);
            const allowedBranches = authUser.assignedBranchIds && authUser.assignedBranchIds.length > 0
                ? authUser.assignedBranchIds
                : (authUser.branch_id ? [authUser.branch_id] : []);
            if (branch_id && allowedBranches.includes(Number(branch_id))) {
                sql += " AND u.branch_id = ?";
                values.push(branch_id);
            } else if (allowedBranches.length > 0) {
                sql += " AND u.branch_id IN (?)";
                values.push(allowedBranches);
            } else {
                sql += " AND 1 = 0";
            }
        } else {
            if (academy_id) {
                sql += " AND u.academy_id = ?";
                values.push(academy_id);
            }
            if (branch_id) {
                sql += " AND u.branch_id = ?";
                values.push(branch_id);
            }
        }


        // =====================================================
        // USER TYPE FILTER
        // =====================================================

        if (user_type) {
            const trimmedType = user_type.trim();
            const baseType = trimmedType.replace(/\s*\([^)]*\)/g, "").trim();
            const isNumeric = /^\d+$/.test(trimmedType);
            const hasParenthesis = /\([^)]*\)/.test(trimmedType);

            if (trimmedType.toLowerCase() === "player" || baseType.toLowerCase() === "player" || trimmedType === "7") {
                sql += `
                    AND (
                        LOWER(u.user_type) = 'player'
                        OR u.user_type = '7'
                        OR LOWER(u.user_type) LIKE '%player%'
                        OR u.id IN (
                            SELECT ur.user_id
                            FROM cst_user_roles ur
                            JOIN cst_roles r ON r.id = ur.role_id
                            WHERE r.role_name = ?
                               OR LOWER(r.role_name) = LOWER(?)
                               OR LOWER(r.role_name) LIKE '%player%'
                               OR r.id = ?
                               OR r.id = 7
                        )
                    )
                `;
                values.push(trimmedType, trimmedType, isNumeric ? Number(trimmedType) : 7);
            } else if (hasParenthesis) {
                // Specific academy-scoped role like "Coach(CST)" or "Branch Admin(CST)"
                sql += `
                    AND (
                        u.id IN (
                            SELECT ur.user_id
                            FROM cst_user_roles ur
                            JOIN cst_roles r ON r.id = ur.role_id
                            WHERE r.role_name = ?
                               OR LOWER(r.role_name) = LOWER(?)
                               OR r.id = ?
                        )
                        OR LOWER(u.user_type) = LOWER(?)
                        OR u.user_type = ?
                        OR (
                            NOT EXISTS (SELECT 1 FROM cst_user_roles ur2 WHERE ur2.user_id = u.id)
                            AND (
                                LOWER(u.user_type) = LOWER(?)
                                OR u.user_type = ?
                            )
                        )
                    )
                `;
                values.push(
                    trimmedType,
                    trimmedType,
                    isNumeric ? Number(trimmedType) : -1,
                    trimmedType,
                    trimmedType,
                    baseType,
                    baseType
                );
            } else {
                // Generic role name like "Coach", "Staff", "Admin"
                sql += `
                    AND (
                        u.id IN (
                            SELECT ur.user_id
                            FROM cst_user_roles ur
                            JOIN cst_roles r ON r.id = ur.role_id
                            WHERE r.role_name = ?
                               OR LOWER(r.role_name) = LOWER(?)
                               OR LOWER(r.role_name) LIKE LOWER(?)
                               OR r.id = ?
                        )
                        OR LOWER(u.user_type) = LOWER(?)
                        OR u.user_type = ?
                        OR LOWER(u.user_type) LIKE LOWER(?)
                    )
                `;
                values.push(
                    trimmedType,
                    trimmedType,
                    `%${trimmedType}%`,
                    isNumeric ? Number(trimmedType) : -1,
                    trimmedType,
                    trimmedType,
                    `%${trimmedType}%`
                );
            }
        }


        // =====================================================
        // STATUS FILTER
        // =====================================================

        if (status !== null && status !== "") {

            sql += `
                AND u.status = ?
    `;

            values.push(status);
        }


        // =====================================================
        // SEARCH
        // =====================================================

        if (search && search.trim()) {
            const cleanSearch = search.trim();
            sql += `
                AND (
                    u.appointment_no LIKE ?
                    OR u.first_name LIKE ?
                    OR u.last_name LIKE ?
                    OR u.email LIKE ?
                    OR u.phone LIKE ?
                    OR u.user_type LIKE ?
                    OR u.id IN (
                        SELECT ur.user_id
                        FROM cst_user_roles ur
                        JOIN cst_roles r ON r.id = ur.role_id
                        WHERE r.role_name LIKE ?
                    )
                )
            `;

            const searchValue = `%${cleanSearch}%`;

            values.push(
                searchValue,
                searchValue,
                searchValue,
                searchValue,
                searchValue,
                searchValue,
                searchValue
            );
        }


        // =====================================================
        // QUERY
        // =====================================================

        sql += `
            ORDER BY u.id DESC
    `;


        const [rows] = await connection.query(
            sql,
            values
        );

        const normalizedRows = rows.map((row) => ({
            ...row,
            profile_image: row.profile_image ? normalizeUploadUrl(row.profile_image, "users") : null,
        }));

        return NextResponse.json({

            success: true,

            message: "Users fetched successfully",

            count: normalizedRows.length,

            data: normalizedRows

        });


    } catch (error) {

        console.error(
            "Get Users Error:",
            error
        );

        return NextResponse.json({

            success: false,

            message: "Failed to fetch users",

            error:
                process.env.NODE_ENV === "development"
                    ? error.message
                    : undefined

        }, {
            status: 500
        });


    } finally {

        connection.release();

    }
}


// =====================================================
// POST - CREATE USER
// =====================================================





export async function POST(request) {

    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin) {
        return NextResponse.json(
            { success: false, message: "Access denied. Administrator authorization required." },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();

    let uploadedFilePath = null;
    let transactionStarted = false;

    try {

        const formData = await request.formData();


        // =====================================================
        // FORM DATA
        // =====================================================

        const appointment_no =
            formData.get("appointment_no")
                ?.toString()
                .trim();

        let academy_id =
            formData.get("academy_id") || null;

        let branch_id =
            formData.get("branch_id") || null;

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

        const password =
            formData.get("password")
                ?.toString();

        const user_type =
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

        const errors = {};

        if (!appointment_no) {
            errors.appointment_no = "Appointment number is required.";
        }

        if (!first_name) {
            errors.first_name = "First name is required.";
        }

        if (!password) {
            errors.password = "Password is required.";
        } else if (password.length < 6) {
            errors.password = "Password must be at least 6 characters.";
        }

        if (!user_type) {
            errors.user_type = "User type is required.";
        }

        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (email && !emailRegex.test(email)) {
            errors.email = "Please enter a valid email address.";
        }

        if (phone) {
            const phoneDigits = String(phone).replace(/\D/g, "");
            if (phoneDigits.length < 10 || phoneDigits.length > 15) {
                errors.phone = "Please enter a valid phone number (10-15 digits).";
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

        // =====================================================
        // PLAYER CHECK
        // IMPORTANT:
        // FormData always gives string
        // =====================================================

        const isPlayer =
            user_type === "7" ||
            user_type.toLowerCase() === "player" ||
            user_type.toLowerCase().includes("player");


        // =====================================================
        // DUPLICATE APPOINTMENT NUMBER
        // =====================================================

        const [existingUser] =
            await connection.query(
                `
                SELECT id
                FROM cst_users
                WHERE appointment_no = ?
                LIMIT 1
                `,
                [appointment_no]
            );


        if (existingUser.length > 0) {

            return NextResponse.json(
                {
                    success: false,
                    message: "Appointment number already exists",
                    errors: { appointment_no: "A user with this appointment/admission number already exists." }
                },
                { status: 409 }
            );

        }


        // =====================================================
        // DUPLICATE EMAIL & PHONE
        // =====================================================

        const duplicateContact = await findDuplicateUserContact(connection, {
            email,
            phone,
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

        if (isPlayer) {

            // -------------------------------------------------
            // PLAYER
            // -------------------------------------------------

            let playerSql = `
                SELECT id, admission_no, user_id, branch_id
                FROM cst_admission_players
                WHERE admission_no = ?
                AND is_deleted = 0
            `;
            const playerParams = [appointment_no];
            if (branch_id) {
                playerSql += ` AND branch_id = ?`;
                playerParams.push(branch_id);
            }
            playerSql += ` LIMIT 1`;

            const [playerRows] =
                await connection.query(playerSql, playerParams);


            if (playerRows.length === 0) {

                return NextResponse.json(
                    {
                        success: false,
                        message: "Player admission not found",
                        errors: { appointment_no: "Player admission record not found for this admission number." }
                    },
                    { status: 404 }
                );

            }


            if (
                playerRows[0].user_id !== null
            ) {

                return NextResponse.json(
                    {
                        success: false,
                        message: "This player is already linked with a user",
                        errors: { appointment_no: "This player admission is already linked to another user account." }
                    },
                    { status: 409 }
                );

            }

        } else {

            // -------------------------------------------------
            // STAFF / ADMIN / OTHER USER
            // -------------------------------------------------

            let staffSql = `
                SELECT id, appointment_no, user_id, academy_id, branch_id
                FROM cst_staff
                WHERE appointment_no = ?
                AND is_deleted = 0
            `;
            const staffParams = [appointment_no];
            if (academy_id) {
                staffSql += ` AND academy_id = ?`;
                staffParams.push(academy_id);
            }
            if (branch_id) {
                staffSql += ` AND branch_id = ?`;
                staffParams.push(branch_id);
            }
            staffSql += ` LIMIT 1`;

            const [staffRows] =
                await connection.query(staffSql, staffParams);


            if (staffRows.length === 0) {

                return NextResponse.json(
                    {
                        success: false,
                        message: "Staff record not found",
                        errors: { appointment_no: "Staff record not found for this appointment number." }
                    },
                    { status: 404 }
                );

            }


            if (
                staffRows[0].user_id !== null
            ) {

                return NextResponse.json(
                    {
                        success: false,
                        message: "This staff is already linked with a user",
                        errors: { appointment_no: "This staff member is already linked to another user account." }
                    },
                    { status: 409 }
                );

            }

        }


        // =====================================================
        // PASSWORD HASH
        // =====================================================

        const hashedPassword =
            await bcrypt.hash(
                password,
                10
            );


        // =====================================================
        // IMAGE UPLOAD
        // =====================================================

        let imageName = null;


        if (
            profile_image &&
            typeof profile_image === "object" &&
            profile_image.size > 0
        ) {
            const validated = await validateUploadedFile(profile_image, {
                maxBytes: 2 * 1024 * 1024,
                label: "profile image",
            });

            if (!validated.ok) {
                return NextResponse.json(
                    {
                        success: false,
                        message: validated.message
                    },
                    { status: 400 }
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

            uploadedFilePath =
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
                diskPath: uploadedFilePath,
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
        // INSERT USER
        // =====================================================

        const [result] =
            await connection.query(
                `
                INSERT INTO cst_users
    (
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
    )
VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                    status
                ]
            );


        const userId =
            result.insertId;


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
    WHERE admission_no = ?
        AND is_deleted = 0
            `,
                    [
                        userId,
                        appointment_no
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
            // -------------------------------------------------

            await connection.query(
                `
                UPDATE cst_user_programs
                SET user_id = ?
    WHERE appointment_no = ?
        AND is_deleted = 0
            `,
                [
                    userId,
                    appointment_no
                ]
            );

        } else {

            // =================================================
            // STAFF / ADMIN / OTHER USER
            // =================================================

            // -------------------------------------------------
            // UPDATE STAFF
            // -------------------------------------------------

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


            // -------------------------------------------------
            // UPDATE USER BRANCH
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

        }


        // -------------------------------------------------
        // SYNC USER ROLE
        // -------------------------------------------------
        try {
            const trimmedUserType = String(user_type || "").trim();
            const baseUserType = trimmedUserType.replace(/\s*\([^)]*\)/g, "").trim();
            const isNum = /^\d+$/.test(trimmedUserType);
            const [matchedRoles] = await connection.query(
                `SELECT id FROM cst_roles 
                 WHERE role_name = ? 
                    OR LOWER(role_name) = LOWER(?) 
                    OR id = ? 
                    OR LOWER(role_name) LIKE LOWER(?) 
                 ORDER BY (role_name = ?) DESC, (LOWER(role_name) = LOWER(?)) DESC 
                 LIMIT 1`,
                [trimmedUserType, trimmedUserType, isNum ? Number(trimmedUserType) : -1, `%${baseUserType}%`, trimmedUserType, trimmedUserType]
            );
            if (matchedRoles.length > 0) {
                const roleId = matchedRoles[0].id;
                await connection.query(
                    `INSERT INTO cst_user_roles (user_id, role_id) VALUES (?, ?)`,
                    [userId, roleId]
                );
            }
        } catch (roleErr) {
            console.warn("Failed to sync cst_user_roles in POST /api/users:", roleErr);
        }

        // =====================================================
        // COMMIT
        // =====================================================

        await connection.commit();

        transactionStarted = false;

        const emailNotification = await notifyUserRegistration({
            email,
            name: [first_name, last_name].filter(Boolean).join(" ").trim() || appointment_no,
            phone,
            appointmentNo: appointment_no,
            roleName: user_type,
            academyId: academy_id ? Number(academy_id) : null,
            branchId: branch_id ? Number(branch_id) : null,
            status,
            userId,
        });


        // =====================================================
        // SUCCESS
        // =====================================================

        return NextResponse.json(
            {
                success: true,

                message:
                    "User created successfully",

                data: {
                    id: userId,

                    appointment_no:
                        appointment_no,

                    user_type:
                        user_type,

                    profile_image:
                        imageName
                            ? normalizeUploadUrl(imageName, "users")
                            : null
                },
                email_notification: emailNotification,
            },
            {
                status: 201
            }
        );


    } catch (error) {

        // =====================================================
        // ROLLBACK
        // =====================================================

        if (transactionStarted) {

            try {
                await connection.rollback();
            } catch { }

        }


        // =====================================================
        // DELETE UPLOADED IMAGE
        // =====================================================

        if (uploadedFilePath) {

            try {

                await fs.unlink(
                    uploadedFilePath
                );

            } catch { }

        }


        console.error(
            "Create User Error:",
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
                    "Failed to create user",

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

        connection.release();

    }

}



