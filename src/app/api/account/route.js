import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import fs from "fs/promises";
import path from "path";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import { saveUploadedFile } from "@/app/components/lib/upload-fs";
import { findDuplicateUserContact } from "@/app/components/lib/user-uniqueness";
import {
    computeUpdatedFieldLabels,
    notifyPasswordResetCompleted,
    notifyUserRegistration,
} from "@/app/components/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function maskAadhaar(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    if (!digits) return null;
    if (digits.length <= 4) return `XXXX-XXXX-${digits}`;
    return `XXXX-XXXX-${digits.slice(-4)}`;
}

async function fetchAccountPayload(connection, userId) {
    const [users] = await connection.query(
        `SELECT
            u.id,
            u.appointment_no,
            u.academy_id,
            u.branch_id,
            u.first_name,
            u.last_name,
            u.email,
            u.phone,
            u.profile_image,
            u.user_type,
            u.status,
            u.last_login_at,
            u.created_at,
            u.updated_at,
            a.academy_name,
            b.branch_name,
            (
                SELECT GROUP_CONCAT(DISTINCT r.role_name SEPARATOR ', ')
                FROM cst_user_roles ur
                JOIN cst_roles r ON r.id = ur.role_id
                WHERE ur.user_id = u.id
            ) AS role_name
         FROM cst_users u
         LEFT JOIN cst_academy a ON a.id = u.academy_id
         LEFT JOIN cst_branch b ON b.id = u.branch_id
         WHERE u.id = ? AND u.is_deleted = 0
         LIMIT 1`,
        [userId]
    );

    if (users.length === 0) return null;
    const u = users[0];

    const [admissions] = await connection.query(
        `SELECT
            ap.id,
            ap.admission_no,
            ap.father_name,
            ap.mother_name,
            ap.address,
            ap.city,
            ap.state,
            ap.pin_code,
            ap.under_age,
            ap.age_group_id,
            COALESCE(ag.age_group, CASE WHEN ap.under_age REGEXP '^[0-9]+$' THEN NULL ELSE ap.under_age END) AS age_group_name,
            ap.gender,
            ap.aadhaar_no,
            ap.playing_academy,
            ap.date_of_joining,
            ap.date_of_appointment
         FROM cst_admission_players ap
         LEFT JOIN cst_age_groups ag
           ON ag.id = COALESCE(ap.age_group_id, CASE WHEN ap.under_age REGEXP '^[0-9]+$' THEN CAST(ap.under_age AS UNSIGNED) ELSE NULL END)
          AND ag.is_deleted = 0
         WHERE (ap.user_id = ? OR (ap.admission_no = ? AND ? IS NOT NULL AND ? != ''))
           AND ap.is_deleted = 0
         ORDER BY (ap.user_id = ?) DESC, ap.id DESC
         LIMIT 1`,
        [u.id, u.appointment_no, u.appointment_no, u.appointment_no, u.id]
    );
    const admission = admissions[0] || null;

    const [staffRows] = await connection.query(
        `SELECT
            s.id,
            s.appointment_no,
            s.speciality,
            s.experience,
            s.qualification,
            s.gender,
            s.dob,
            s.date_of_joining,
            s.date_of_appointment
         FROM cst_staff s
         WHERE s.user_id = ? AND s.is_deleted = 0
         LIMIT 1`,
        [u.id]
    );
    const staff = staffRows[0] || null;

    const [coachRows] = await connection.query(
        `SELECT
            c.id,
            c.coach_code,
            c.date_of_birth,
            c.gender,
            c.qualification,
            c.specialization,
            c.experience_years,
            c.employment_type,
            c.joining_date,
            c.emergency_contact_name,
            c.emergency_contact_phone
         FROM cst_coaches c
         WHERE c.user_id = ? AND c.is_deleted = 0
         LIMIT 1`,
        [u.id]
    );
    const coach = coachRows[0] || null;

    const [assignedBatches] = await connection.query(
        `SELECT DISTINCT
            bc.id AS batch_coach_id,
            bc.coach_role,
            bc.start_date,
            bc.end_date,
            bc.status,
            bt.id AS batch_id,
            bt.batch_name,
            bt.batch_code,
            bt.start_time,
            bt.end_time,
            bt.training_days,
            p.program_name,
            b.branch_name
         FROM cst_batch_coaches bc
         INNER JOIN cst_batches bt ON bt.id = bc.batch_id AND bt.is_deleted = 0
         LEFT JOIN cst_programs p ON p.id = bt.program_id
         LEFT JOIN cst_branch b ON b.id = bt.branch_id
         WHERE bc.coach_user_id = ? AND bc.is_deleted = 0
         ORDER BY bc.id DESC`,
        [u.id]
    );

    const [programs] = await connection.query(
        `SELECT DISTINCT
            up.id AS user_program_id,
            up.program_id,
            p.program_name,
            up.branch_id,
            b.branch_name,
            up.start_date,
            up.end_date,
            up.status,
            bt.id AS batch_id,
            bt.batch_name,
            bt.start_time,
            bt.end_time
         FROM cst_user_programs up
         LEFT JOIN cst_programs p ON p.id = up.program_id
         LEFT JOIN cst_branch b ON b.id = up.branch_id
         LEFT JOIN cst_batch_players bp ON bp.user_program_id = up.id AND bp.status = 1
         LEFT JOIN cst_batches bt ON bt.id = bp.batch_id AND bt.is_deleted = 0
         WHERE (up.user_id = ? OR (? IS NOT NULL AND up.admission_players_id = ?))
           AND up.is_deleted = 0
         ORDER BY up.id DESC`,
        [u.id, admission?.id || null, admission?.id || null]
    );

    const emergencyDisplay = coach?.emergency_contact_name
        ? (coach.emergency_contact_phone
            ? `${coach.emergency_contact_name} (${coach.emergency_contact_phone})`
            : coach.emergency_contact_name)
        : null;

    return {
        id: u.id,
        appointment_no: u.appointment_no || admission?.admission_no || staff?.appointment_no || coach?.coach_code || null,
        admission_no: admission?.admission_no || null,
        coach_code: coach?.coach_code || null,
        first_name: u.first_name || "",
        last_name: u.last_name || "",
        full_name: [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || u.email || "User",
        email: u.email || "",
        phone: u.phone || "",
        profile_image: u.profile_image ? normalizeUploadUrl(u.profile_image, "users") : null,
        user_type: u.user_type || "",
        role_name: u.role_name || u.user_type || "User",
        academy_id: u.academy_id || null,
        academy_name: u.academy_name || admission?.playing_academy || null,
        branch_id: u.branch_id || null,
        branch_name: u.branch_name || null,
        age_group: admission?.age_group_name || admission?.under_age || (coach?.date_of_birth ? `DOB: ${String(coach.date_of_birth).slice(0, 10)}` : staff?.dob ? `DOB: ${String(staff.dob).slice(0, 10)}` : null),
        gender: admission?.gender || coach?.gender || staff?.gender || null,
        father_name: admission?.father_name || emergencyDisplay || null,
        mother_name: admission?.mother_name || null,
        emergency_contact_name: coach?.emergency_contact_name || null,
        emergency_contact_phone: coach?.emergency_contact_phone || null,
        masked_aadhaar: maskAadhaar(admission?.aadhaar_no) || maskAadhaar(coach?.coach_code || u.appointment_no),
        address: admission?.address || null,
        city: admission?.city || null,
        state: admission?.state || null,
        pin_code: admission?.pin_code || null,
        date_of_joining: coach?.joining_date || staff?.date_of_joining || admission?.date_of_joining || u.created_at || null,
        date_of_birth: coach?.date_of_birth || staff?.dob || null,
        speciality: coach?.specialization || staff?.speciality || null,
        qualification: coach?.qualification || staff?.qualification || null,
        experience_years: coach?.experience_years ?? staff?.experience ?? null,
        last_login_at: u.last_login_at || null,
        created_at: u.created_at || null,
        enrolled_programs: programs || [],
        assigned_batches: assignedBatches || [],
    };
}

export async function GET(request) {
    let connection;
    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        connection = await pool.getConnection();
        const profile = await fetchAccountPayload(connection, authUser.id);
        if (!profile) {
            return NextResponse.json(
                { success: false, message: "Account profile not found." },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            data: profile,
        });
    } catch (error) {
        console.error("GET /api/account error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to load account profile.", error: error.message },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

export async function PUT(request) {
    let connection;
    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        const contentType = request.headers.get("content-type") || "";
        let fields = {};
        let uploadedFile = null;

        if (contentType.includes("multipart/form-data")) {
            const formData = await request.formData();
            for (const [key, val] of formData.entries()) {
                if (typeof val === "object" && val !== null && typeof val.arrayBuffer === "function") {
                    if (key === "profile_image" && val.size > 0) uploadedFile = val;
                } else {
                    fields[key] = val;
                }
            }
        } else {
            fields = (await request.json()) || {};
        }

        const first_name = String(fields.first_name ?? "").trim();
        const last_name = String(fields.last_name ?? "").trim();
        const email = String(fields.email ?? "").trim().toLowerCase();
        const phone = String(fields.phone ?? "").replace(/\D/g, "").slice(-10);
        const father_name = fields.father_name !== undefined ? String(fields.father_name ?? "").trim() : undefined;
        const gender = fields.gender !== undefined ? String(fields.gender ?? "").trim() : undefined;
        const address = fields.address !== undefined ? String(fields.address ?? "").trim() : undefined;
        const city = fields.city !== undefined ? String(fields.city ?? "").trim() : undefined;
        const state = fields.state !== undefined ? String(fields.state ?? "").trim() : undefined;
        const pin_code = fields.pin_code !== undefined ? String(fields.pin_code ?? "").trim() : undefined;

        const errors = {};
        if (!first_name) errors.first_name = "First name is required.";
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errors.email = "Please enter a valid email address.";
        }
        if (!phone || !/^\d{10}$/.test(phone)) {
            errors.phone = "Please enter a valid 10-digit phone number.";
        }
        if (pin_code && !/^\d{4,10}$/.test(pin_code)) {
            errors.pin_code = "Please enter a valid PIN code.";
        }
        if (gender && !["male", "female", "other"].includes(gender.toLowerCase())) {
            errors.gender = "Gender must be Male, Female, or Other.";
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                { success: false, message: Object.values(errors)[0], errors },
                { status: 400 }
            );
        }

        let newProfileImageUrl = null;
        if (uploadedFile) {
            const validated = await validateUploadedFile(uploadedFile, {
                maxBytes: 2 * 1024 * 1024,
                label: "profile image",
            });
            if (!validated.ok) {
                return NextResponse.json(
                    { success: false, message: validated.message },
                    { status: 400 }
                );
            }
            const uploadDir = path.join(process.cwd(), "public", "images", "uploads", "users");
            await fs.mkdir(uploadDir, { recursive: true });
            const fileName = `${Date.now()}-${Math.round(Math.random() * 1000000)}${validated.extension}`;
            const diskPath = path.join(uploadDir, fileName);
            const buffer = Buffer.from(await uploadedFile.arrayBuffer());
            newProfileImageUrl = `/images/uploads/users/${fileName}`;
            await saveUploadedFile({
                diskPath,
                publicUrl: newProfileImageUrl,
                buffer,
                mimeType: validated.mimeType,
            });
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();

        const before = await fetchAccountPayload(connection, authUser.id);
        if (!before) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Account profile not found." },
                { status: 404 }
            );
        }

        const dup = await findDuplicateUserContact(connection, {
            email,
            phone,
            excludeUserId: authUser.id,
            forUpdate: true,
        });
        if (dup) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: dup.detail, errors: dup.errors },
                { status: 409 }
            );
        }

        const userSetClauses = [
            "first_name = ?",
            "last_name = ?",
            "email = ?",
            "phone = ?",
            "updated_at = NOW()",
        ];
        const userParams = [first_name, last_name || null, email, phone];
        if (newProfileImageUrl) {
            userSetClauses.push("profile_image = ?");
            userParams.push(newProfileImageUrl);
        }
        userParams.push(authUser.id);

        await connection.execute(
            `UPDATE cst_users SET ${userSetClauses.join(", ")} WHERE id = ? AND is_deleted = 0`,
            userParams
        );

        // Sync matching admission player profile safely if present
        const admissionSets = ["first_name = ?", "last_name = ?", "email = ?", "phone = ?", "updated_at = NOW()"];
        const admissionParams = [first_name, last_name || null, email, phone];
        if (father_name !== undefined) {
            admissionSets.push("father_name = ?");
            admissionParams.push(father_name || null);
        }
        if (gender !== undefined) {
            admissionSets.push("gender = ?");
            admissionParams.push(gender || null);
        }
        if (address !== undefined) {
            admissionSets.push("address = ?");
            admissionParams.push(address || null);
        }
        if (city !== undefined) {
            admissionSets.push("city = ?");
            admissionParams.push(city || null);
        }
        if (state !== undefined) {
            admissionSets.push("state = ?");
            admissionParams.push(state || null);
        }
        if (pin_code !== undefined) {
            admissionSets.push("pin_code = ?");
            admissionParams.push(pin_code || null);
        }
        if (newProfileImageUrl) {
            admissionSets.push("profile_image = ?");
            admissionParams.push(newProfileImageUrl);
        }
        admissionParams.push(authUser.id);
        await connection.execute(
            `UPDATE cst_admission_players SET ${admissionSets.join(", ")} WHERE user_id = ? AND is_deleted = 0`,
            admissionParams
        );

        // Sync matching staff profile safely if present
        const staffSets = ["first_name = ?", "last_name = ?", "email = COALESCE(?, email)", "updated_at = NOW()"];
        const staffParams = [first_name, last_name || null, email || null];
        if (gender !== undefined) {
            staffSets.push("gender = ?");
            staffParams.push(gender || null);
        }
        staffParams.push(authUser.id);
        await connection.execute(
            `UPDATE cst_staff SET ${staffSets.join(", ")} WHERE user_id = ? AND is_deleted = 0`,
            staffParams
        );

        // Sync matching coach profile safely if present
        const coachSets = ["updated_at = NOW()"];
        const coachParams = [];
        if (gender !== undefined) {
            coachSets.push("gender = ?");
            coachParams.push(gender || null);
        }
        if (father_name !== undefined) {
            coachSets.push("emergency_contact_name = ?");
            coachParams.push(father_name || null);
        }
        if (coachParams.length > 0) {
            coachParams.push(authUser.id);
            await connection.execute(
                `UPDATE cst_coaches SET ${coachSets.join(", ")} WHERE user_id = ? AND is_deleted = 0`,
                coachParams
            );
        }

        await connection.commit();

        const after = await fetchAccountPayload(connection, authUser.id);
        const updatedFields = computeUpdatedFieldLabels(before, after, {
            first_name: "First Name",
            last_name: "Last Name",
            email: "Email",
            phone: "Phone Number",
            father_name: "Father / Guardian Name",
            gender: "Gender",
            address: "Address",
            city: "City",
            state: "State",
            pin_code: "PIN Code",
            profile_image: "Profile Photo",
        });

        try {
            await notifyUserRegistration({
                email: after?.email || email,
                previousEmail: before.email !== after?.email ? before.email : null,
                name: after?.full_name || first_name,
                phone: after?.phone || phone,
                appointmentNo: after?.appointment_no,
                roleName: after?.role_name,
                academyId: after?.academy_id,
                branchId: after?.branch_id,
                userId: authUser.id,
                isUpdate: true,
                updatedFields,
            });
        } catch (emailErr) {
            console.error("[Account PUT] Profile update email notification error:", emailErr);
        }

        return NextResponse.json({
            success: true,
            message: "Profile updated successfully.",
            data: after,
        });
    } catch (error) {
        if (connection) {
            try { await connection.rollback(); } catch (_) {}
        }
        console.error("PUT /api/account error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update account profile.", error: error.message },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

export async function PATCH(request) {
    let connection;
    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        const body = (await request.json()) || {};
        const current_password = String(body.current_password ?? "");
        const new_password = String(body.new_password ?? "");
        const confirm_password = String(body.confirm_password ?? new_password);

        if (!current_password) {
            return NextResponse.json(
                { success: false, message: "Current password is required." },
                { status: 400 }
            );
        }
        if (new_password.length < 6) {
            return NextResponse.json(
                { success: false, message: "New password must be at least 6 characters long." },
                { status: 400 }
            );
        }
        if (new_password !== confirm_password) {
            return NextResponse.json(
                { success: false, message: "New password and confirm password do not match." },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();
        const [rows] = await connection.query(
            `SELECT id, password FROM cst_users WHERE id = ? AND is_deleted = 0 LIMIT 1`,
            [authUser.id]
        );
        if (rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "User account not found." },
                { status: 404 }
            );
        }

        const storedHash = String(rows[0].password || "");
        const matches = await bcrypt.compare(current_password, storedHash);
        if (!matches) {
            return NextResponse.json(
                { success: false, message: "Current password is incorrect." },
                { status: 400 }
            );
        }

        const hashed = await bcrypt.hash(new_password, 10);
        await connection.execute(
            `UPDATE cst_users SET password = ?, updated_at = NOW() WHERE id = ? AND is_deleted = 0`,
            [hashed, authUser.id]
        );

        try {
            await notifyPasswordResetCompleted({ userId: authUser.id });
        } catch (emailErr) {
            console.error("[Account PATCH] Password update confirmation email error:", emailErr);
        }

        return NextResponse.json({
            success: true,
            message: "Password changed successfully.",
        });
    } catch (error) {
        console.error("PATCH /api/account error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update password.", error: error.message },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
