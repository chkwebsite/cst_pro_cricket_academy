import pool from "./db.js";
import {
    EXTERNAL_BOOKING_STATUSES,
    checkExternalGroundAvailability,
    ensureExternalGroundSchema,
    generateUniqueBookingReference,
    isValidTimeRange,
    normalizeTimeString,
} from "./external-grounds.js";
import {
    dispatchExternalGroundStatusNotifications,
    dispatchNewExternalGroundBookingNotifications,
} from "./external-ground-notifications.js";

const BASE_BOOKING_SELECT = `
    SELECT
        eb.*,
        DATE_FORMAT(eb.booking_date, '%Y-%m-%d') AS booking_date_iso,
        TIME_FORMAT(eb.start_time, '%H:%i:%s') AS start_time_str,
        TIME_FORMAT(eb.end_time, '%H:%i:%s') AS end_time_str,
        a.academy_name,
        a.phone AS academy_phone,
        a.email AS academy_email,
        b.branch_name,
        b.phone AS branch_phone,
        b.email AS branch_email,
        eg.ground_code,
        eg.ground_name,
        eg.owner_name,
        eg.owner_mobile,
        eg.alternate_mobile,
        eg.owner_email,
        eg.address AS ground_address,
        eg.city AS ground_city,
        eg.state AS ground_state,
        eg.ground_type,
        eg.pitch_type,
        eg.facilities AS ground_facilities,
        eg.ground_charges,
        eg.hourly_charges,
        eg.match_charges,
        eg.ground_image,
        m.match_no,
        m.match_type,
        DATE_FORMAT(m.match_date, '%Y-%m-%d') AS match_date_str,
        m.status AS match_status,
        m.external_booking_status AS match_external_booking_status,
        t.tournament_name,
        CONCAT_WS(' ', reqU.first_name, reqU.last_name) AS requested_by_name,
        reqU.email AS requested_by_email,
        reqU.phone AS requested_by_phone,
        CONCAT_WS(' ', mgrU.first_name, mgrU.last_name) AS managed_by_name
    FROM cst_external_ground_bookings eb
    LEFT JOIN cst_academy a ON a.id = eb.academy_id
    LEFT JOIN cst_branch b ON b.id = eb.branch_id
    LEFT JOIN cst_external_grounds eg ON eg.id = eb.external_ground_id
    LEFT JOIN cst_matches m ON m.id = eb.match_id
    LEFT JOIN cst_tournaments t ON t.id = COALESCE(eb.tournament_id, m.tournament_id)
    LEFT JOIN cst_users reqU ON reqU.id = eb.requested_by
    LEFT JOIN cst_users mgrU ON mgrU.id = eb.managed_by
`;

export function normalizeBookingRow(row) {
    if (!row) return null;
    return {
        ...row,
        booking_date: row.booking_date_iso || String(row.booking_date || "").slice(0, 10),
        start_time: row.start_time_str || row.start_time,
        end_time: row.end_time_str || row.end_time,
        ground_charges: Number(row.ground_charges || 0),
        hourly_charges: Number(row.hourly_charges || 0),
        match_charges: Number(row.match_charges || 0),
    };
}

export async function fetchExternalBookingById(bookingId, connectionOrPool = pool) {
    await ensureExternalGroundSchema(connectionOrPool);
    const [rows] = await connectionOrPool.query(
        `${BASE_BOOKING_SELECT} WHERE eb.id = ? LIMIT 1`,
        [Number(bookingId)]
    );
    if (rows.length === 0) return null;
    return normalizeBookingRow(rows[0]);
}

export async function fetchExternalBookingLogs(bookingId, connectionOrPool = pool) {
    const [logs] = await connectionOrPool.query(
        `SELECT l.*,
                CONCAT_WS(' ', u.first_name, u.last_name) AS updated_by_name,
                u.user_type AS updated_by_role
         FROM cst_external_ground_booking_logs l
         LEFT JOIN cst_users u ON u.id = l.updated_by
         WHERE l.booking_id = ?
         ORDER BY l.created_at DESC, l.id DESC`,
        [Number(bookingId)]
    );
    return logs;
}

export function userCanViewBooking(user, booking) {
    if (!user || !booking) return false;
    if (user.isSuperAdmin) return true;
    if (Number(booking.academy_id) !== Number(user.academy_id)) return false;
    if (user.isBranchAdmin && user.branch_id && booking.branch_id) {
        return Number(booking.branch_id) === Number(user.branch_id);
    }
    return true;
}

/**
 * Queries external ground bookings with role-based tenant isolation and filters.
 */
