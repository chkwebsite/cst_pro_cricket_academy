import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { ensureMessageCenterTables } from "@/app/components/lib/message-center-db";

function isMessageCenterAdmin(user) {
    return Boolean(user && (user.isSuperAdmin || user.isAcademyAdmin || user.isBranchAdmin));
}

function resolveSenderName(user) {
    const full = [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim();
    return full || user?.appointment_no || user?.email || user?.user_type || "Admin";
}

function getLocalIsoDateNow() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

export async function POST(request, context) {
    let connection;
    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!isMessageCenterAdmin(authUser)) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin, Academy Admin, or Branch Admin can resend messages." },
                { status: 403 }
            );
        }

        const { id } = await context.params;
        const messageId = Number(id);
        if (!Number.isInteger(messageId) || messageId <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid message ID." },
                { status: 400 }
            );
        }

        connection = await pool.getConnection();
        await ensureMessageCenterTables(connection);

        const [origRows] = await connection.query(
            `SELECT id, message, academy_id, branch_id, user_name
             FROM cst_message_center
             WHERE id = ?
             LIMIT 1`,
            [messageId]
        );

        if (origRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Message record not found." },
                { status: 404 }
            );
        }

        const orig = origRows[0];

        if (authUser.isBranchAdmin) {
            if (
                Number(orig.academy_id) !== Number(authUser.academy_id) ||
                Number(orig.branch_id) !== Number(authUser.branch_id)
            ) {
                return NextResponse.json(
                    { success: false, message: "Forbidden: You cannot resend messages from another branch." },
                    { status: 403 }
                );
            }
        } else if (authUser.isAcademyAdmin) {
            if (Number(orig.academy_id) !== Number(authUser.academy_id)) {
                return NextResponse.json(
                    { success: false, message: "Forbidden: You cannot resend messages from another academy." },
                    { status: 403 }
                );
            }
        }

        const [recipients] = await connection.query(
            `SELECT
                r.admission_player_id,
                COALESCE(p.user_id, r.player_user_id) AS resolved_user_id,
                COALESCE(
                    NULLIF(TRIM(CONCAT(COALESCE(p.first_name, ''), ' ', COALESCE(p.last_name, ''))), ''),
                    r.player_name
                ) AS player_name,
                COALESCE(p.admission_no, r.admission_no) AS admission_no
             FROM cst_message_center_recipients r
             LEFT JOIN cst_admission_players p
               ON p.id = r.admission_player_id AND p.is_deleted = 0
             WHERE r.message_id = ?
               AND (p.id IS NOT NULL OR r.player_user_id IS NOT NULL)`,
            [messageId]
        );

        const [adminRecipients] = await connection.query(
            `SELECT ar.user_id
             FROM cst_message_center_admin_recipients ar
             INNER JOIN cst_users u ON u.id = ar.user_id
             WHERE ar.message_id = ?
               AND u.status = 1
               AND u.is_deleted = 0`,
            [messageId]
        );

        if (recipients.length === 0 && adminRecipients.length === 0) {
            return NextResponse.json(
                { success: false, message: "No active recipients found to resend this message." },
                { status: 400 }
            );
        }

        const senderName = resolveSenderName(authUser);
        const sentAt = getLocalIsoDateNow();

        await connection.beginTransaction();
        try {
            const [insMsg] = await connection.query(
                `INSERT INTO cst_message_center (
                    message, \`date\`, academy_id, branch_id, user_name, sender_user_id, resend_of_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    orig.message,
                    sentAt,
                    orig.academy_id,
                    orig.branch_id,
                    senderName,
                    authUser.id,
                    orig.id,
                ]
            );

            const newMessageId = insMsg.insertId;

            for (const rec of recipients) {
                await connection.query(
                    `INSERT INTO cst_message_center_recipients (
                        message_id, admission_player_id, player_user_id, player_name, admission_no, is_read
                    ) VALUES (?, ?, ?, ?, ?, 0)`,
                    [
                        newMessageId,
                        rec.admission_player_id,
                        rec.resolved_user_id || null,
                        rec.player_name || null,
                        rec.admission_no || null,
                    ]
                );
            }

            for (const recipient of adminRecipients) {
                await connection.query(
                    `INSERT INTO cst_message_center_admin_recipients (
                        message_id, user_id, is_read
                    ) VALUES (?, ?, 0)`,
                    [newMessageId, recipient.user_id]
                );
            }

            await connection.commit();
            const recipientCount = recipients.length + adminRecipients.length;

            return NextResponse.json(
                {
                    success: true,
                    message: `Message resent to ${recipientCount} recipient(s).`,
                    data: {
                        id: newMessageId,
                        resend_of_id: orig.id,
                        date: sentAt,
                        user_name: senderName,
                        recipient_count: recipientCount,
                    },
                },
                { status: 201 }
            );
        } catch (txErr) {
            await connection.rollback();
            throw txErr;
        }
    } catch (error) {
        console.error("POST /api/message-center/[id]/resend error:", error);
        return NextResponse.json(
            { success: false, message: error.message || "Failed to resend message" },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
