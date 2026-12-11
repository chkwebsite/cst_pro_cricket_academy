import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import { computeUpdatedFieldLabels, notifyStaffRegistration } from "@/app/components/lib/email";
import { ensureStaffEmailSchema } from "@/app/components/lib/staff-schema";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// =====================================================
// GET - SINGLE STAFF
// GET /api/staff/:id
// =====================================================
export async function GET(request, { params }) {
    const authUser = await getAuthUser(request);
    if (!authUser) {
        return NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
    }

    const connection = await pool.getConnection();
    try {
        await ensureStaffEmailSchema(connection);
        const { id } = await params;

        if (!id || !/^\d+$/.test(String(id))) {
            return NextResponse.json({ success: false, message: "Valid Staff ID is required" }, { status: 400 });
        }

        const [rows] = await connection.query(
            `SELECT
                s.id, s.appointment_no, s.user_id, s.role_id, r.role_name,
                s.academy_id, ac.academy_name, s.branch_id, b.branch_name,
                s.first_name, s.last_name,
                COALESCE(NULLIF(TRIM(s.email), ''), NULLIF(TRIM(u.email), '')) AS email,
                u.phone AS phone,
                s.father_name, s.mother_name, s.gender,
                s.speciality, s.experience, s.previous_academy, s.previous_academy_duration,
                s.qualification, s.achievement, s.last_salary, s.current_salary,
                s.dob, s.date_of_joining, s.date_of_appointment, s.status,
                s.created_at, s.updated_at
             FROM cst_staff s
             LEFT JOIN cst_users u ON u.id = s.user_id AND u.is_deleted = 0
             LEFT JOIN cst_roles r ON s.role_id = r.id
             LEFT JOIN cst_academy ac ON s.academy_id = ac.id
             LEFT JOIN cst_branch b ON s.branch_id = b.id
             WHERE s.id = ? AND s.is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json({ success: false, message: "Staff not found" }, { status: 404 });
        }

        const staff = rows[0];

        // Multi-Tenant and Role Isolation
        if (authUser.isStaff && !authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin) {
            if (Number(staff.user_id) !== Number(authUser.id)) {
                return NextResponse.json({ success: false, message: "Forbidden. You can only view your own staff record." }, { status: 403 });
            }
        }
        if (authUser.isBranchAdmin && (Number(staff.branch_id) !== Number(authUser.branch_id) || (authUser.academy_id && Number(staff.academy_id) !== Number(authUser.academy_id)))) {
            return NextResponse.json({ success: false, message: "Forbidden. You cannot view staff from another branch." }, { status: 403 });
        }
        if (authUser.isAcademyAdmin && authUser.academy_id && Number(staff.academy_id) !== Number(authUser.academy_id)) {
            return NextResponse.json({ success: false, message: "Forbidden. You cannot view staff from another academy." }, { status: 403 });
        }

        return NextResponse.json({ success: true, data: staff });
    } catch (error) {
        console.error("SINGLE STAFF GET ERROR:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch staff", error: error.message },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}

// =====================================================
// PUT - UPDATE STAFF
// =====================================================
export async function PUT(request, { params }) {
    const authUser = await getAuthUser(request);
    if (!authUser) {
        return NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
    }

    if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin) {
        return NextResponse.json({ success: false, message: "Forbidden. Insufficient permissions to update staff." }, { status: 403 });
    }

    const connection = await pool.getConnection();
    try {
        await ensureStaffEmailSchema(connection);
        const { id } = await params;

        if (!id || !/^\d+$/.test(String(id))) {
            return NextResponse.json({ success: false, message: "Valid Staff ID is required" }, { status: 400 });
        }

        const body = await request.json();
        const {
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

        const [existing] = await connection.query(
            `SELECT id, user_id, appointment_no, role_id, academy_id, branch_id,
                    first_name, last_name, email, gender, speciality, experience,
                    qualification, date_of_joining, status
             FROM cst_staff
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [id]
        );
        if (existing.length === 0) {
            return NextResponse.json({ success: false, message: "Staff not found" }, { status: 404 });
        }

        // Multi-Tenant Isolation on Existing Record
        if (authUser.isBranchAdmin && (Number(existing[0].branch_id) !== Number(authUser.branch_id) || (authUser.academy_id && Number(existing[0].academy_id) !== Number(authUser.academy_id)))) {
            return NextResponse.json({ success: false, message: "Forbidden. You cannot update staff from another branch." }, { status: 403 });
        }
        if (authUser.isAcademyAdmin && authUser.academy_id && Number(existing[0].academy_id) !== Number(authUser.academy_id)) {
            return NextResponse.json({ success: false, message: "Forbidden. You cannot update staff from another academy." }, { status: 403 });
        }

        // Validate target branch and academy
        if (authUser.isBranchAdmin && Number(branch_id) !== Number(authUser.branch_id)) {
            return NextResponse.json({ success: false, message: "Forbidden. You cannot assign staff to another branch." }, { status: 403 });
        }
        if (authUser.isAcademyAdmin && authUser.academy_id && Number(academy_id) !== Number(authUser.academy_id)) {
            return NextResponse.json({ success: false, message: "Forbidden. You cannot assign staff to another academy." }, { status: 403 });
        }

        await connection.beginTransaction();

        // Check if branch belongs to academy
        const [branchRows] = await connection.query(
            `SELECT id FROM cst_branch WHERE id = ? AND academy_id = ? LIMIT 1`,
            [branch_id, academy_id]
        );
        if (branchRows.length === 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Branch does not belong to the selected academy" },
                { status: 400 }
            );
        }

        const [roleRows] = await connection.query(
            `SELECT id, role_name FROM cst_roles WHERE id = ? AND status = 1 LIMIT 1`,
            [role_id]
        );
        if (roleRows.length === 0) {
            await connection.rollback();
            return NextResponse.json({ success: false, message: "Invalid or inactive role" }, { status: 400 });
        }

        if (cleanEmail) {
            const [dupStaff] = await connection.query(
                `SELECT id FROM cst_staff WHERE LOWER(TRIM(email)) = LOWER(?) AND id <> ? AND is_deleted = 0 LIMIT 1`,
                [cleanEmail, id]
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

            const linkedUid = existing[0].user_id ? Number(existing[0].user_id) : -1;
            const [dupUser] = await connection.query(
                `SELECT id FROM cst_users WHERE LOWER(TRIM(email)) = LOWER(?) AND id <> ? AND is_deleted = 0 LIMIT 1`,
                [cleanEmail, linkedUid]
            );
            if (dupUser.length > 0) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: "This email address is already used by another user account",
                        errors: { email: "This email address is already in use." },
                    },
                    { status: 409 }
                );
            }
        }

        const staffStatus = status !== undefined ? Number(status) : 1;

        await connection.query(
            `UPDATE cst_staff
             SET role_id = ?,
                 academy_id = ?,
                 branch_id = ?,
                 first_name = ?,
                 last_name = ?,
                 email = ?,
                 father_name = ?,
                 mother_name = ?,
                 gender = ?,
                 speciality = ?,
                 experience = ?,
                 previous_academy = ?,
                 previous_academy_duration = ?,
                 qualification = ?,
                 achievement = ?,
                 last_salary = ?,
                 current_salary = ?,
                 dob = ?,
                 date_of_joining = ?,
                 date_of_appointment = ?,
                 status = ?,
                 updated_at = NOW()
             WHERE id = ?`,
            [
                role_id,
                academy_id,
                branch_id,
                first_name.trim(),
                last_name ? last_name.trim() : null,
                cleanEmail,
                father_name ? father_name.trim() : null,
                mother_name ? mother_name.trim() : null,
                gender,
                speciality.trim(),
                Number(experience),
                previous_academy ? previous_academy.trim() : null,
                previous_academy_duration ? previous_academy_duration.trim() : null,
                qualification ? qualification.trim() : null,
                achievement ? achievement.trim() : null,
                Number(last_salary),
                current_salary !== undefined && current_salary !== "" ? Number(current_salary) : null,
                dob,
                date_of_joining,
                date_of_appointment,
                staffStatus,
                id,
            ]
        );

        // Keep linked cst_users email, profile, and role synchronized
        if (existing[0].user_id) {
            await connection.query(
                `UPDATE cst_users
                 SET first_name = ?,
                     last_name = ?,
                     email = COALESCE(?, email),
                     academy_id = ?,
                     branch_id = ?,
                     status = ?,
                     updated_at = NOW()
                 WHERE id = ? AND is_deleted = 0`,
                [
                    first_name.trim(),
                    last_name ? last_name.trim() : null,
                    cleanEmail,
                    academy_id,
                    branch_id,
                    staffStatus,
                    existing[0].user_id,
                ]
            );
            await connection.query(
                `UPDATE cst_user_branches SET branch_id = ?, status = ? WHERE user_id = ?`,
                [branch_id, staffStatus, existing[0].user_id]
            );
        }

        await connection.commit();

        const updatedFields = computeUpdatedFieldLabels(
            existing[0],
            {
                role_id,
                academy_id,
                branch_id,
                first_name,
                last_name,
                email: cleanEmail,
                gender,
                speciality,
                experience,
                qualification,
                date_of_joining,
                status: staffStatus,
            },
            {
                role_id: "Role",
                academy_id: "Academy",
                branch_id: "Branch",
                first_name: "First Name",
                last_name: "Last Name",
                email: "Email",
                gender: "Gender",
                speciality: "Speciality",
                experience: "Experience",
                qualification: "Qualification",
                date_of_joining: "Joining Date",
                status: "Status",
            }
        );

        const emailNotification = await notifyStaffRegistration({
            userId: existing[0].user_id ? Number(existing[0].user_id) : null,
            appointmentNo: existing[0].appointment_no || null,
            fallbackEmail: cleanEmail,
            previousEmail: existing[0].email && existing[0].email !== cleanEmail ? existing[0].email : null,
            name: [first_name, last_name].filter(Boolean).join(" ").trim(),
            roleId: role_id ? Number(role_id) : null,
            academyId: academy_id ? Number(academy_id) : null,
            branchId: branch_id ? Number(branch_id) : null,
            speciality: speciality ? String(speciality).trim() : null,
            qualification: qualification ? String(qualification).trim() : null,
            experience,
            joiningDate: date_of_joining || null,
            status: staffStatus,
            isUpdate: true,
            updatedFields,
        });

        return NextResponse.json({
            success: true,
            message: "Staff updated successfully",
            data: { id: Number(id), email: cleanEmail },
            email_notification: emailNotification,
        });
    } catch (error) {
        await connection.rollback();
        if (error.code === "ER_DUP_ENTRY" && String(error.message || "").toLowerCase().includes("email")) {
            return NextResponse.json(
                {
                    success: false,
                    message: "This email address is already registered to another staff member",
                    errors: { email: "This email address is already in use." },
                },
                { status: 409 }
            );
        }
        console.error("STAFF PUT ERROR:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update staff", error: error.message },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}

