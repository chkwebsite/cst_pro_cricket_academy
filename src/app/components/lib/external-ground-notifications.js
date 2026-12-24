import pool from "./db.js";
import { ensureExternalGroundSchema } from "./external-grounds.js";
import {
    notifySuperAdminsExternalGroundBooking,
    notifyAcademyExternalGroundBookingStatus,
} from "./email";

function formatShortTime(timeStr) {
    const raw = String(timeStr || "").trim();
    if (!raw) return "";
    const parts = raw.split(":");
    if (parts.length < 2) return raw;
    const h = Number(parts[0]);
    const m = parts[1].padStart(2, "0");
    if (!Number.isFinite(h)) return raw;
    const suffix = h >= 12 ? "PM" : "AM";
    return `${String(h % 12 || 12).padStart(2, "0")}:${m} ${suffix}`;
}

/**
 * Fetches all active, non-deleted Super Admin user IDs dynamically.
 */
export async function getSuperAdminUserIds(connectionOrPool = pool) {
    const [rows] = await connectionOrPool.query(
        `SELECT DISTINCT u.id
         FROM cst_users u
         LEFT JOIN cst_roles r ON LOWER(TRIM(r.role_name)) = LOWER(TRIM(u.user_type))
         LEFT JOIN cst_role_permissions rp ON rp.role_id = r.id
         LEFT JOIN cst_permissions p ON p.id = rp.permission_id
         WHERE u.is_deleted = 0
           AND u.status = 1
           AND (
             LOWER(REPLACE(TRIM(COALESCE(u.user_type, '')), '_', ' ')) IN ('super admin', 'superadmin')
             OR p.permission_name = 'super_pawer_all'
           )`
    );
    return rows.map((r) => Number(r.id)).filter((id) => Number.isFinite(id) && id > 0);
}

/**
 * Fetches academy/branch admin + requester user IDs to notify on status updates.
 */
export async function getAcademyBookingRecipientUserIds(
    connectionOrPool = pool,
    { academyId, branchId = null, requestedBy = null }
) {
    const ids = new Set();
    if (requestedBy && Number(requestedBy) > 0) {
        ids.add(Number(requestedBy));
    }
    if (academyId) {
        const [rows] = await connectionOrPool.query(
            `SELECT id, branch_id, user_type
             FROM cst_users
             WHERE academy_id = ?
               AND is_deleted = 0
               AND status = 1
               AND (
                 LOWER(REPLACE(TRIM(COALESCE(user_type, '')), '_', ' ')) LIKE '%academy admin%'
                 OR LOWER(REPLACE(TRIM(COALESCE(user_type, '')), '_', ' ')) LIKE '%branch admin%'
               )`,
            [academyId]
        );
        for (const row of rows) {
            const type = String(row.user_type || "").toLowerCase();
            if (type.includes("branch") && branchId && row.branch_id && Number(row.branch_id) !== Number(branchId)) {
                continue;
            }
            ids.add(Number(row.id));
        }
    }
    return Array.from(ids);
}

/**
 * Inserts notifications idempotently using (recipient_user_id, dedup_key).
 */
