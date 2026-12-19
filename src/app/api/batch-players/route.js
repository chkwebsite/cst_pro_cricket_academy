import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { syncIndividualTrainingOnEnrollment } from "@/app/components/lib/playerFlowSync.js";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";

const VALID_STATUSES = [
    "Active",
    "Transferred",
    "Completed",
    "Left",
];

// Helper to verify coach or staff permissions for batch assignment
function isAuthorizedForBatch(user, batch) {
    if (user.isSuperAdmin) return true;
    if (Number(batch.academy_id) !== Number(user.academy_id)) return false;
    if (user.isAcademyAdmin) return true;
    if (user.isBranchAdmin) {
        return Number(batch.branch_id) === Number(user.branch_id);
    }
    const allowedBranches = user.assignedBranchIds || (user.branch_id ? [Number(user.branch_id)] : []);
    return allowedBranches.includes(Number(batch.branch_id));
}

// GET: List batch players
export async function GET(request) {
    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        const { searchParams } = new URL(request.url);

        const id = searchParams.get("id");
        const batch_id = searchParams.get("batch_id");
        const user_program_id = searchParams.get("user_program_id");
        const admission_players_id = searchParams.get("admission_players_id");
        const user_id = searchParams.get("user_id");
        const academy_id = searchParams.get("academy_id");
        const branch_id = searchParams.get("branch_id");
        const program_id = searchParams.get("program_id");
        const status = searchParams.get("status");
        const search = searchParams.get("search");

        connection = await pool.getConnection();

        let sql = `
            SELECT
                bp.*,
                b.batch_name,
                b.batch_code,
                b.academy_id,
                b.branch_id,
                b.program_id,
                b.age_group_id,
                b.start_time,
                b.end_time,
                b.training_days,

                up.user_id,
                up.appointment_no,
                up.program_id AS enrollment_program_id,
                up.branch_id AS enrollment_branch_id,
                up.admission_players_id,

                ap.admission_no,
                ap.first_name,
                ap.last_name,
                ap.father_name,
                ap.phone,
                ap.email,

                p.program_name,
                a.academy_name,
                br.branch_code
            FROM cst_batch_players bp
            INNER JOIN cst_batches b ON b.id = bp.batch_id
            INNER JOIN cst_user_programs up ON up.id = bp.user_program_id
            INNER JOIN cst_admission_players ap ON ap.id = up.admission_players_id
            INNER JOIN cst_programs p ON p.id = up.program_id
            INNER JOIN cst_academy a ON a.id = b.academy_id
            INNER JOIN cst_branch br ON br.id = b.branch_id
            WHERE 1 = 1
        `;

        const params = [];

        // Tenant and role scoping
        if (authUser.isPlayer) {
            // Strictly player's own enrollments
            sql += " AND up.user_id = ?";
            params.push(authUser.id);
        } else if (authUser.isCoach) {
            // Coach only sees players in their assigned batches
            sql += ` AND bp.batch_id IN (
                SELECT batch_id FROM cst_batch_coaches
                WHERE coach_user_id = ? AND status = 1 AND is_deleted = 0
            )`;
            params.push(authUser.id);
        } else if (authUser.isBranchAdmin) {
            sql += " AND b.branch_id = ? AND b.academy_id = ?";
            params.push(authUser.branch_id, authUser.academy_id);
        } else if (authUser.isAcademyAdmin) {
            sql += " AND b.academy_id = ?";
            params.push(authUser.academy_id);
            if (branch_id) {
                sql += " AND b.branch_id = ?";
                params.push(branch_id);
            }
        } else if (!authUser.isSuperAdmin) {
            sql += " AND b.academy_id = ?";
            params.push(authUser.academy_id);
            const allowed = authUser.assignedBranchIds && authUser.assignedBranchIds.length > 0
                ? authUser.assignedBranchIds
                : (authUser.branch_id ? [authUser.branch_id] : [-1]);
            if (branch_id) {
                if (allowed.includes(Number(branch_id))) {
                    sql += " AND b.branch_id = ?";
                    params.push(branch_id);
                } else {
                    sql += " AND b.branch_id = -1";
                }
            } else {
                sql += ` AND b.branch_id IN (${allowed.map(() => "?").join(",")})`;
                params.push(...allowed);
            }
        } else {
            // Super Admin can filter by academy and branch
            if (academy_id) {
                sql += " AND b.academy_id = ?";
                params.push(academy_id);
            }
            if (branch_id) {
                sql += " AND b.branch_id = ?";
                params.push(branch_id);
            }
        }

        // Additional filters
        if (id) {
            sql += " AND bp.id = ?";
            params.push(id);
        }

        if (batch_id) {
            sql += " AND bp.batch_id = ?";
            params.push(batch_id);
        }

        if (user_program_id) {
            sql += " AND bp.user_program_id = ?";
            params.push(user_program_id);
        }

        if (admission_players_id) {
            sql += " AND up.admission_players_id = ?";
            params.push(admission_players_id);
        }

        if (user_id && !authUser.isPlayer) {
            sql += " AND up.user_id = ?";
            params.push(user_id);
        }

        if (program_id) {
            sql += " AND b.program_id = ?";
            params.push(program_id);
        }

        if (status) {
            sql += " AND bp.status = ?";
            params.push(status);
        }

        if (search) {
            sql += ` AND (
                b.batch_name LIKE ?
                OR b.batch_code LIKE ?
                OR ap.first_name LIKE ?
                OR ap.last_name LIKE ?
                OR ap.admission_no LIKE ?
                OR up.appointment_no LIKE ?
                OR p.program_name LIKE ?
            )`;
            const keyword = `%${search.trim()}%`;
            params.push(keyword, keyword, keyword, keyword, keyword, keyword, keyword);
        }

        sql += " ORDER BY bp.id DESC";

        const [rows] = await connection.query(sql, params);

        return NextResponse.json({
            success: true,
            message: "Batch players fetched successfully",
            total: rows.length,
            data: rows,
        });
    } catch (error) {
        console.error("GET batch players error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch batch players", error: error.message },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// POST: Assign single or multiple players to a batch
export async function POST(request) {
    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (authUser.isPlayer) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Players cannot assign players to batches" },
                { status: 403 }
            );
        }

        const body = await request.json();
        const {
            batch_id,
            user_program_id,
            user_program_ids,
            start_date,
            end_date = null,
            status = "Active",
            remarks = null,
        } = body;

        const isBulk = Array.isArray(user_program_ids) && user_program_ids.length > 0;
        const targetIds = [
            ...new Set(
                (isBulk ? user_program_ids : user_program_id ? [user_program_id] : [])
                    .map((val) => Number(val))
                    .filter((num) => Number.isInteger(num) && num > 0)
            ),
        ];

        const errors = {};
        if (!batch_id) {
            errors.batch_id = "Training batch is required.";
        }
        if (targetIds.length === 0) {
            errors.user_program_id = "Select at least one enrolled player.";
        }
        if (!start_date) {
            errors.start_date = "Start date is required.";
        }
        if (status && !VALID_STATUSES.includes(status)) {
            errors.status = "Invalid player assignment status.";
        }
        if (end_date && start_date && end_date < start_date) {
            errors.end_date = "End date cannot be earlier than start date.";
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                { success: false, message: Object.values(errors)[0], errors },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();

        // Lock batch row and verify existence and tenant authorization
        const [batches] = await connection.query(
            `SELECT id, academy_id, branch_id, program_id, age_group_id, max_players, batch_name, batch_code, training_days, start_time, end_time
             FROM cst_batches
             WHERE id = ? AND status = 1 AND is_deleted = 0
             FOR UPDATE`,
            [batch_id]
        );

        if (batches.length === 0) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: "Active batch not found",
                    errors: { batch_id: "Active batch not found." },
                },
                { status: 404 }
            );
        }

        const batch = batches[0];

        if (!isAuthorizedForBatch(authUser, batch)) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Access denied: You are not authorized to assign players to this batch" },
                { status: 403 }
            );
        }

        const placeholders = targetIds.map(() => "?").join(",");

        // Verify all selected enrollments belong to the same branch/program/academy and are active
        const [enrollments] = await connection.query(
            `SELECT
                up.id,
                up.user_id,
                up.admission_players_id,
                up.program_id,
                up.branch_id,
                up.start_date,
                up.end_date,
                up.status AS enrollment_status,
                up.is_deleted AS enrollment_is_deleted,
                ap.first_name,
                ap.last_name,
                ap.admission_no,
                ap.status AS player_status,
                ap.is_deleted AS player_is_deleted,
                p.academy_id AS program_academy_id
             FROM cst_user_programs up
             INNER JOIN cst_admission_players ap ON ap.id = up.admission_players_id
             INNER JOIN cst_programs p ON p.id = up.program_id
             WHERE up.id IN (${placeholders})
             FOR UPDATE`,
            targetIds
        );

        const enrollmentById = new Map(enrollments.map((row) => [Number(row.id), row]));
        for (const reqId of targetIds) {
            const enrollment = enrollmentById.get(reqId);
            if (!enrollment) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: "Player program enrollment not found",
                        errors: { user_program_id: "Player program enrollment not found." },
                    },
                    { status: 404 }
                );
            }
            const playerLabel =
                [enrollment.first_name, enrollment.last_name].filter(Boolean).join(" ").trim() ||
                enrollment.admission_no ||
                `Enrollment #${reqId}`;

            if (
                Number(enrollment.enrollment_is_deleted) === 1 ||
                Number(enrollment.enrollment_status) !== 1 ||
                Number(enrollment.player_is_deleted) === 1 ||
                Number(enrollment.player_status) !== 1
            ) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: `${playerLabel}: Player or enrollment is inactive`,
                        errors: { user_program_id: `${playerLabel}: Player or enrollment is inactive.` },
                    },
                    { status: 400 }
                );
            }

            if (
                Number(enrollment.program_id) !== Number(batch.program_id) ||
                Number(enrollment.branch_id) !== Number(batch.branch_id) ||
                Number(enrollment.program_academy_id) !== Number(batch.academy_id)
            ) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: `${playerLabel}: Enrollment and batch must belong to the same academy, branch and program`,
                        errors: {
                            user_program_id: `${playerLabel}: Enrollment and batch must belong to the same academy, branch and program.`,
                        },
                    },
                    { status: 400 }
                );
            }
        }

        // Check whether any selected player/enrollment already has an active batch assignment in ANY batch
        const admissionPlayerIds = [
            ...new Set(
                enrollments
                    .map((row) => Number(row.admission_players_id))
                    .filter((num) => Number.isInteger(num) && num > 0)
            ),
        ];
        let existingSql = `
            SELECT
                bp.id,
                bp.batch_id,
                bp.user_program_id,
                up.admission_players_id,
                b.batch_name,
                b.batch_code,
                ap.first_name,
                ap.last_name
             FROM cst_batch_players bp
             INNER JOIN cst_batches b ON b.id = bp.batch_id
             INNER JOIN cst_user_programs up ON up.id = bp.user_program_id
             INNER JOIN cst_admission_players ap ON ap.id = up.admission_players_id
             WHERE bp.status = 'Active'
               AND (bp.end_date IS NULL OR bp.end_date >= ?)
               AND (bp.user_program_id IN (${placeholders})`;
        const existingParams = [start_date, ...targetIds];
        if (admissionPlayerIds.length > 0) {
            existingSql += ` OR up.admission_players_id IN (${admissionPlayerIds.map(() => "?").join(",")})`;
            existingParams.push(...admissionPlayerIds);
        }
        existingSql += `) LIMIT 1 FOR UPDATE`;

        const [existingAssignments] = await connection.query(existingSql, existingParams);

        if (existingAssignments.length > 0) {
            const conflict = existingAssignments[0];
            const conflictName =
                [conflict.first_name, conflict.last_name].filter(Boolean).join(" ").trim() ||
                "Selected player";
            const conflictBatch = conflict.batch_code
                ? `${conflict.batch_name} (${conflict.batch_code})`
                : conflict.batch_name;
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: `${conflictName} is already added in batch "${conflictBatch}". Transfer or remove before assigning another batch.`,
                    errors: {
                        user_program_id: `${conflictName} is already added in batch "${conflictBatch}".`,
                    },
                    data: conflict,
                },
                { status: 409 }
            );
        }

        if (status === "Active") {
            const [counts] = await connection.query(
                `SELECT COUNT(*) AS total
                 FROM cst_batch_players
                 WHERE batch_id = ? AND status = 'Active' AND (end_date IS NULL OR end_date >= CURDATE())`,
                [batch_id]
            );

            const currentActive = Number(counts[0].total || 0);
            const maxPlayers = Number(batch.max_players || 0);
            const remainingSeats = Math.max(0, maxPlayers - currentActive);

            if (targetIds.length > remainingSeats) {
                await connection.rollback();
                const capacityMsg =
                    remainingSeats === 0
                        ? "Batch is full. No seats are available."
                        : `Only ${remainingSeats} seat${remainingSeats === 1 ? "" : "s"} remaining in ${batch.batch_name} (${currentActive}/${maxPlayers} filled), cannot add ${targetIds.length} players.`;
                return NextResponse.json(
                    {
                        success: false,
                        message: capacityMsg,
                        errors: { batch_id: capacityMsg },
                    },
                    { status: 409 }
                );
            }
        }

        // Preload first active coach once if 1:1 sync needed
        let batchCoachId = null;
        if (Number(batch.program_id) === 1 || enrollments.some((e) => Number(e.program_id) === 1)) {
            const [bCoaches] = await connection.query(
                `SELECT coach_user_id FROM cst_batch_coaches WHERE batch_id = ? AND status = 1 AND is_deleted = 0 ORDER BY id ASC LIMIT 1`,
                [batch_id]
            );
            if (bCoaches.length > 0) {
                batchCoachId = bCoaches[0].coach_user_id;
            }
        }

        const trainingDays = batch.training_days
            ? (Array.isArray(batch.training_days) ? batch.training_days.join(",") : String(batch.training_days))
            : "Monday,Wednesday,Friday";
        const sTime = batch.start_time ? String(batch.start_time).slice(0, 8) : "07:00:00";
        const eTime = batch.end_time ? String(batch.end_time).slice(0, 8) : "08:00:00";

        const insertedRows = [];
        for (const reqId of targetIds) {
            const enrollment = enrollmentById.get(reqId);
            const [result] = await connection.query(
                `INSERT INTO cst_batch_players (
                    batch_id,
                    user_program_id,
                    start_date,
                    end_date,
                    status,
                    remarks
                ) VALUES (?, ?, ?, ?, ?, ?)`,
                [batch_id, reqId, start_date, end_date, status, remarks]
            );

            insertedRows.push({
                id: result.insertId,
                batch_id: Number(batch_id),
                user_program_id: reqId,
                start_date,
                end_date,
                status,
            });

            if (Number(batch.program_id) === 1 || Number(enrollment.program_id) === 1) {
                try {
                    await syncIndividualTrainingOnEnrollment({
                        connection,
                        academyId: batch.academy_id,
                        branchId: batch.branch_id,
                        userProgramId: reqId,
                        startDate: start_date,
                        endDate: end_date,
                        coachUserId: batchCoachId,
                        trainingDays,
                        startTime: sTime,
                        endTime: eTime,
                        status: status === "Active" ? "Active" : "On Hold",
                        remarks: `Auto-updated from batch ${batch.batch_name || ""} (${batch.batch_code || ""})`,
                    });
                } catch (itErr) {
                    console.error("Batch player individual training auto-sync error:", itErr);
                }
            }
        }

        await connection.commit();

        return NextResponse.json(
            {
                success: true,
                message:
                    insertedRows.length === 1
                        ? "Player assigned to batch successfully"
                        : `${insertedRows.length} players assigned to batch successfully`,
                added_count: insertedRows.length,
                data: isBulk ? insertedRows : insertedRows[0],
            },
            { status: 201 }
        );
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("POST batch players error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to assign player to batch", error: error.message },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// PUT: Update a batch player assignment
export async function PUT(request) {
    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (authUser.isPlayer) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Players cannot update batch assignments" },
                { status: 403 }
            );
        }

        const body = await request.json();
        const {
            id,
            batch_id,
            user_program_id,
            start_date,
            end_date,
            status,
            remarks,
        } = body;

        const errors = {};
        if (!id) {
            return NextResponse.json(
                { success: false, message: "Assignment id is required" },
                { status: 400 }
            );
        }

        if (batch_id !== undefined && !batch_id) {
            errors.batch_id = "Training batch is required.";
        }
        if (user_program_id !== undefined && !user_program_id) {
            errors.user_program_id = "Enrolled player is required.";
        }
        if (start_date !== undefined && !start_date) {
            errors.start_date = "Start date is required.";
        }
        if (status && !VALID_STATUSES.includes(status)) {
            errors.status = "Invalid player assignment status.";
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                { success: false, message: Object.values(errors)[0], errors },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT bp.*, b.academy_id, b.branch_id
             FROM cst_batch_players bp
             INNER JOIN cst_batches b ON b.id = bp.batch_id
             WHERE bp.id = ?
             FOR UPDATE`,
            [id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return NextResponse.json({ success: false, message: "Batch player assignment not found" }, { status: 404 });
        }

        const old = rows[0];

        // Tenant authorization check on current assignment
        if (!isAuthorizedForBatch(authUser, { academy_id: old.academy_id, branch_id: old.branch_id })) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Access denied: You are not authorized to update this assignment" },
                { status: 403 }
            );
        }

        const updated = {
            batch_id: batch_id ?? old.batch_id,
            user_program_id: user_program_id ?? old.user_program_id,
            start_date: start_date ?? old.start_date,
            end_date: end_date === undefined ? old.end_date : end_date || null,
            status: status ?? old.status,
            remarks: remarks === undefined ? old.remarks : remarks,
        };

        if (updated.end_date && updated.end_date < updated.start_date) {
            await connection.rollback();
            return NextResponse.json({
                success: false,
                message: "end_date cannot be before start_date",
                errors: { end_date: "End date cannot be earlier than start date." }
            }, { status: 400 });
        }

        const [batches] = await connection.query(
            `SELECT id, academy_id, branch_id, program_id, max_players, batch_name, batch_code, training_days, start_time, end_time
             FROM cst_batches
             WHERE id = ? AND status = 1 AND is_deleted = 0
             FOR UPDATE`,
            [updated.batch_id]
        );

        if (batches.length === 0) {
            await connection.rollback();
            return NextResponse.json({
                success: false,
                message: "Active batch not found",
                errors: { batch_id: "Active batch not found." }
            }, { status: 404 });
        }

        const batch = batches[0];

        // Verify target batch permissions if batch was changed
        if (!isAuthorizedForBatch(authUser, batch)) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Access denied: Target batch belongs to an unauthorized branch/academy" },
                { status: 403 }
            );
        }

        const [enrollments] = await connection.query(
            `SELECT
                up.id,
                up.program_id,
                up.branch_id,
                up.status AS enrollment_status,
                up.is_deleted AS enrollment_is_deleted,
                ap.status AS player_status,
                ap.is_deleted AS player_is_deleted,
                p.academy_id AS program_academy_id
             FROM cst_user_programs up
             INNER JOIN cst_admission_players ap ON ap.id = up.admission_players_id
             INNER JOIN cst_programs p ON p.id = up.program_id
             WHERE up.id = ?`,
            [updated.user_program_id]
        );

        if (enrollments.length === 0) {
            await connection.rollback();
            return NextResponse.json({
                success: false,
                message: "Player program enrollment not found",
                errors: { user_program_id: "Player program enrollment not found." }
            }, { status: 404 });
        }

        const enrollment = enrollments[0];

        if (
            Number(enrollment.enrollment_is_deleted) === 1 ||
            Number(enrollment.enrollment_status) !== 1 ||
            Number(enrollment.player_is_deleted) === 1 ||
            Number(enrollment.player_status) !== 1
        ) {
            await connection.rollback();
            return NextResponse.json({
                success: false,
                message: "Player or enrollment is inactive",
                errors: { user_program_id: "Player or enrollment is inactive." }
            }, { status: 400 });
        }

        if (
            Number(enrollment.program_id) !== Number(batch.program_id) ||
            Number(enrollment.branch_id) !== Number(batch.branch_id) ||
            Number(enrollment.program_academy_id) !== Number(batch.academy_id)
        ) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: "Player enrollment and batch must belong to the same academy, branch and program",
                    errors: { user_program_id: "Player enrollment and batch must belong to the same academy, branch and program." }
                },
                { status: 400 }
            );
        }

        if (updated.status === "Active") {
            const [duplicateRows] = await connection.query(
                `SELECT id
                 FROM cst_batch_players
                 WHERE user_program_id = ? AND id <> ? AND status = 'Active' AND (end_date IS NULL OR end_date >= ?)
                 LIMIT 1`,
                [updated.user_program_id, id, updated.start_date]
            );

            if (duplicateRows.length > 0) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: "This enrollment already has another active batch assignment",
                        errors: { user_program_id: "This enrollment already has another active batch assignment." }
                    },
                    { status: 409 }
                );
            }

            const [counts] = await connection.query(
                `SELECT COUNT(*) AS total
                 FROM cst_batch_players
                 WHERE batch_id = ? AND id <> ? AND status = 'Active' AND (end_date IS NULL OR end_date >= CURDATE())`,
                [updated.batch_id, id]
            );

            if (Number(counts[0].total) >= Number(batch.max_players)) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: "Batch is full. No seats are available.",
                        errors: { batch_id: "Batch is full. No seats are available." }
                    },
                    { status: 409 }
                );
            }
        }

        await connection.query(
            `UPDATE cst_batch_players
             SET batch_id = ?, user_program_id = ?, start_date = ?, end_date = ?, status = ?, remarks = ?
             WHERE id = ?`,
            [
                updated.batch_id,
                updated.user_program_id,
                updated.start_date,
                updated.end_date,
                updated.status,
                updated.remarks,
                id,
            ]
        );

        // Auto-sync into cst_individual_training if batch or enrollment is program_id 1 (One-on-One 1:1)
        if (Number(batch.program_id) === 1 || Number(enrollment.program_id) === 1) {
            try {
                let batchCoachId = null;
                const [bCoaches] = await connection.query(
                    `SELECT coach_user_id FROM cst_batch_coaches WHERE batch_id = ? AND status = 1 AND is_deleted = 0 ORDER BY id ASC LIMIT 1`,
                    [updated.batch_id]
                );
                if (bCoaches.length > 0) {
                    batchCoachId = bCoaches[0].coach_user_id;
                }

                const trainingDays = batch.training_days
                    ? (Array.isArray(batch.training_days) ? batch.training_days.join(",") : String(batch.training_days))
                    : "Monday,Wednesday,Friday";
                const sTime = batch.start_time ? String(batch.start_time).slice(0, 8) : "07:00:00";
                const eTime = batch.end_time ? String(batch.end_time).slice(0, 8) : "08:00:00";

                await syncIndividualTrainingOnEnrollment({
                    connection,
                    academyId: batch.academy_id,
                    branchId: batch.branch_id,
                    userProgramId: updated.user_program_id,
                    startDate: updated.start_date,
                    endDate: updated.end_date,
                    coachUserId: batchCoachId,
                    trainingDays,
                    startTime: sTime,
                    endTime: eTime,
                    status: updated.status === "Active" ? "Active" : "On Hold",
                    remarks: `Auto-updated from batch ${batch.batch_name || ""} (${batch.batch_code || ""})`,
                });
            } catch (itErr) {
                console.error("Batch player individual training auto-sync error:", itErr);
            }
        }

        await connection.commit();

        return NextResponse.json({
            success: true,
            message: "Batch player assignment updated successfully",
        });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("PUT batch players error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update batch player assignment", error: error.message },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// DELETE: Mark player as Left, preserving assignment history
export async function DELETE(request) {
    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (authUser.isPlayer) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Players cannot delete batch assignments" },
                { status: 403 }
            );
        }

        const { searchParams } = new URL(request.url);
        const id = searchParams.get("id");

        if (!id) {
            return NextResponse.json(
                { success: false, message: "Assignment id is required" },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();

        const [rows] = await connection.query(
            `SELECT bp.id, bp.status, b.academy_id, b.branch_id
             FROM cst_batch_players bp
             INNER JOIN cst_batches b ON b.id = bp.batch_id
             WHERE bp.id = ?`,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Batch player assignment not found" },
                { status: 404 }
            );
        }

        const target = rows[0];

        // Tenant authorization check
        if (!isAuthorizedForBatch(authUser, { academy_id: target.academy_id, branch_id: target.branch_id })) {
            return NextResponse.json(
                { success: false, message: "Access denied: You are not authorized to modify this assignment" },
                { status: 403 }
            );
        }

        if (target.status !== "Active") {
            return NextResponse.json(
                { success: false, message: "Only active assignments can be removed" },
                { status: 409 }
            );
        }

        await connection.query(
            `UPDATE cst_batch_players
             SET status = 'Left', end_date = COALESCE(end_date, CURDATE())
             WHERE id = ?`,
            [id]
        );

        return NextResponse.json({
            success: true,
            message: "Player removed from batch successfully",
        });
    } catch (error) {
        console.error("DELETE batch players error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to remove player from batch", error: error.message },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