// =====================================================
// DELETE - SOFT DELETE STAFF
// =====================================================
export async function DELETE(request, { params }) {
    const authUser = await getAuthUser(request);
    if (!authUser) {
        return NextResponse.json({ success: false, message: "Unauthorized. Authentication required." }, { status: 401 });
    }

    if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin) {
        return NextResponse.json({ success: false, message: "Forbidden. Insufficient permissions to delete staff." }, { status: 403 });
    }

    const connection = await pool.getConnection();
    try {
        const { id } = await params;

        if (!id || !/^\d+$/.test(String(id))) {
            return NextResponse.json({ success: false, message: "Valid Staff ID is required" }, { status: 400 });
        }

        const [existing] = await connection.query(
            `SELECT id, user_id, appointment_no, role_id, academy_id, branch_id,
                    first_name, last_name, email, gender, speciality, experience,
                    qualification, date_of_joining, status
             FROM cst_staff
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [id]
        );
        if (existing.length === 0) {
            return NextResponse.json({ success: false, message: "Staff not found" }, { status: 404 });
        }

        // Multi-Tenant Isolation
        if (authUser.isBranchAdmin && (Number(existing[0].branch_id) !== Number(authUser.branch_id) || (authUser.academy_id && Number(existing[0].academy_id) !== Number(authUser.academy_id)))) {
            return NextResponse.json({ success: false, message: "Forbidden. You cannot delete staff from another branch." }, { status: 403 });
        }
        if (authUser.isAcademyAdmin && authUser.academy_id && Number(existing[0].academy_id) !== Number(authUser.academy_id)) {
            return NextResponse.json({ success: false, message: "Forbidden. You cannot delete staff from another academy." }, { status: 403 });
        }

        await connection.query(`UPDATE cst_staff SET is_deleted = 1, status = 0 WHERE id = ?`, [id]);

        return NextResponse.json({ success: true, message: "Staff deleted successfully" });
    } catch (error) {
        console.error("STAFF DELETE ERROR:", error);
        return NextResponse.json(
            { success: false, message: "Failed to delete staff", error: error.message },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}
