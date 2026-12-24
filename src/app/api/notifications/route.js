import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import { ensureExternalGroundSchema } from "@/app/components/lib/external-grounds";

/**
 * GET /api/notifications
 * Returns in-app notifications for the authenticated user along with unread counts.
 */
export async function GET(request) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }

        await ensureExternalGroundSchema(pool);

        const { searchParams } = new URL(request.url);
        const unreadOnly = searchParams.get("unread_only") === "1" || searchParams.get("unread_only") === "true";
        const rawLimit = Number(searchParams.get("limit") || 30);
        const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 30;

        let whereSql = "WHERE recipient_user_id = ?";
        const params = [user.id];
        if (unreadOnly) {
            whereSql += " AND is_read = 0";
        }

        const [rows] = await pool.query(
            `SELECT id, recipient_user_id, academy_id, branch_id, title, message,
                    notification_type, reference_type, reference_id, action_url,
                    is_read, read_at, created_at
             FROM cst_notifications
             ${whereSql}
             ORDER BY is_read ASC, created_at DESC, id DESC
             LIMIT ?`,
            [...params, limit]
        );

        const [[counts]] = await pool.query(
            `SELECT
               COUNT(*) AS totalCount,
               SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unreadCount
             FROM cst_notifications
             WHERE recipient_user_id = ?`,
            [user.id]
        );

        return NextResponse.json({
            data: rows,
            notifications: rows,
            unreadCount: Number(counts?.unreadCount || 0),
            totalCount: Number(counts?.totalCount || 0),
        });
    } catch (error) {
        console.error("GET /api/notifications error:", error);
        return NextResponse.json(
            { message: "Failed to load notifications", error: error.message },
            { status: 500 }
        );
    }
}

/**
 * POST /api/notifications
 * Marks one or all notifications as read for the authenticated user.
 */
export async function POST(request) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }

        await ensureExternalGroundSchema(pool);
        const body = await request.json().catch(() => ({}));
        const action = String(body?.action || "mark_read").trim();

        if (action === "mark_all_read") {
            const [res] = await pool.query(
                `UPDATE cst_notifications
                 SET is_read = 1, read_at = COALESCE(read_at, NOW())
                 WHERE recipient_user_id = ? AND is_read = 0`,
                [user.id]
            );
            return NextResponse.json({
                message: "All notifications marked as read",
                updated: Number(res?.affectedRows || 0),
            });
        }

        const notificationId = Number(body?.notification_id || body?.id || 0);
        if (!notificationId) {
            return NextResponse.json(
                { message: "notification_id is required" },
                { status: 400 }
            );
        }

        const [res] = await pool.query(
            `UPDATE cst_notifications
             SET is_read = 1, read_at = COALESCE(read_at, NOW())
             WHERE id = ? AND recipient_user_id = ?`,
            [notificationId, user.id]
        );

        return NextResponse.json({
            message: "Notification marked as read",
            updated: Number(res?.affectedRows || 0),
        });
    } catch (error) {
        console.error("POST /api/notifications error:", error);
        return NextResponse.json(
            { message: "Failed to update notification", error: error.message },
            { status: 500 }
        );
    }
}