export async function listExternalGroundBookings(user, searchParams) {
    await ensureExternalGroundSchema(pool);

    const conditions = ["1=1"];
    const params = [];

    if (!user.isSuperAdmin) {
        if (!user.academy_id) {
            return { bookings: [], summary: { total: 0, pending: 0, confirmed: 0, rejected: 0, cancelled: 0 } };
        }
        conditions.push("eb.academy_id = ?");
        params.push(Number(user.academy_id));
        if (user.isBranchAdmin && user.branch_id) {
            conditions.push("eb.branch_id = ?");
            params.push(Number(user.branch_id));
        }
    } else {
        const academyId = searchParams.get("academy_id");
        if (academyId && academyId !== "all") {
            conditions.push("eb.academy_id = ?");
            params.push(Number(academyId));
        }
        const branchId = searchParams.get("branch_id");
        if (branchId && branchId !== "all") {
            conditions.push("eb.branch_id = ?");
            params.push(Number(branchId));
        }
    }

    const groundId = searchParams.get("external_ground_id");
    if (groundId && groundId !== "all") {
        conditions.push("eb.external_ground_id = ?");
        params.push(Number(groundId));
    }

    const statusParam = String(searchParams.get("booking_status") || "").trim();
    if (statusParam && statusParam !== "all") {
        const list = statusParam.split(",").map((s) => s.trim()).filter(Boolean);
        if (list.length === 1) {
            conditions.push("eb.booking_status = ?");
            params.push(list[0]);
        } else if (list.length > 1) {
            conditions.push(`eb.booking_status IN (${list.map(() => "?").join(",")})`);
            params.push(...list);
        }
    }

    const bookingDate = String(searchParams.get("booking_date") || "").trim();
    if (bookingDate) {
        conditions.push("eb.booking_date = ?");
        params.push(bookingDate.slice(0, 10));
    }

    const fromDate = String(searchParams.get("from_date") || "").trim();
    if (fromDate) {
        conditions.push("eb.booking_date >= ?");
        params.push(fromDate.slice(0, 10));
    }

    const toDate = String(searchParams.get("to_date") || "").trim();
    if (toDate) {
        conditions.push("eb.booking_date <= ?");
        params.push(toDate.slice(0, 10));
    }

    const matchId = searchParams.get("match_id");
    if (matchId) {
        conditions.push("eb.match_id = ?");
        params.push(Number(matchId));
    }

    const search = String(searchParams.get("search") || "").trim();
    if (search) {
        conditions.push(
            `(eb.booking_reference LIKE ? OR eg.ground_name LIKE ? OR a.academy_name LIKE ? OR m.match_no LIKE ? OR b.branch_name LIKE ?)`
        );
        const like = `%${search}%`;
        params.push(like, like, like, like, like);
    }

    const [rows] = await pool.query(
        `${BASE_BOOKING_SELECT}
         WHERE ${conditions.join(" AND ")}
         ORDER BY eb.created_at DESC, eb.id DESC`,
        params
    );

    const bookings = rows.map(normalizeBookingRow);
    const summary = bookings.reduce(
        (acc, b) => {
            acc.total += 1;
            const s = String(b.booking_status || "");
            if (s === "Pending") acc.pending += 1;
            else if (s === "Confirmed") acc.confirmed += 1;
            else if (s === "Rejected") acc.rejected += 1;
            else if (s === "Cancelled") acc.cancelled += 1;
            else acc.in_progress += 1;
            return acc;
        },
        { total: 0, pending: 0, in_progress: 0, confirmed: 0, rejected: 0, cancelled: 0 }
    );

    return { bookings, summary };
}

/**
 * Transactionally creates a new external ground booking request after verifying
 * server-side tenant scope and slot availability across ALL academies.
 */
