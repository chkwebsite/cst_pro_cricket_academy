import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { notifyIndividualTraining } from "@/app/components/lib/email";

const VALID_DAYS = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
];

const VALID_STATUSES = [
    "Scheduled",
    "Active",
    "On Hold",
    "Completed",
    "Cancelled",
];

const ALLOWED_FIELDS = [
    "academy_id",
    "branch_id",
    "user_program_id",
    "coach_user_id",
    "training_days",
    "start_time",
    "end_time",
    "start_date",
    "end_date",
    "session_duration",
    "status",
    "remarks",
];

function errorResponse(message, status = 400) {
    return NextResponse.json(
        { success: false, message },
        { status }
    );
}

function parseDays(value) {
    const days = Array.isArray(value)
        ? value
        : typeof value === "string"
            ? value.split(",").map((day) => day.trim()).filter(Boolean)
            : [];

    return [...new Set(days)];
}

function normalizeBody(body) {
    const data = {};

    for (const field of ALLOWED_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(body, field)) {
            data[field] = body[field];
        }
    }

    for (const field of [
        "academy_id",
        "branch_id",
        "user_program_id",
        "coach_user_id",
        "session_duration",
    ]) {
        if (data[field] !== undefined) {
            data[field] = Number(data[field]);
        }
    }

    if (data.training_days !== undefined) {
        data.training_days = parseDays(data.training_days).join(",");
    }

    if (data.end_date === "") data.end_date = null;
    if (data.remarks === "") data.remarks = null;

    return data;
}

function validate(data) {
    const errors = {};

    if (data.academy_id !== undefined && (!Number.isInteger(data.academy_id) || data.academy_id <= 0)) {
        errors.academy_id = "Please select an academy.";
    }
    if (data.branch_id !== undefined && (!Number.isInteger(data.branch_id) || data.branch_id <= 0)) {
        errors.branch_id = "Please select a branch.";
    }
    if (data.user_program_id !== undefined && (!Number.isInteger(data.user_program_id) || data.user_program_id <= 0)) {
        errors.user_program_id = "Please select a player program enrollment.";
    }
    if (data.coach_user_id !== undefined && (!Number.isInteger(data.coach_user_id) || data.coach_user_id <= 0)) {
        errors.coach_user_id = "Please select a personal coach.";
    }
    if (data.session_duration !== undefined && (!Number.isInteger(data.session_duration) || data.session_duration <= 0)) {
        errors.session_duration = "Session duration must be a positive integer.";
    }

    if (data.training_days !== undefined) {
        const days = parseDays(data.training_days);
        if (!days.length || days.some((day) => !VALID_DAYS.includes(day))) {
            errors.training_days = "Please select valid training days.";
        }
    }

    if (
        data.start_time !== undefined &&
        data.end_time !== undefined &&
        data.start_time >= data.end_time
    ) {
        errors.end_time = "End time must be later than start time.";
    }

    if (
        data.start_date !== undefined &&
        !/^\d{4}-\d{2}-\d{2}$/.test(data.start_date)
    ) {
        errors.start_date = "Start date must be in YYYY-MM-DD format.";
    }

    if (
        data.end_date !== undefined &&
        data.end_date !== null &&
        !/^\d{4}-\d{2}-\d{2}$/.test(data.end_date)
    ) {
        errors.end_date = "End date must be in YYYY-MM-DD format.";
    }

    if (
        data.start_date &&
        data.end_date &&
        data.end_date < data.start_date
    ) {
        errors.end_date = "End date cannot be before start date.";
    }

    if (
        data.status !== undefined &&
        !VALID_STATUSES.includes(data.status)
    ) {
        errors.status = "Invalid training status.";
    }

    return errors;
}

