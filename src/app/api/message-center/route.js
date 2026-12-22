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

export async function GET(request) {
    let connection;
    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!isMessageCenterAdmin(authUser)) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin, Academy Admin, or Branch Admin can access Message Center." },
                { status: 403 }
            );
        }

        const { searchParams } = new URL(request.url);
        const dateFilter = searchParams.get("date")?.trim() || "";
        const academyParam = searchParams.get("academy_id")?.trim() || "";
        const branchParam = searchParams.get("branch_id")?.trim() || "";
        const search = searchParams.get("search")?.trim() || "";

        connection = await pool.getConnection();
        await ensureMessageCenterTables(connection);

        const where = ["1 = 1"];
        const params = [];

        if (authUser.isBranchAdmin) {
            where.push("mc.academy_id = ?");
            params.push(Number(authUser.academy_id));
            where.push("mc.branch_id = ?");
            params.push(Number(authUser.branch_id));
        } else if (authUser.isAcademyAdmin) {
            where.push("mc.academy_id = ?");
            params.push(Number(authUser.academy_id));
            if (branchParam) {
                const branchIdNum = Number(branchParam);
                if (Number.isInteger(branchIdNum) && branchIdNum > 0) {
                    where.push("mc.branch_id = ?");
                    params.push(branchIdNum);
                }
            }
        } else if (authUser.isSuperAdmin) {
            if (academyParam) {
                const academyIdNum = Number(academyParam);
                if (Number.isInteger(academyIdNum) && academyIdNum > 0) {
                    where.push("mc.academy_id = ?");
                    params.push(academyIdNum);
                }
            }
            if (branchParam) {
                const branchIdNum = Number(branchParam);
                if (Number.isInteger(branchIdNum) && branchIdNum > 0) {
                    where.push("mc.branch_id = ?");
                    params.push(branchIdNum);
                }
            }
        }

        if (dateFilter) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
                return NextResponse.json(
                    { success: false, message: "Invalid date filter. Use YYYY-MM-DD." },
                    { status: 400 }
                );
            }
            where.push("DATE(mc.`date`) = ?");
            params.push(dateFilter);
        }

        if (search) {
            const like = `%${search}%`;
            where.push(`(
                mc.message LIKE ?
                OR mc.user_name LIKE ?
                OR EXISTS (
                    SELECT 1
                    FROM cst_message_center_recipients r2
                    WHERE r2.message_id = mc.id
                      AND (r2.player_name LIKE ? OR r2.admission_no LIKE ?)
                )
                OR EXISTS (
                    SELECT 1
                    FROM cst_message_center_admin_recipients ar2
                    INNER JOIN cst_users u2 ON u2.id = ar2.user_id
                    WHERE ar2.message_id = mc.id
                      AND (
                          CONCAT(COALESCE(u2.first_name, ''), ' ', COALESCE(u2.last_name, '')) LIKE ?
                          OR u2.user_type LIKE ?
                      )
                )
            )`);
            params.push(like, like, like, like, like, like);
        }

        const [rows] = await connection.query(
            `SELECT
                mc.id,
                mc.message,
                mc.\`date\`,
                mc.academy_id,
                a.academy_name,
                mc.branch_id,
                b.branch_name,
                mc.user_name,
                mc.sender_user_id,
                mc.resend_of_id,
                mc.created_at
             FROM cst_message_center mc
             LEFT JOIN cst_academy a ON a.id = mc.academy_id
             LEFT JOIN cst_branch b ON b.id = mc.branch_id
             WHERE ${where.join(" AND ")}
             ORDER BY mc.\`date\` DESC, mc.id DESC
             LIMIT 200`,
            params
        );

        const messageIds = rows.map((r) => r.id);
        const recipientsByMessage = new Map();

        if (messageIds.length > 0) {
            const [recRows] = await connection.query(
                `SELECT
                    id,
                    message_id,
                    admission_player_id,
                    player_user_id,
                    player_name,
                    admission_no,
                    is_read,
                    read_at
                 FROM cst_message_center_recipients
                 WHERE message_id IN (?)
                 ORDER BY id ASC`,
                [messageIds]
            );

            for (const rec of recRows) {
                const list = recipientsByMessage.get(rec.message_id) || [];
                list.push({
                    id: rec.id,
                    admission_player_id: rec.admission_player_id,
                    player_user_id: rec.player_user_id,
                    player_name: rec.player_name,
                    admission_no: rec.admission_no,
                    is_read: Number(rec.is_read) === 1,
                    read_at: rec.read_at,
                });
                recipientsByMessage.set(rec.message_id, list);
            }

            const [adminRecRows] = await connection.query(
                `SELECT
                    ar.id,
                    ar.message_id,
                    ar.user_id,
                    ar.is_read,
                    ar.read_at,
                    u.first_name,
                    u.last_name,
                    u.user_type
                 FROM cst_message_center_admin_recipients ar
                 INNER JOIN cst_users u ON u.id = ar.user_id
                 WHERE ar.message_id IN (?)
                 ORDER BY ar.id ASC`,
                [messageIds]
            );

            for (const rec of adminRecRows) {
                const list = recipientsByMessage.get(rec.message_id) || [];
                const name = [rec.first_name, rec.last_name].filter(Boolean).join(" ").trim();
                list.push({
                    id: rec.id,
                    recipient_user_id: rec.user_id,
                    recipient_type: "admin",
                    player_name: name || rec.user_type || `User #${rec.user_id}`,
                    admin_role: rec.user_type || "Admin",
                    admission_no: null,
                    is_read: Number(rec.is_read) === 1,
                    read_at: rec.read_at,
                });
                recipientsByMessage.set(rec.message_id, list);
            }
        }

        const data = rows.map((row) => {
            const recipients = recipientsByMessage.get(row.id) || [];
            const readCount = recipients.filter((r) => r.is_read).length;
            return {
                ...row,
                recipient_count: recipients.length,
                read_count: readCount,
                recipients,
            };
        });

        return NextResponse.json({
            success: true,
            total: data.length,
            data,
        });
    } catch (error) {
        console.error("GET /api/message-center error:", error);
        return NextResponse.json(
            { success: false, message: error.message || "Failed to fetch messages" },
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

        if (!isMessageCenterAdmin(authUser)) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin, Academy Admin, or Branch Admin can send messages." },
                { status: 403 }
            );
        }

        const body = await request.json();
        const messageText = String(body?.message || "").trim();
        const recipientType = body?.recipient_type === "admin" ? "admin" : "player";
        const rawPlayerIds = Array.isArray(body?.player_ids) ? body.player_ids : [];
        const playerIds = Array.from(
            new Set(
                rawPlayerIds
                    .map((id) => Number(id))
                    .filter((id) => Number.isInteger(id) && id > 0)
            )
        );
        const rawAdminUserIds = Array.isArray(body?.recipient_user_ids) ? body.recipient_user_ids : [];
        const adminUserIds = Array.from(
            new Set(
                rawAdminUserIds
                    .map((id) => Number(id))
                    .filter((id) => Number.isInteger(id) && id > 0)
            )
        );

        if (!messageText) {
            return NextResponse.json(
                { success: false, message: "Message cannot be empty." },
                { status: 400 }
            );
        }

        if (messageText.length > 2000) {
            return NextResponse.json(
                { success: false, message: "Message must be 2000 characters or fewer." },
                { status: 400 }
            );
        }

        if (recipientType === "player" && playerIds.length === 0) {
            return NextResponse.json(
                { success: false, message: "Please select at least one registered player." },
                { status: 400 }
            );
        }

        if (recipientType === "admin" && adminUserIds.length === 0) {
            return NextResponse.json(
                { success: false, message: "Please select at least one academy or branch admin." },
                { status: 400 }
            );
        }

        if (recipientType === "admin" && !authUser.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only Super Admin can message academy and branch admins." },
                { status: 403 }
            );
        }

        const requestedAcademyId = body?.academy_id ? Number(body.academy_id) : null;
        const requestedBranchId = body?.branch_id ? Number(body.branch_id) : null;

        connection = await pool.getConnection();
        await ensureMessageCenterTables(connection);

        if (recipientType === "admin") {
            const [adminRows] = await connection.query(
                `SELECT DISTINCT u.id
                 FROM cst_users u
                 WHERE u.id IN (?)
                   AND u.status = 1
                   AND u.is_deleted = 0
                   AND (
                       u.user_type IN ('2', '3')
                       OR LOWER(REPLACE(REPLACE(REPLACE(u.user_type, '_', ''), ' ', ''), '-', '')) LIKE '%academyadmin%'
                       OR LOWER(REPLACE(REPLACE(REPLACE(u.user_type, '_', ''), ' ', ''), '-', '')) LIKE '%branchadmin%'
                       OR EXISTS (
                           SELECT 1
                           FROM cst_user_roles ur
                           INNER JOIN cst_roles r ON r.id = ur.role_id
                           WHERE ur.user_id = u.id
                             AND (
                                 r.id IN (2, 3)
                                 OR LOWER(REPLACE(REPLACE(REPLACE(r.role_name, '_', ''), ' ', ''), '-', '')) LIKE '%academyadmin%'
                                 OR LOWER(REPLACE(REPLACE(REPLACE(r.role_name, '_', ''), ' ', ''), '-', '')) LIKE '%branchadmin%'
                             )
                       )
                   )`,
                [adminUserIds]
            );

            if (adminRows.length !== adminUserIds.length) {
                return NextResponse.json(
                    { success: false, message: "One or more selected admin recipients are inactive or invalid." },
                    { status: 400 }
                );
            }

            const senderName = resolveSenderName(authUser);
            const sentAt = getLocalIsoDateNow();

            await connection.beginTransaction();
            try {
                const [msgRes] = await connection.query(
                    `INSERT INTO cst_message_center (
                        message, \`date\`, academy_id, branch_id, user_name, sender_user_id
                    ) VALUES (?, ?, NULL, NULL, ?, ?)`,
                    [messageText, sentAt, senderName, authUser.id]
                );

                const messageId = msgRes.insertId;
                for (const recipient of adminRows) {
                    await connection.query(
                        `INSERT INTO cst_message_center_admin_recipients (
                            message_id, user_id, is_read
                        ) VALUES (?, ?, 0)`,
                        [messageId, recipient.id]
                    );
                }

                await connection.commit();
                return NextResponse.json(
                    {
                        success: true,
                        message: `Message sent to ${adminRows.length} admin(s).`,
                        data: {
                            id: messageId,
                            message: messageText,
                            date: sentAt,
                            academy_id: null,
                            branch_id: null,
                            user_name: senderName,
                            recipient_count: adminRows.length,
                        },
                    },
                    { status: 201 }
                );
            } catch (txErr) {
                await connection.rollback();
                throw txErr;
            }
        }

        const [playerRows] = await connection.query(
            `SELECT
                p.id,
                p.user_id,
                p.admission_no,
                p.first_name,
                p.last_name,
                p.email,
                p.branch_id,
                b.academy_id
             FROM cst_admission_players p
             INNER JOIN cst_branch b ON b.id = p.branch_id
             WHERE p.id IN (?)
               AND p.is_deleted = 0`,
            [playerIds]
        );

        if (playerRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "No valid registered players found for selection." },
                { status: 404 }
            );
        }

        if (playerRows.length !== playerIds.length) {
            return NextResponse.json(
                { success: false, message: "One or more selected players were not found." },
                { status: 400 }
            );
        }

        for (const p of playerRows) {
            if (authUser.isBranchAdmin) {
                if (
                    Number(p.academy_id) !== Number(authUser.academy_id) ||
                    Number(p.branch_id) !== Number(authUser.branch_id)
                ) {
                    return NextResponse.json(
                        { success: false, message: "Forbidden: Selected player belongs to another branch." },
                        { status: 403 }
                    );
                }
            } else if (authUser.isAcademyAdmin) {
                if (Number(p.academy_id) !== Number(authUser.academy_id)) {
                    return NextResponse.json(
                        { success: false, message: "Forbidden: Selected player belongs to another academy." },
                        { status: 403 }
                    );
                }
            }
        }

        const uniqueAcademies = new Set(playerRows.map((p) => Number(p.academy_id)).filter(Boolean));
        const uniqueBranches = new Set(playerRows.map((p) => Number(p.branch_id)).filter(Boolean));

        let finalAcademyId = null;
        let finalBranchId = null;

        if (authUser.isBranchAdmin) {
            finalAcademyId = Number(authUser.academy_id);
            finalBranchId = Number(authUser.branch_id);
        } else if (authUser.isAcademyAdmin) {
            finalAcademyId = Number(authUser.academy_id);
            if (requestedBranchId && Number.isInteger(requestedBranchId) && requestedBranchId > 0) {
                finalBranchId = requestedBranchId;
            } else if (uniqueBranches.size === 1) {
                finalBranchId = Array.from(uniqueBranches)[0];
            }
        } else if (authUser.isSuperAdmin) {
            if (requestedAcademyId && Number.isInteger(requestedAcademyId) && requestedAcademyId > 0) {
                finalAcademyId = requestedAcademyId;
            } else if (uniqueAcademies.size === 1) {
                finalAcademyId = Array.from(uniqueAcademies)[0];
            }
            if (requestedBranchId && Number.isInteger(requestedBranchId) && requestedBranchId > 0) {
                finalBranchId = requestedBranchId;
            } else if (uniqueBranches.size === 1) {
                finalBranchId = Array.from(uniqueBranches)[0];
            }
        }

        const senderName = resolveSenderName(authUser);
        const sentAt = getLocalIsoDateNow();

        await connection.beginTransaction();
        try {
            const [msgRes] = await connection.query(
                `INSERT INTO cst_message_center (
                    message, \`date\`, academy_id, branch_id, user_name, sender_user_id
                ) VALUES (?, ?, ?, ?, ?, ?)`,
                [messageText, sentAt, finalAcademyId, finalBranchId, senderName, authUser.id]
            );

            const messageId = msgRes.insertId;

            for (const p of playerRows) {
                let resolvedUserId = p.user_id ? Number(p.user_id) : null;
                if (!resolvedUserId && p.admission_no) {
                    const [uRows] = await connection.query(
                        "SELECT id FROM cst_users WHERE appointment_no = ? AND is_deleted = 0 LIMIT 1",
                        [p.admission_no]
                    );
                    if (uRows.length > 0) resolvedUserId = Number(uRows[0].id);
                }
                if (!resolvedUserId && p.email) {
                    const [uRows] = await connection.query(
                        "SELECT id FROM cst_users WHERE LOWER(email) = LOWER(?) AND is_deleted = 0 LIMIT 1",
                        [p.email]
                    );
                    if (uRows.length > 0) resolvedUserId = Number(uRows[0].id);
                }

                const playerName =
                    [p.first_name, p.last_name].filter(Boolean).join(" ").trim() ||
                    p.admission_no ||
                    `Player #${p.id}`;

                await connection.query(
                    `INSERT INTO cst_message_center_recipients (
                        message_id, admission_player_id, player_user_id, player_name, admission_no, is_read
                    ) VALUES (?, ?, ?, ?, ?, 0)`,
                    [messageId, p.id, resolvedUserId, playerName, p.admission_no || null]
                );
            }

            await connection.commit();

            return NextResponse.json(
                {
                    success: true,
                    message: `Message sent to ${playerRows.length} player(s).`,
                    data: {
                        id: messageId,
                        message: messageText,
                        date: sentAt,
                        academy_id: finalAcademyId,
                        branch_id: finalBranchId,
                        user_name: senderName,
                        recipient_count: playerRows.length,
                    },
                },
                { status: 201 }
            );
        } catch (txErr) {
            await connection.rollback();
            throw txErr;
        }
    } catch (error) {
        console.error("POST /api/message-center error:", error);
        return NextResponse.json(
            { success: false, message: error.message || "Failed to send message" },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
