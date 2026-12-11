import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { notifyStaffRegistration } from "@/app/components/lib/email";
import { ensureStaffEmailSchema } from "@/app/components/lib/staff-schema";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function generateAppointmentNo(connection) {
    const year = new Date().getFullYear();
    const prefix = `STF-${year}-`;

    const [rows] = await connection.query(
        `SELECT appointment_no FROM cst_staff
         WHERE appointment_no LIKE ?
         ORDER BY id DESC
         LIMIT 1
         FOR UPDATE`,
        [`${prefix}%`]
    );

    let nextSeq = 1;
    if (rows.length > 0) {
        const lastSeq = Number(rows[0].appointment_no.split("-").pop());
        if (Number.isInteger(lastSeq)) nextSeq = lastSeq + 1;
    }

    return `${prefix}${String(nextSeq).padStart(4, "0")}`;
}

// =====================================================
// GET - STAFF LIST
// =====================================================
export async function GET(request) {
    const connection = await pool.getConnection();
    try {
        await ensureStaffEmailSchema(connection);
        const { searchParams } = new URL(request.url);
        const search = (searchParams.get("search") || "").trim();
        const emailFilter = (searchParams.get("email") || "").trim();
        const academyId = searchParams.get("academy_id");
        const branchId = searchParams.get("branch_id");
        const roleId = searchParams.get("role_id");
        const statusParam = searchParams.get("status");
        const pageRaw = Number(searchParams.get("page") || 1);
        const limitRaw = Number(searchParams.get("limit") || 20);
        const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
        const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 100) : 20;
        const offset = (page - 1) * limit;

        const where = ["s.is_deleted = 0"];
        const params = [];

        if (search) {
            where.push(`(s.appointment_no LIKE ? OR s.first_name LIKE ? OR s.last_name LIKE ? OR s.email LIKE ? OR u.email LIKE ? OR s.speciality LIKE ?)`);
            const q = `%${search}%`;
            params.push(q, q, q, q, q, q);
        }
        if (emailFilter) {
            where.push(`(LOWER(TRIM(s.email)) LIKE LOWER(?) OR LOWER(TRIM(u.email)) LIKE LOWER(?))`);
            params.push(`%${emailFilter}%`, `%${emailFilter}%`);
        }
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (authUser.isPlayer) {
            return NextResponse.json({ success: false, message: "Forbidden: Players cannot view staff directory" }, { status: 403 });
        }

        if (authUser.isBranchAdmin && authUser.branch_id) {
            where.push("s.branch_id = ?", "s.academy_id = ?");
            params.push(authUser.branch_id, authUser.academy_id);
        } else if (authUser.isAcademyAdmin && authUser.academy_id) {
            where.push("s.academy_id = ?");
            params.push(authUser.academy_id);
            if (branchId) {
                where.push("s.branch_id = ?");
                params.push(Number(branchId));
            }
        } else if (!authUser.isSuperAdmin && authUser.academy_id) {
            where.push("s.academy_id = ?");
            params.push(authUser.academy_id);
            const allowed = authUser.assignedBranchIds && authUser.assignedBranchIds.length > 0
                ? authUser.assignedBranchIds
                : (authUser.branch_id ? [authUser.branch_id] : [-1]);
            if (branchId) {
                if (allowed.includes(Number(branchId))) {
                    where.push("s.branch_id = ?");
                    params.push(Number(branchId));
                } else {
                    where.push("s.branch_id = -1");
                }
            } else {
                where.push(`s.branch_id IN (${allowed.map(() => "?").join(",")})`);
                params.push(...allowed);
            }
        } else {
            if (academyId) { where.push("s.academy_id = ?"); params.push(Number(academyId)); }
            if (branchId) { where.push("s.branch_id = ?"); params.push(Number(branchId)); }
        }
        if (roleId) { where.push("s.role_id = ?"); params.push(Number(roleId)); }
        if (statusParam !== null && statusParam !== "") {
            const status = Number(statusParam);
            if (!Number.isInteger(status)) {
                return NextResponse.json({ success: false, message: "Invalid status filter" }, { status: 400 });
            }
            where.push("s.status = ?");
            params.push(status);
        }

        const whereSql = `WHERE ${where.join(" AND ")}`;

        const [countRows] = await connection.query(
            `SELECT COUNT(*) AS total
             FROM cst_staff s
             LEFT JOIN cst_users u ON u.id = s.user_id AND u.is_deleted = 0
             ${whereSql}`,
            params
        );

        const [rows] = await connection.query(
            `SELECT
                s.id, s.appointment_no, s.user_id, s.role_id, r.role_name,
                s.academy_id, ac.academy_name, s.branch_id, b.branch_name,
                s.first_name, s.last_name,
                COALESCE(NULLIF(TRIM(s.email), ''), NULLIF(TRIM(u.email), '')) AS email,
                u.phone AS phone,
                s.speciality, s.experience,
                s.current_salary, s.date_of_joining, s.status, s.created_at
             FROM cst_staff s
             LEFT JOIN cst_users u ON u.id = s.user_id AND u.is_deleted = 0
             LEFT JOIN cst_roles r ON s.role_id = r.id
             LEFT JOIN cst_academy ac ON s.academy_id = ac.id
             LEFT JOIN cst_branch b ON s.branch_id = b.id
             ${whereSql}
             ORDER BY s.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const total = Number(countRows[0]?.total || 0);
        return NextResponse.json({
            success: true,
            data: rows,
            pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        });
    } catch (error) {
        console.error("STAFF GET ERROR:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch staff", error: error.message },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}

// =====================================================
// POST - CREATE STAFF
// =====================================================
export async function POST(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin) {
        return NextResponse.json({ success: false, message: "Forbidden: Insufficient permissions to create staff" }, { status: 403 });
    }

    const connection = await pool.getConnection();
    try {
        await ensureStaffEmailSchema(connection);
        const body = await request.json();
        let {
            user_id,
            role_id,
            academy_id,
            branch_id,
            first_name,
            last_name,
            email,
            father_name,
            mother_name,
            gender,
            speciality,
            experience,
            previous_academy,
            previous_academy_duration,
            qualification,
            achievement,
            last_salary,
            current_salary,
            dob,
            date_of_joining,
            date_of_appointment,
            status,
        } = body;

        const cleanEmail = email && String(email).trim() ? String(email).trim().toLowerCase() : null;

        // Force/enforce tenant isolation
        if (authUser.isBranchAdmin) {
            academy_id = authUser.academy_id;
            branch_id = authUser.branch_id;
        } else if (authUser.isAcademyAdmin) {
            academy_id = authUser.academy_id;
        }

        // ---------------- VALIDATION ----------------
        if (!first_name || !String(first_name).trim()) {
            return NextResponse.json({ success: false, message: "First name is required", errors: { first_name: "First name is required." } }, { status: 400 });
        }
        if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
            return NextResponse.json({ success: false, message: "Please enter a valid email address", errors: { email: "Please enter a valid email address." } }, { status: 400 });
        }
        if (!academy_id) {
            return NextResponse.json({ success: false, message: "Academy is required", errors: { academy_id: "Please select an academy." } }, { status: 400 });
        }
        if (!branch_id) {
            return NextResponse.json({ success: false, message: "Branch is required", errors: { branch_id: "Please select a branch." } }, { status: 400 });
        }
        if (!role_id) {
            return NextResponse.json({ success: false, message: "Role is required", errors: { role_id: "Please select a role." } }, { status: 400 });
        }
        if (!gender || !["male", "female", "other"].includes(String(gender).toLowerCase())) {
            return NextResponse.json({ success: false, message: "Please select a gender", errors: { gender: "Please select a gender." } }, { status: 400 });
        }
        if (!dob || !String(dob).trim()) {
            return NextResponse.json({ success: false, message: "Date of birth is required", errors: { dob: "Date of birth is required." } }, { status: 400 });
        }
        if (!speciality || !String(speciality).trim()) {
            return NextResponse.json({ success: false, message: "Speciality is required", errors: { speciality: "Speciality is required." } }, { status: 400 });
        }
        if (experience === undefined || experience === null || String(experience).trim() === "") {
            return NextResponse.json({ success: false, message: "Experience is required", errors: { experience: "Experience is required." } }, { status: 400 });
        }
        if (isNaN(Number(experience)) || Number(experience) < 0) {
            return NextResponse.json({ success: false, message: "Experience must be a valid non-negative number", errors: { experience: "Experience must be a valid non-negative number." } }, { status: 400 });
        }
        if (last_salary === undefined || last_salary === null || String(last_salary).trim() === "") {
            return NextResponse.json({ success: false, message: "Last salary is required", errors: { last_salary: "Last salary is required." } }, { status: 400 });
        }
        if (isNaN(Number(last_salary)) || Number(last_salary) < 0) {
            return NextResponse.json({ success: false, message: "Last salary must be a valid non-negative number", errors: { last_salary: "Last salary must be a valid non-negative number." } }, { status: 400 });
        }
        if (!date_of_joining || !String(date_of_joining).trim()) {
            return NextResponse.json({ success: false, message: "Date of joining is required", errors: { date_of_joining: "Date of joining is required." } }, { status: 400 });
        }
        if (!date_of_appointment || !String(date_of_appointment).trim()) {
            return NextResponse.json({ success: false, message: "Date of appointment is required", errors: { date_of_appointment: "Date of appointment is required." } }, { status: 400 });
        }

        await connection.beginTransaction();

        const [branchRows] = await connection.query(
            `SELECT id FROM cst_branch WHERE id = ? AND academy_id = ? LIMIT 1`,
            [branch_id, academy_id]
        );
        if (branchRows.length === 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Selected branch does not belong to the selected academy" },
                { status: 400 }
            );
        }

        const [roleRows] = await connection.query(`SELECT id, role_name FROM cst_roles WHERE id = ? LIMIT 1`, [role_id]);
        if (roleRows.length === 0) {
            await connection.rollback();
            return NextResponse.json({ success: false, message: "Selected role does not exist" }, { status: 400 });
        }
        const resolvedRoleName = String(roleRows[0].role_name || "").trim() || (Number(role_id) === 5 ? "Coach" : "Staff");

        if (cleanEmail) {
            const [dupStaff] = await connection.query(
                `SELECT id FROM cst_staff WHERE LOWER(TRIM(email)) = LOWER(?) AND is_deleted = 0 LIMIT 1`,
                [cleanEmail]
            );
            if (dupStaff.length > 0) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: "A staff member with this email already exists",
                        errors: { email: "This email address is already registered to another staff member." },
                    },
                    { status: 409 }
                );
            }

            if (!user_id) {
                const [dupUser] = await connection.query(
                    `SELECT id FROM cst_users WHERE LOWER(TRIM(email)) = LOWER(?) AND is_deleted = 0 LIMIT 1`,
                    [cleanEmail]
                );
                if (dupUser.length > 0) {
                    await connection.rollback();
                    return NextResponse.json(
                        {
                            success: false,
                            message: "This email address is already registered to an existing user",
                            errors: { email: "This email address is already in use by another account." },
                        },
                        { status: 409 }
                    );
                }
            }
        }

        if (user_id) {
            const [userRows] = await connection.query(
                `SELECT id FROM cst_users WHERE id = ? AND is_deleted = 0 LIMIT 1`,
                [user_id]
            );
            if (userRows.length === 0) {
                await connection.rollback();
                return NextResponse.json({ success: false, message: "Linked user not found" }, { status: 400 });
            }
        }
        const appointment_no = await generateAppointmentNo(connection);
        const staffStatus = status !== undefined && status !== null && status !== "" ? Number(status) : 1;

        const toNumberOrNull = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
        const toNumberOrZero = (v) => (v === undefined || v === null || v === "" ? 0 : Number(v));

        const [result] = await connection.query(
            `INSERT INTO cst_staff (
                user_id, appointment_no, role_id, academy_id, branch_id,
                first_name, last_name, email, father_name, mother_name, gender,
                speciality, experience, previous_academy, previous_academy_duration,
                qualification, achievement, last_salary, current_salary,
                dob, date_of_joining, date_of_appointment, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                user_id || null,
                appointment_no,
                role_id,
                academy_id,
                branch_id,
                String(first_name).trim(),
                last_name ? String(last_name).trim() : null,
                cleanEmail,
                father_name || null,
                mother_name || null,
                gender,
                speciality.trim(),
                Number(experience),
                previous_academy || null,
                toNumberOrNull(previous_academy_duration),
                qualification || null,
                achievement || null,
                Number(last_salary),
                toNumberOrZero(current_salary),
                dob,
                date_of_joining,
                date_of_appointment,
                staffStatus,
            ]
        );

        await connection.query(
            `INSERT INTO cst_user_branches (branch_id, appointment_no, status) VALUES (?, ?, ?)`,
            [Number(branch_id), appointment_no, staffStatus]
        );

        // Auto-provision portal user account & default password for ALL newly created staff when not already linked
        let linkedUserId = user_id ? Number(user_id) : null;
        let createdDefaultPassword = null;

        if (!linkedUserId) {
            const [existingUsers] = await connection.query(
                `SELECT id FROM cst_users WHERE appointment_no = ? LIMIT 1`,
                [appointment_no]
            );

            if (existingUsers.length > 0) {
                linkedUserId = existingUsers[0].id;
            } else {
                const defaultPassword = Number(role_id) === 5 ? "Coach@123" : "Staff@123";
                const defaultPasswordHash = await bcrypt.hash(defaultPassword, 10);
                const [newUserResult] = await connection.query(
                    `INSERT INTO cst_users (
                        appointment_no, academy_id, branch_id, first_name, last_name,
                        email, password, user_type, status, is_deleted
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
                    [
                        appointment_no,
                        academy_id,
                        branch_id,
                        String(first_name).trim(),
                        last_name ? String(last_name).trim() : null,
                        cleanEmail,
                        defaultPasswordHash,
                        Number(role_id) === 5 ? "Coach" : resolvedRoleName,
                        staffStatus,
                    ]
                );
                linkedUserId = newUserResult.insertId;
                createdDefaultPassword = defaultPassword;

                await connection.query(
                    `UPDATE cst_staff SET user_id = ? WHERE id = ?`,
                    [linkedUserId, result.insertId]
                );
            }
        }

        if (linkedUserId) {
            await connection.query(
                `UPDATE cst_user_branches SET user_id = ? WHERE appointment_no = ?`,
                [linkedUserId, appointment_no]
            );
            await connection.query(
                `INSERT IGNORE INTO cst_user_roles (user_id, role_id) VALUES (?, ?)`,
                [linkedUserId, Number(role_id)]
            );
        }

        // When role_id is 5 (Coach), automatically create/link a coach record in cst_coaches
        if (Number(role_id) === 5) {
            const coachUserId = linkedUserId;

            // Normalize specialization set
            const validSpecs = [
                "Batting",
                "Bowling",
                "Fielding",
                "Wicket Keeping",
                "Fitness",
                "All Rounder",
            ];
            let matchedSpecs = [];
            if (speciality) {
                const raw = String(speciality).toLowerCase();
                if (raw.includes("batting")) matchedSpecs.push("Batting");
                if (raw.includes("bowling")) matchedSpecs.push("Bowling");
                if (raw.includes("fielding")) matchedSpecs.push("Fielding");
                if (raw.includes("wicket") || raw.includes("keeping")) matchedSpecs.push("Wicket Keeping");
                if (raw.includes("fitness")) matchedSpecs.push("Fitness");
                if (raw.includes("all rounder") || raw.includes("all-rounder")) matchedSpecs.push("All Rounder");
            }
            if (matchedSpecs.length === 0) matchedSpecs = ["All Rounder"];

            // Normalize gender enum
            let coachGender = null;
            if (gender) {
                const g = String(gender).toLowerCase();
                if (g === "male") coachGender = "Male";
                else if (g === "female") coachGender = "Female";
                else if (g === "other") coachGender = "Other";
            }

            await connection.query(
                `INSERT INTO cst_coaches (
                    user_id, academy_id, branch_id, coach_code,
                    date_of_birth, gender, qualification, specialization,
                    experience_years, previous_academy, employment_type,
                    joining_date, salary, bio, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Full Time', ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    academy_id = VALUES(academy_id),
                    branch_id = VALUES(branch_id),
                    date_of_birth = VALUES(date_of_birth),
                    gender = VALUES(gender),
                    qualification = VALUES(qualification),
                    specialization = VALUES(specialization),
                    experience_years = VALUES(experience_years),
                    previous_academy = VALUES(previous_academy),
                    joining_date = VALUES(joining_date),
                    salary = VALUES(salary),
                    bio = VALUES(bio),
                    status = VALUES(status)`,
                [
                    coachUserId,
                    academy_id,
                    branch_id,
                    appointment_no,
                    dob || null,
                    coachGender,
                    qualification || null,
                    matchedSpecs.join(","),
                    toNumberOrZero(experience),
                    previous_academy || null,
                    date_of_joining || null,
                    toNumberOrNull(current_salary),
                    achievement || null,
                    status !== undefined && status !== null && status !== "" ? Number(status) : 1,
                ]
            );
        }

        await connection.commit();

        const emailNotification = await notifyStaffRegistration({
            userId: linkedUserId,
            appointmentNo: appointment_no,
            fallbackEmail: cleanEmail,
            name: [first_name, last_name].filter(Boolean).join(" ").trim(),
            roleId: role_id ? Number(role_id) : null,
            academyId: academy_id ? Number(academy_id) : null,
            branchId: branch_id ? Number(branch_id) : null,
            speciality: speciality ? String(speciality).trim() : null,
            qualification: qualification ? String(qualification).trim() : null,
            experience,
            joiningDate: date_of_joining || null,
            status: staffStatus,
            defaultPassword: createdDefaultPassword,
        });

        return NextResponse.json(
            {
                success: true,
                message: "Staff created successfully",
                data: {
                    id: result.insertId,
                    user_id: linkedUserId,
                    appointment_no,
                    first_name: String(first_name).trim(),
                    last_name: last_name ? String(last_name).trim() : null,
                    email: cleanEmail,
                },
                email_notification: emailNotification,
            },
            { status: 201 }
        );
    } catch (error) {
        await connection.rollback();

        if (error.code === "ER_DUP_ENTRY") {
            const msg = String(error.message || "").toLowerCase();
            if (msg.includes("email")) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "This email address is already registered",
                        errors: { email: "This email address is already in use." },
                    },
                    { status: 409 }
                );
            }
            return NextResponse.json(
                { success: false, message: "This user is already linked to another staff record" },
                { status: 409 }
            );
        }

        console.error("STAFF POST ERROR:", error);
        return NextResponse.json(
            { success: false, message: "Failed to create staff", error: error.message },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}