async function validateRelations(connection, data) {
    const errors = {};

    const [branches] = await connection.execute(
        `SELECT id
         FROM cst_branch
         WHERE id = ? AND academy_id = ? AND is_deleted = 0
         LIMIT 1`,
        [data.branch_id, data.academy_id]
    );

    if (!branches.length) {
        errors.branch_id = "Selected branch does not belong to this academy.";
    }

    const [enrollments] = await connection.execute(
        `SELECT p.branch_id AS program_branch_id
         FROM cst_user_programs up
         INNER JOIN cst_programs p ON p.id = up.program_id
         WHERE up.id = ?
           AND up.branch_id = ?
           AND p.academy_id = ?
           AND up.status = 1
           AND up.is_deleted = 0
           AND p.status = 1
           AND p.is_deleted = 0
         LIMIT 1`,
        [
            data.user_program_id,
            data.branch_id,
            data.academy_id,
        ]
    );

    if (!enrollments.length) {
        errors.user_program_id = "Active enrollment not found for the selected academy and branch.";
    } else if (
        enrollments[0].program_branch_id !== null &&
        Number(enrollments[0].program_branch_id) !== data.branch_id
    ) {
        errors.user_program_id = "Selected program does not belong to this branch.";
    }

    const [coaches] = await connection.execute(
        `SELECT id
         FROM cst_users
         WHERE id = ?
           AND academy_id = ?
           AND branch_id = ?
           AND status = 1
           AND is_deleted = 0
         LIMIT 1`,
        [
            data.coach_user_id,
            data.academy_id,
            data.branch_id,
        ]
    );

    if (!coaches.length) {
        errors.coach_user_id = "Active coach not found for the selected academy and branch.";
    }

    return errors;
}

function checkAuthorization(user, record) {
    if (user.isSuperAdmin) return true;
    if (Number(record.academy_id) !== Number(user.academy_id)) return false;
    if (user.isAcademyAdmin) return true;
    if (user.isBranchAdmin) {
        return Number(record.branch_id) === Number(user.branch_id);
    }
    const allowed = user.assignedBranchIds || (user.branch_id ? [Number(user.branch_id)] : []);
    return allowed.includes(Number(record.branch_id));
}

