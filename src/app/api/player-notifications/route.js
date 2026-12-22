import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { ensureMessageCenterTables } from "@/app/components/lib/message-center-db";

function buildPlayerMatchClause(authUser) {
    const conditions = ["r.player_user_id = ?", "ap.user_id = ?"];
    const params = [Number(authUser.id), Number(authUser.id)];

    if (authUser.appointment_no && String(authUser.appointment_no).trim()) {
        conditions.push("(ap.admission_no IS NOT NULL AND ap.admission_no != '' AND ap.admission_no = ?)");
        params.push(String(authUser.appointment_no).trim());
    }

    if (authUser.email && String(authUser.email).trim()) {
        conditions.push("(ap.email IS NOT NULL AND ap.email != '' AND LOWER(ap.email) = LOWER(?))");
        params.push(String(authUser.email).trim());
    }

    return {
        sql: `(${conditions.join(" OR ")}) AND (ap.id IS NULL OR ap.is_deleted = 0)`,
        params,
    };
}

export async function GET(request) {
    let connection;
    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        const isMessageCenterAdmin = Boolean(
            authUser.isSuperAdmin || authUser.isAcademyAdmin || authUser.isBranchAdmin
        );

        if (!authUser.isPlayer && !isMessageCenterAdmin) {
            return NextResponse.json({
                success: true,
                unreadCount: 0,
                totalCount: 0,
                data: [],
            });
        }

        connection = await pool.getConnection();
        await ensureMessageCenterTables(connection);

        if (isMessageCenterAdmin && !authUser.isPlayer) {
            const [rows] = await connection.query(
                `SELECT
                    ar.id AS recipient_id,
                    ar.message_id,
                    ar.is_read,
                    ar.read_at,
                    mc.message,
                    mc.\`date\`,
                    mc.academy_id,
                    a.academy_name,
                    mc.branch_id,
                    b.branch_name,
                    mc.user_name,
                    mc.resend_of_id
                 FROM cst_message_center_admin_recipients ar
                 INNER JOIN cst_message_center mc ON mc.id = ar.message_id
                 LEFT JOIN cst_academy a ON a.id = mc.academy_id
                 LEFT JOIN cst_branch b ON b.id = mc.branch_id
                 WHERE ar.user_id = ?
                 ORDER BY mc.\`date\` DESC, mc.id DESC
                 LIMIT 100`,
                [authUser.id]
            );

            const data = rows.map((row) => ({
                ...row,
                is_read: Number(row.is_read) === 1,
            }));

            return NextResponse.json({
                success: true,
                unreadCount: data.filter((item) => !item.is_read).length,
                totalCount: data.length,
                data,
            });
        }

        const match = buildPlayerMatchClause(authUser);

        const [rows] = await connection.query(
            `SELECT
                r.id AS recipient_id,
                r.message_id,
                r.is_read,
                r.read_at,
                mc.message,
                mc.\`date\`,
                mc.academy_id,
                a.academy_name,
                mc.branch_id,
                b.branch_name,
                mc.user_name,
                mc.resend_of_id
             FROM cst_message_center_recipients r
             INNER JOIN cst_message_center mc ON mc.id = r.message_id
             LEFT JOIN cst_admission_players ap ON ap.id = r.admission_player_id
             LEFT JOIN cst_academy a ON a.id = mc.academy_id
             LEFT JOIN cst_branch b ON b.id = mc.branch_id
             WHERE ${match.sql}
             ORDER BY mc.\`date\` DESC, mc.id DESC
             LIMIT 100`,
            match.params
        );

        const data = rows.map((row) => ({
            ...row,
            is_read: Number(row.is_read) === 1,
        }));
        const unreadCount = data.filter((item) => !item.is_read).length;

        return NextResponse.json({
            success: true,
            unreadCount,
            totalCount: data.length,
            data,
        });
    } catch (error) {
        console.error("GET /api/player-notifications error:", error);
        return NextResponse.json(
            { success: false, message: error.message || "Failed to fetch notifications" },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

export async function POST(request) {
    let connection;
    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        const isMessageCenterAdmin = Boolean(
            authUser.isSuperAdmin || authUser.isAcademyAdmin || authUser.isBranchAdmin
        );
        if (!authUser.isPlayer && !isMessageCenterAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden" },
                { status: 403 }
            );
        }

        const body = await request.json().catch(() => ({}));
        const action = String(body?.action || "mark_read");
        const recipientId = body?.recipient_id ? Number(body.recipient_id) : null;

        connection = await pool.getConnection();
        await ensureMessageCenterTables(connection);

        if (isMessageCenterAdmin && !authUser.isPlayer) {
            if (action === "mark_all_read") {
                await connection.query(
                    `UPDATE cst_message_center_admin_recipients
                     SET is_read = 1, read_at = COALESCE(read_at, NOW())
                     WHERE user_id = ? AND is_read = 0`,
                    [authUser.id]
                );
            } else if (recipientId && Number.isInteger(recipientId) && recipientId > 0) {
                await connection.query(
                    `UPDATE cst_message_center_admin_recipients
                     SET is_read = 1, read_at = COALESCE(read_at, NOW())
                     WHERE id = ? AND user_id = ?`,
                    [recipientId, authUser.id]
                );
            } else {
                return NextResponse.json(
                    { success: false, message: "Invalid notification action." },
                    { status: 400 }
                );
            }

            return NextResponse.json({ success: true });
        }

        const match = buildPlayerMatchClause(authUser);

        if (action === "mark_all_read") {
            await connection.query(
                `UPDATE cst_message_center_recipients r
                 LEFT JOIN cst_admission_players ap ON ap.id = r.admission_player_id
                 SET r.is_read = 1, r.read_at = COALESCE(r.read_at, NOW())
                 WHERE r.is_read = 0 AND ${match.sql}`,
                match.params
            );
        } else if (recipientId && Number.isInteger(recipientId) && recipientId > 0) {
            await connection.query(
                `UPDATE cst_message_center_recipients r
                 LEFT JOIN cst_admission_players ap ON ap.id = r.admission_player_id
                 SET r.is_read = 1, r.read_at = COALESCE(r.read_at, NOW())
                 WHERE r.id = ? AND ${match.sql}`,
                [recipientId, ...match.params]
            );
        } else {
            return NextResponse.json(
                { success: false, message: "Invalid notification action." },
                { status: 400 }
            );
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("POST /api/player-notifications error:", error);
        return NextResponse.json(
            { success: false, message: error.message || "Failed to update notification status" },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