export async function createExternalGroundBookingRequest({
    user,
    payload,
    idempotencyKey = null,
}) {
    await ensureExternalGroundSchema(pool);

    const externalGroundId = Number(payload?.external_ground_id || 0);
    const matchId = payload?.match_id ? Number(payload.match_id) : null;
    const tournamentId = payload?.tournament_id ? Number(payload.tournament_id) : null;
    const bookingDate = String(payload?.booking_date || "").trim().slice(0, 10);
    const startTime = normalizeTimeString(payload?.start_time);
    const endTime = normalizeTimeString(payload?.end_time);

    if (!externalGroundId) {
        return { ok: false, status: 400, message: "Please select an external ground." };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
        return { ok: false, status: 400, message: "Valid booking date is required." };
    }
    if (!startTime || !endTime || !isValidTimeRange(startTime, endTime)) {
        return { ok: false, status: 400, message: "Valid start and end times are required." };
    }

    const academyId = user.isSuperAdmin
        ? Number(payload?.academy_id || user.academy_id || 0)
        : Number(user.academy_id || 0);
    if (!academyId) {
        return { ok: false, status: 400, message: "Academy ID is required." };
    }

    let branchId = user.isBranchAdmin && user.branch_id
        ? Number(user.branch_id)
        : (payload?.branch_id ? Number(payload.branch_id) : null);

    const connection = await pool.getConnection();
    let bookingId;
    try {
        await connection.beginTransaction();

        if (branchId) {
            const [brRows] = await connection.query(
                `SELECT id, academy_id FROM cst_branch WHERE id = ? AND is_deleted = 0 LIMIT 1`,
                [branchId]
            );
            if (brRows.length === 0 || Number(brRows[0].academy_id) !== academyId) {
                await connection.rollback();
                return { ok: false, status: 403, message: "Selected branch does not belong to this academy." };
            }
        }

        let resolvedTournamentId = tournamentId;
        if (matchId) {
            const [matchRows] = await connection.query(
                `SELECT id, academy_id, branch_id, tournament_id FROM cst_matches WHERE id = ? AND is_deleted = 0 LIMIT 1 FOR UPDATE`,
                [matchId]
            );
            if (matchRows.length === 0) {
                await connection.rollback();
                return { ok: false, status: 404, message: "Linked match not found." };
            }
            const m = matchRows[0];
            if (Number(m.academy_id) !== academyId) {
                await connection.rollback();
                return { ok: false, status: 403, message: "Match does not belong to your academy." };
            }
            if (user.isBranchAdmin && user.branch_id && m.branch_id && Number(m.branch_id) !== Number(user.branch_id)) {
                await connection.rollback();
                return { ok: false, status: 403, message: "Match does not belong to your branch." };
            }
            if (!branchId && m.branch_id) branchId = Number(m.branch_id);
            if (!resolvedTournamentId && m.tournament_id) resolvedTournamentId = Number(m.tournament_id);

            const [existingMatchBooking] = await connection.query(
                `SELECT id, booking_reference, booking_status
                 FROM cst_external_ground_bookings
                 WHERE match_id = ? AND booking_status NOT IN ('Rejected','Cancelled')
                 LIMIT 1 FOR UPDATE`,
                [matchId]
            );
            if (existingMatchBooking.length > 0) {
                await connection.rollback();
                return {
                    ok: false,
                    status: 409,
                    message: `Match already has an active external ground booking (${existingMatchBooking[0].booking_reference}).`,
                };
            }
        }

        const availability = await checkExternalGroundAvailability(connection, {
            externalGroundId,
            bookingDate,
            startTime,
            endTime,
            excludeMatchId: matchId,
            forUpdate: true,
        });

        if (!availability.found || Number(availability.ground.status) !== 1) {
            await connection.rollback();
            return {
                ok: false,
                status: availability.found ? 400 : 404,
                message: availability.found ? "Selected external ground is inactive." : "External ground not found.",
            };
        }

        if (!availability.available) {
            await connection.rollback();
            const c = availability.conflicts[0];
            return {
                ok: false,
                status: 409,
                message:
                    c?.booking_status === "Confirmed"
                        ? "This ground is already booked by another academy for the selected time slot."
                        : "This ground already has an overlapping pending/active booking request for the selected time slot.",
                conflicts: availability.conflicts,
            };
        }

        const bookingReference = await generateUniqueBookingReference(connection);
        const [ins] = await connection.query(
            `INSERT INTO cst_external_ground_bookings (
               booking_reference, academy_id, branch_id, external_ground_id,
               match_id, tournament_id, booking_date, start_time, end_time,
               requested_by, booking_status, management_remarks
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
            [
                bookingReference,
                academyId,
                branchId,
                externalGroundId,
                matchId,
                resolvedTournamentId,
                bookingDate,
                startTime,
                endTime,
                user.id,
                payload?.remarks ? String(payload.remarks).trim() : null,
            ]
        );
        bookingId = ins.insertId;

        await connection.query(
            `INSERT INTO cst_external_ground_booking_logs (booking_id, old_status, new_status, remarks, updated_by)
             VALUES (?, NULL, 'Pending', ?, ?)`,
            [bookingId, "Booking request submitted", user.id]
        );

        if (matchId) {
            await connection.query(
                `UPDATE cst_matches
                 SET ground_source = 'external',
                     external_ground_id = ?,
                     external_booking_id = ?,
                     external_booking_status = 'Pending',
                     match_end_time = ?
                 WHERE id = ?`,
                [externalGroundId, bookingId, endTime, matchId]
            );
        }

        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    const notificationResult = await dispatchNewExternalGroundBookingNotifications({
        bookingId,
        actorUserId: user.id,
        idempotencyKey,
    });

    const booking = await fetchExternalBookingById(bookingId);
    return {
        ok: true,
        status: 201,
        booking,
        notifications: notificationResult,
    };
}

/**
 * Super Admin ONLY: updates booking status, logs change, synchronizes cst_matches,
 * rechecks conflicts before confirmation, and notifies requesting academy.
 */
export async function transitionExternalGroundBookingStatus({
    bookingId,
    user,
    newStatus,
    remarks = null,
    rejectionReason = null,
}) {
    if (!user?.isSuperAdmin) {
        return {
            ok: false,
            status: 403,
            message: "Forbidden: Only Super Admin can update external ground booking status.",
        };
    }

    const cleanStatus = String(newStatus || "").trim();
    if (!EXTERNAL_BOOKING_STATUSES.includes(cleanStatus)) {
        return {
            ok: false,
            status: 400,
            message: `Invalid booking status. Allowed: ${EXTERNAL_BOOKING_STATUSES.join(", ")}`,
        };
    }

    const cleanRemarks = remarks !== undefined && remarks !== null ? String(remarks).trim() : null;
    const cleanRejection =
        rejectionReason !== undefined && rejectionReason !== null
            ? String(rejectionReason).trim()
            : null;

    if (cleanStatus === "Rejected" && !cleanRejection && !cleanRemarks) {
        return {
            ok: false,
            status: 400,
            message: "Please provide a rejection reason or management remarks when rejecting a booking.",
        };
    }

    await ensureExternalGroundSchema(pool);
    const connection = await pool.getConnection();
    let oldStatus;
    try {
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT * FROM cst_external_ground_bookings WHERE id = ? LIMIT 1 FOR UPDATE`,
            [Number(bookingId)]
        );
        if (rows.length === 0) {
            await connection.rollback();
            return { ok: false, status: 404, message: "Booking request not found." };
        }
        const current = rows[0];
        oldStatus = current.booking_status;

        // Recheck slot availability before confirming or marking availability confirmed
        if (cleanStatus === "Confirmed" || cleanStatus === "Availability Confirmed") {
            const availability = await checkExternalGroundAvailability(connection, {
                externalGroundId: current.external_ground_id,
                bookingDate: current.booking_date,
                startTime: current.start_time,
                endTime: current.end_time,
                excludeBookingId: current.id,
                forUpdate: true,
            });

            if (cleanStatus === "Confirmed" && availability.hasConfirmedConflict) {
                await connection.rollback();
                const c = availability.conflicts.find((x) => x.booking_status === "Confirmed");
                return {
                    ok: false,
                    status: 409,
                    message: `Cannot confirm: another Confirmed booking (${c?.booking_reference}) already exists for ${c?.academy_name} on this time slot.`,
                    conflicts: availability.conflicts,
                };
            }
        }

        const nextRejectionReason =
            cleanStatus === "Rejected"
                ? cleanRejection || cleanRemarks || current.rejection_reason
                : cleanRejection ?? current.rejection_reason;

        const nextRemarks = cleanRemarks !== null ? cleanRemarks : current.management_remarks;

        await connection.query(
            `UPDATE cst_external_ground_bookings
             SET booking_status = ?,
                 management_remarks = ?,
                 rejection_reason = ?,
                 managed_by = ?,
                 managed_at = NOW()
             WHERE id = ?`,
            [cleanStatus, nextRemarks, nextRejectionReason, user.id, Number(bookingId)]
        );

        await connection.query(
            `INSERT INTO cst_external_ground_booking_logs (booking_id, old_status, new_status, remarks, updated_by)
             VALUES (?, ?, ?, ?, ?)`,
            [
                Number(bookingId),
                oldStatus,
                cleanStatus,
                cleanStatus === "Rejected"
                    ? nextRejectionReason || nextRemarks || "Booking rejected"
                    : nextRemarks || `Status updated from ${oldStatus} to ${cleanStatus}`,
                user.id,
            ]
        );

        if (current.match_id) {
            await connection.query(
                `UPDATE cst_matches
                 SET external_booking_status = ?,
                     external_ground_id = COALESCE(external_ground_id, ?),
                     external_booking_id = ?
                 WHERE id = ?`,
                [cleanStatus, current.external_ground_id, current.id, current.match_id]
            );
        }

        await connection.query(
            `UPDATE cst_matches
             SET external_booking_status = ?
             WHERE external_booking_id = ?`,
            [cleanStatus, current.id]
        );

        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    const notifications =
        oldStatus !== cleanStatus
            ? await dispatchExternalGroundStatusNotifications({
                  bookingId: Number(bookingId),
                  oldStatus,
                  newStatus: cleanStatus,
                  remarks: cleanRemarks,
                  rejectionReason: cleanRejection,
                  actorUserId: user.id,
              })
            : { inAppInserted: 0, emailOutcome: null };

    const booking = await fetchExternalBookingById(bookingId);
    const logs = await fetchExternalBookingLogs(bookingId);

    return {
        ok: true,
        status: 200,
        booking,
        logs,
        notifications,
    };
}