// GET: Fetch one individual training record.
export async function GET(request, { params }) {
    let connection;

    try {
        const { user: authUser, errorResponse: authError } = await getAuthenticatedUser(request);
        if (authError) return authError;

        const { id: rawId } = await params;
        const id = Number(rawId);

        if (!Number.isInteger(id) || id <= 0) {
            return errorResponse("Valid training id is required.");
        }

        connection = await pool.getConnection();

        const [rows] = await connection.execute(
            `SELECT
                it.*,
                up.user_id AS player_user_id,
                up.program_id,
                up.appointment_no,
                ap.id AS admission_player_id,
                ap.admission_no,
                ap.first_name AS player_first_name,
                ap.last_name AS player_last_name,
                ap.phone AS player_phone,
                p.program_name,
                coach.first_name AS coach_first_name,
                coach.last_name AS coach_last_name,
                coach.appointment_no AS coach_appointment_no,
                a.academy_name,
                br.branch_code
             FROM cst_individual_training it
             INNER JOIN cst_user_programs up ON up.id = it.user_program_id
             INNER JOIN cst_admission_players ap ON ap.id = up.admission_players_id
             INNER JOIN cst_programs p ON p.id = up.program_id
             INNER JOIN cst_users coach ON coach.id = it.coach_user_id
             INNER JOIN cst_academy a ON a.id = it.academy_id
             INNER JOIN cst_branch br ON br.id = it.branch_id
             WHERE it.id = ? AND it.is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (!rows.length) {
            return errorResponse("Individual training not found.", 404);
        }

        const record = rows[0];

        // Scoping check
        if (authUser.isPlayer && Number(record.player_user_id) !== Number(authUser.id)) {
            return errorResponse("Forbidden: You cannot access another player's training record.", 403);
        }
        if (authUser.isCoach && Number(record.coach_user_id) !== Number(authUser.id)) {
            return errorResponse("Forbidden: You cannot access another coach's training record.", 403);
        }
        if (!checkAuthorization(authUser, record)) {
            return errorResponse("Forbidden: Access denied to records outside your academy or branch.", 403);
        }

        return NextResponse.json({
            success: true,
            data: record,
        });
    } catch (error) {
        console.error("GET single individual training:", error);

        return NextResponse.json(
            { success: false, message: "Failed to fetch training record." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// PUT: Update individual training.
export async function PUT(request, { params }) {
    let connection;
    let transactionStarted = false;

    try {
        const { user: authUser, errorResponse: authError } = await getAuthenticatedUser(request);
        if (authError) return authError;

        if (authUser.isPlayer) {
            return errorResponse("Forbidden: Players cannot update training records.", 403);
        }

        const { id: rawId } = await params;
        const id = Number(rawId);

        if (!Number.isInteger(id) || id <= 0) {
            return errorResponse("Valid training id is required.");
        }

        const body = await request.json();
        const data = normalizeBody(body);

        if (!Object.keys(data).length) {
            return errorResponse("No valid fields provided.");
        }

        const validationError = validate(data);

        if (validationError) {
            return errorResponse(validationError, 422);
        }

        connection = await pool.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        const [rows] = await connection.execute(
            `SELECT *
             FROM cst_individual_training
             WHERE id = ? AND is_deleted = 0
             FOR UPDATE`,
            [id]
        );

        if (!rows.length) {
            await connection.rollback();
            transactionStarted = false;
            return errorResponse("Individual training not found.", 404);
        }

        const existing = rows[0];

        // Access check on existing record
        if (!checkAuthorization(authUser, existing)) {
            await connection.rollback();
            transactionStarted = false;
            return errorResponse("Forbidden: You cannot modify training records outside your scope.", 403);
        }

        // Prevent cross-academy or cross-branch manipulation
        if (!authUser.isSuperAdmin) {
            if (data.academy_id && Number(data.academy_id) !== Number(authUser.academy_id)) {
                await connection.rollback();
                transactionStarted = false;
                return errorResponse("Forbidden: Cannot assign record to another academy.", 403);
            }
            data.academy_id = Number(authUser.academy_id);

            if (authUser.isBranchAdmin) {
                data.branch_id = Number(authUser.branch_id);
            } else if (!authUser.isAcademyAdmin && data.branch_id) {
                const allowed = authUser.assignedBranchIds || [Number(authUser.branch_id)];
                if (!allowed.includes(Number(data.branch_id))) {
                    await connection.rollback();
                    transactionStarted = false;
                    return errorResponse("Forbidden: Unauthorized branch selected.", 403);
                }
            }
        }

        const dateString = (value) => {
            if (!value) return null;
            return value instanceof Date
                ? value.toISOString().slice(0, 10)
                : String(value).slice(0, 10);
        };

        const updated = {
            academy_id: existing.academy_id,
            branch_id: existing.branch_id,
            user_program_id: existing.user_program_id,
            coach_user_id: existing.coach_user_id,
            training_days: existing.training_days,
            start_time: existing.start_time,
            end_time: existing.end_time,
            start_date: dateString(existing.start_date),
            end_date: dateString(existing.end_date),
            session_duration: existing.session_duration,
            status: existing.status,
            remarks: existing.remarks,
            ...data,
        };

        const errors = validate({
            ...updated,
            academy_id: Number(updated.academy_id),
            branch_id: Number(updated.branch_id),
            user_program_id: Number(updated.user_program_id),
            coach_user_id: Number(updated.coach_user_id),
            session_duration: Number(updated.session_duration),
        });

        const relationErrors = await validateRelations(connection, {
            ...updated,
            academy_id: Number(updated.academy_id),
            branch_id: Number(updated.branch_id),
            user_program_id: Number(updated.user_program_id),
            coach_user_id: Number(updated.coach_user_id),
        });
        Object.assign(errors, relationErrors);

        if (["Scheduled", "Active"].includes(updated.status)) {
            const days = parseDays(updated.training_days);

            const [conflicts] = await connection.execute(
                `SELECT id, training_days
                 FROM cst_individual_training
                 WHERE id <> ?
                   AND academy_id = ?
                   AND branch_id = ?
                   AND coach_user_id = ?
                   AND status IN ('Scheduled', 'Active')
                   AND is_deleted = 0
                   AND start_date <= COALESCE(?, '9999-12-31')
                   AND COALESCE(end_date, '9999-12-31') >= ?
                   AND start_time < ?
                   AND end_time > ?`,
                [
                    id,
                    updated.academy_id,
                    updated.branch_id,
                    updated.coach_user_id,
                    updated.end_date,
                    updated.start_date,
                    updated.end_time,
                    updated.start_time,
                ]
            );

            const hasConflict = conflicts.some((row) =>
                parseDays(row.training_days).some((day) => days.includes(day))
            );

            if (hasConflict) {
                errors.coach_user_id = "Coach already has an overlapping training schedule.";
            }
        }

        if (Object.keys(errors).length > 0) {
            await connection.rollback();
            transactionStarted = false;
            return NextResponse.json(
                { success: false, message: Object.values(errors)[0], errors },
                { status: 400 }
            );
        }

        const fields = Object.keys(data);
        const values = fields.map((field) => {
            if (field === "end_date" || field === "remarks") {
                return data[field] ?? null;
            }
            return data[field];
        });

        const setClause = fields
            .map((field) => `${field} = ?`)
            .join(", ");

        await connection.execute(
            `UPDATE cst_individual_training
             SET ${setClause}
             WHERE id = ? AND is_deleted = 0`,
            [...values, id]
        );

        await connection.commit();
        transactionStarted = false;

        const emailNotification = await notifyIndividualTraining({
            trainingId: id,
            academyId: Number(updated.academy_id),
            branchId: Number(updated.branch_id),
            userProgramId: Number(updated.user_program_id),
            coachUserId: Number(updated.coach_user_id),
            trainingDays: updated.training_days,
            startTime: updated.start_time,
            endTime: updated.end_time,
            startDate: updated.start_date,
            status: updated.status,
            isUpdate: true,
        });

        return NextResponse.json({
            success: true,
            message: "Individual training updated successfully.",
            email_notification: emailNotification,
        });
    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("PUT individual training:", error);

        return NextResponse.json(
            { success: false, message: "Failed to update training record." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// DELETE: Soft delete.
export async function DELETE(request, { params }) {
    let connection;

    try {
        const { user: authUser, errorResponse: authError } = await getAuthenticatedUser(request);
        if (authError) return authError;

        if (authUser.isPlayer) {
            return errorResponse("Forbidden: Players cannot delete training records.", 403);
        }

        const { id: rawId } = await params;
        const id = Number(rawId);

        if (!Number.isInteger(id) || id <= 0) {
            return errorResponse("Valid training id is required.");
        }

        connection = await pool.getConnection();

        const [rows] = await connection.execute(
            `SELECT id, academy_id, branch_id FROM cst_individual_training WHERE id = ? AND is_deleted = 0`,
            [id]
        );

        if (!rows.length) {
            return errorResponse("Individual training not found.", 404);
        }

        if (!checkAuthorization(authUser, rows[0])) {
            return errorResponse("Forbidden: You cannot delete records outside your academy or branch.", 403);
        }

        const [result] = await connection.execute(
            `UPDATE cst_individual_training
             SET is_deleted = 1, status = 'Cancelled'
             WHERE id = ? AND is_deleted = 0`,
            [id]
        );

        if (result.affectedRows === 0) {
            return errorResponse("Individual training not found.", 404);
        }

        return NextResponse.json({
            success: true,
            message: "Individual training deleted successfully.",
        });
    } catch (error) {
        console.error("DELETE individual training:", error);

        return NextResponse.json(
            { success: false, message: "Failed to delete training record." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