export async function insertIdempotentNotifications(connectionOrPool = pool, notifications = []) {
    await ensureExternalGroundSchema(connectionOrPool);
    let inserted = 0;
    for (const item of notifications) {
        if (!item?.recipientUserId) continue;
        const [res] = await connectionOrPool.query(
            `INSERT IGNORE INTO cst_notifications
             (recipient_user_id, academy_id, branch_id, title, message, notification_type, reference_type, reference_id, action_url, dedup_key, is_read)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
            [
                Number(item.recipientUserId),
                item.academyId ? Number(item.academyId) : null,
                item.branchId ? Number(item.branchId) : null,
                String(item.title || "Notification").slice(0, 191),
                String(item.message || ""),
                String(item.notificationType || "external_ground_booking").slice(0, 64),
                item.referenceType ? String(item.referenceType).slice(0, 64) : null,
                item.referenceId ? Number(item.referenceId) : null,
                item.actionUrl ? String(item.actionUrl).slice(0, 255) : null,
                item.dedupKey ? String(item.dedupKey).slice(0, 150) : null,
            ]
        );
        inserted += Number(res?.affectedRows || 0);
    }
    return inserted;
}

/**
 * Dispatches both in-app notifications and email to Super Admins when a new
 * external ground booking request is created. Failures are caught and logged
 * so booking/match persistence is never lost.
 */
export async function dispatchNewExternalGroundBookingNotifications({
    bookingId,
    actorUserId = null,
    idempotencyKey = null,
}) {
    const result = { inAppInserted: 0, emailOutcome: null };
    try {
        await ensureExternalGroundSchema(pool);
        const [rows] = await pool.query(
            `SELECT
               eb.id,
               eb.booking_reference,
               eb.academy_id,
               eb.branch_id,
               DATE_FORMAT(eb.booking_date, '%Y-%m-%d') AS booking_date,
               TIME_FORMAT(eb.start_time, '%H:%i:%s') AS start_time,
               TIME_FORMAT(eb.end_time, '%H:%i:%s') AS end_time,
               eb.booking_status,
               a.academy_name,
               b.branch_name,
               eg.ground_name,
               m.match_no
             FROM cst_external_ground_bookings eb
             LEFT JOIN cst_academy a ON a.id = eb.academy_id
             LEFT JOIN cst_branch b ON b.id = eb.branch_id
             LEFT JOIN cst_external_grounds eg ON eg.id = eb.external_ground_id
             LEFT JOIN cst_matches m ON m.id = eb.match_id
             WHERE eb.id = ?
             LIMIT 1`,
            [bookingId]
        );
        const booking = rows[0];
        if (!booking) return result;

        const superAdminIds = await getSuperAdminUserIds(pool);
        const dedupBase = idempotencyKey
            ? `egb_new_${booking.id}_${String(idempotencyKey).slice(0, 80)}`
            : `egb_new_${booking.id}_Pending`;

        const branchLabel = booking.branch_name ? ` (${booking.branch_name})` : "";
        const slot = `${formatShortTime(booking.start_time)} - ${formatShortTime(booking.end_time)}`;
        const message = `${booking.academy_name || "Academy"}${branchLabel} requested ${
            booking.ground_name || "External Ground"
        } on ${booking.booking_date} (${slot}) for ${booking.match_no || "Match"} [${booking.booking_reference}].`;

        result.inAppInserted = await insertIdempotentNotifications(
            pool,
            superAdminIds.map((uid) => ({
                recipientUserId: uid,
                academyId: booking.academy_id,
                branchId: booking.branch_id,
                title: "New External Ground Booking Request",
                message,
                notificationType: "external_ground_booking_request",
                referenceType: "external_ground_booking",
                referenceId: booking.id,
                actionUrl: `/next_panel/external-ground-bookings?bookingId=${booking.id}`,
                dedupKey: dedupBase,
            }))
        );
    } catch (err) {
        console.error("[ExternalGroundNotify] In-app notification error:", err);
    }

    try {
        result.emailOutcome = await notifySuperAdminsExternalGroundBooking({
            bookingId,
            actorUserId,
        });
    } catch (err) {
        console.error("[ExternalGroundNotify] Email notification error:", err);
        result.emailOutcome = { attempted: true, sent: false, error: err?.message || String(err) };
    }

    return result;
}

/**
 * Dispatches in-app notification and email to the requesting academy/branch when
 * Super Admin updates an external ground booking status.
 */
export async function dispatchExternalGroundStatusNotifications({
    bookingId,
    oldStatus,
    newStatus,
    remarks = null,
    rejectionReason = null,
    actorUserId = null,
}) {
    const result = { inAppInserted: 0, emailOutcome: null };
    try {
        await ensureExternalGroundSchema(pool);
        const [rows] = await pool.query(
            `SELECT
               eb.id,
               eb.booking_reference,
               eb.academy_id,
               eb.branch_id,
               eb.requested_by,
               DATE_FORMAT(eb.booking_date, '%Y-%m-%d') AS booking_date,
               TIME_FORMAT(eb.start_time, '%H:%i:%s') AS start_time,
               TIME_FORMAT(eb.end_time, '%H:%i:%s') AS end_time,
               eg.ground_name,
               m.match_no
             FROM cst_external_ground_bookings eb
             LEFT JOIN cst_external_grounds eg ON eg.id = eb.external_ground_id
             LEFT JOIN cst_matches m ON m.id = eb.match_id
             WHERE eb.id = ?
             LIMIT 1`,
            [bookingId]
        );
        const booking = rows[0];
        if (!booking) return result;

        const recipientIds = await getAcademyBookingRecipientUserIds(pool, {
            academyId: booking.academy_id,
            branchId: booking.branch_id,
            requestedBy: booking.requested_by,
        });

        const statusNote = rejectionReason
            ? ` Reason: ${rejectionReason}`
            : remarks
            ? ` Remarks: ${remarks}`
            : "";
        const message = `${booking.ground_name || "External Ground"} booking ${booking.booking_reference} (${booking.booking_date} ${formatShortTime(
            booking.start_time
        )} - ${formatShortTime(booking.end_time)}) is now ${newStatus}.${statusNote}`;

        result.inAppInserted = await insertIdempotentNotifications(
            pool,
            recipientIds.map((uid) => ({
                recipientUserId: uid,
                academyId: booking.academy_id,
                branchId: booking.branch_id,
                title: `External Ground Booking ${newStatus}`,
                message,
                notificationType: "external_ground_booking_status",
                referenceType: "external_ground_booking",
                referenceId: booking.id,
                actionUrl: `/next_panel/matches`,
                dedupKey: `egb_status_${booking.id}_${oldStatus || "none"}_${newStatus}`,
            }))
        );
    } catch (err) {
        console.error("[ExternalGroundNotify] Status in-app notification error:", err);
    }

    try {
        result.emailOutcome = await notifyAcademyExternalGroundBookingStatus({
            bookingId,
            oldStatus,
            newStatus,
            remarks,
            rejectionReason,
            actorUserId,
        });
    } catch (err) {
        console.error("[ExternalGroundNotify] Status email notification error:", err);
        result.emailOutcome = { attempted: true, sent: false, error: err?.message || String(err) };
    }

    return result;
}
