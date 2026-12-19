import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import {
    ensureAuthSecuritySchema,
    resetDbLoginLockout,
} from "@/app/components/lib/auth-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireAuditViewer(request) {
    const user = await getAuthUser(request);
    if (!user) {
        return {
            user: null,
            scopedAcademyId: null,
            error: NextResponse.json(
                { success: false, message: "Authentication required." },
                { status: 401 }
            ),
        };
    }

    if (user.isSuperAdmin) {
        return { user, scopedAcademyId: null, error: null };
    }

    if (user.isAcademyAdmin && Number(user.academy_id) > 0) {
        return {
            user,
            scopedAcademyId: Number(user.academy_id),
            error: null,
        };
    }

    return {
        user: null,
        scopedAcademyId: null,
        error: NextResponse.json(
            { success: false, message: "Super Admin or Academy Admin access required." },
            { status: 403 }
        ),
    };
}

export async function GET(request) {
    try {
        const { user, scopedAcademyId, error } = await requireAuditViewer(request);
        if (error) return error;

        await ensureAuthSecuritySchema();

        const { searchParams } = new URL(request.url);
        const search = String(searchParams.get("search") || "").trim();
        const rawScope = String(searchParams.get("scope") || "").trim().toLowerCase();
        const reason = String(searchParams.get("reason") || "").trim();
        const filterUserId = Number(searchParams.get("userId") || 0);
        const dateFrom = String(searchParams.get("dateFrom") || "").trim();
        const dateTo = String(searchParams.get("dateTo") || "").trim();
        const page = Math.max(1, Number(searchParams.get("page") || 1));
        const limit = Math.min(100, Math.max(10, Number(searchParams.get("limit") || 30)));
        const offset = (page - 1) * limit;

        const scope = scopedAcademyId ? "academy" : rawScope;

        const where = ["1 = 1"];
        const params = [];

        if (scopedAcademyId) {
            where.push("l.scope = 'academy' AND COALESCE(l.academy_id, u.academy_id) = ?");
            params.push(scopedAcademyId);
        } else if (scope === "academy" || scope === "public") {
            where.push("l.scope = ?");
            params.push(scope);
        }

        if (filterUserId > 0) {
            where.push("l.user_id = ?");
            params.push(filterUserId);
        }

        if (search) {
            where.push("(l.identifier_tried LIKE ? OR l.ip_address LIKE ?)");
            params.push(`%${search}%`, `%${search}%`);
        }
        if (reason) {
            where.push("l.reason = ?");
            params.push(reason);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
            where.push("DATE(l.created_at) >= ?");
            params.push(dateFrom);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
            where.push("DATE(l.created_at) <= ?");
            params.push(dateTo);
        }

        const whereSql = where.join(" AND ");

        const [countRows] = await pool.query(
            `SELECT COUNT(*) AS total
             FROM cst_login_audit_logs l
             LEFT JOIN cst_users u ON l.scope = 'academy' AND u.id = l.user_id
             WHERE ${whereSql}`,
            params
        );
        const total = Number(countRows?.[0]?.total || 0);

        const [logs] = await pool.query(
            `SELECT
                l.id,
                l.scope,
                l.user_id,
                COALESCE(l.academy_id, u.academy_id) AS academy_id,
                COALESCE(l.branch_id, u.branch_id) AS branch_id,
                COALESCE(l.user_type, u.user_type) AS user_type,
                l.identifier_tried,
                l.ip_address,
                l.user_agent,
                l.platform,
                l.status,
                l.reason,
                l.created_at,
                a.academy_name,
                CASE
                    WHEN l.scope = 'public' THEN pu.name
                    ELSE TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')))
                END AS account_name
             FROM cst_login_audit_logs l
             LEFT JOIN cst_users u ON l.scope = 'academy' AND u.id = l.user_id
             LEFT JOIN cst_public_users pu ON l.scope = 'public' AND pu.id = l.user_id
             LEFT JOIN cst_academy a ON a.id = COALESCE(l.academy_id, u.academy_id)
             WHERE ${whereSql}
             ORDER BY l.created_at DESC, l.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const summaryWhere = ["l.created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)"];
        const summaryParams = [];
        if (scopedAcademyId) {
            summaryWhere.push("l.scope = 'academy' AND COALESCE(l.academy_id, u.academy_id) = ?");
            summaryParams.push(scopedAcademyId);
        }

        const [summaryRows] = await pool.query(
            `SELECT
                COUNT(*) AS total_24h,
                COUNT(DISTINCT l.ip_address) AS unique_ips_24h,
                SUM(CASE WHEN l.status = 'locked' OR l.reason IN ('ACCOUNT_LOCKED', 'IP_IDENTIFIER_LOCKED') THEN 1 ELSE 0 END) AS lock_events_24h
             FROM cst_login_audit_logs l
             LEFT JOIN cst_users u ON l.scope = 'academy' AND u.id = l.user_id
             WHERE ${summaryWhere.join(" AND ")}`,
            summaryParams
        );

        const lockedAcademyWhere = ["u.locked_until IS NOT NULL AND u.locked_until > NOW()"];
        const lockedAcademyParams = [];
        if (scopedAcademyId) {
            lockedAcademyWhere.push("u.academy_id = ? AND u.is_deleted = 0");
            lockedAcademyParams.push(scopedAcademyId);
        }

        const [lockedAcademy] = await pool.query(
            `SELECT
                u.id,
                'academy' AS scope,
                TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS name,
                COALESCE(NULLIF(u.email, ''), u.appointment_no, u.phone) AS identifier,
                u.user_type,
                u.failed_login_attempts,
                u.locked_until,
                TIMESTAMPDIFF(SECOND, NOW(), u.locked_until) AS remaining_seconds,
                a.academy_name
             FROM cst_users u
             LEFT JOIN cst_academy a ON a.id = u.academy_id
             WHERE ${lockedAcademyWhere.join(" AND ")}
             ORDER BY u.locked_until DESC`,
            lockedAcademyParams
        );

        let lockedPublic = [];
        if (!scopedAcademyId) {
            const [publicRows] = await pool.query(`
                SELECT
                    pu.id,
                    'public' AS scope,
                    pu.name,
                    COALESCE(NULLIF(pu.email, ''), pu.phone) AS identifier,
                    pu.user_type,
                    pu.failed_login_attempts,
                    pu.locked_until,
                    TIMESTAMPDIFF(SECOND, NOW(), pu.locked_until) AS remaining_seconds,
                    NULL AS academy_name
                FROM cst_public_users pu
                WHERE pu.locked_until IS NOT NULL AND pu.locked_until > NOW()
                ORDER BY pu.locked_until DESC
            `);
            lockedPublic = publicRows || [];
        }

        const lockedAccounts = [...(lockedAcademy || []), ...lockedPublic];

        let academyUsers = [];
        if (scopedAcademyId) {
            const [uRows] = await pool.query(
                `SELECT
                    u.id,
                    u.appointment_no,
                    TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS name,
                    u.email,
                    u.phone,
                    u.user_type,
                    u.status,
                    u.last_login_at,
                    u.failed_login_attempts,
                    u.locked_until,
                    CASE
                        WHEN u.locked_until IS NOT NULL AND u.locked_until > NOW()
                        THEN TIMESTAMPDIFF(SECOND, NOW(), u.locked_until)
                        ELSE 0
                    END AS remaining_seconds,
                    b.branch_name
                 FROM cst_users u
                 LEFT JOIN cst_branch b ON b.id = u.branch_id
                 WHERE u.academy_id = ? AND u.is_deleted = 0
                 ORDER BY u.first_name ASC, u.id DESC`,
                [scopedAcademyId]
            );
            academyUsers = uRows || [];
        }

        return NextResponse.json({
            success: true,
            logs: logs || [],
            lockedAccounts,
            academyUsers,
            viewerScope: {
                isSuperAdmin: Boolean(user.isSuperAdmin),
                isAcademyAdmin: Boolean(user.isAcademyAdmin),
                academyId: scopedAcademyId,
                academyName: user.academy_name || null,
            },
            summary: {
                total_24h: Number(summaryRows?.[0]?.total_24h || 0),
                unique_ips_24h: Number(summaryRows?.[0]?.unique_ips_24h || 0),
                lock_events_24h: Number(summaryRows?.[0]?.lock_events_24h || 0),
                locked_now: lockedAccounts.length,
            },
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / limit)),
            },
        });
    } catch (error) {
        console.error("GET /api/auth/login-logs error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to load login audit logs." },
            { status: 500 }
        );
    }
}

export async function POST(request) {
    try {
        const { user, scopedAcademyId, error } = await requireAuditViewer(request);
        if (error) return error;

        await ensureAuthSecuritySchema();

        const body = await request.json().catch(() => ({}));
        const action = String(body.action || "").trim().toLowerCase();
        const scope = String(body.scope || "").trim().toLowerCase();
        const userId = Number(body.userId || 0);

        if (action !== "unlock" || !userId || (scope !== "academy" && scope !== "public")) {
            return NextResponse.json(
                { success: false, message: "Valid action ('unlock'), scope, and userId are required." },
                { status: 400 }
            );
        }

        if (!user.isSuperAdmin) {
            if (scope !== "academy") {
                return NextResponse.json(
                    { success: false, message: "Academy Admin can only unlock academy users." },
                    { status: 403 }
                );
            }
            const [targetRows] = await pool.query(
                "SELECT id, academy_id FROM cst_users WHERE id = ? AND is_deleted = 0 LIMIT 1",
                [userId]
            );
            if (!targetRows || targetRows.length === 0 || Number(targetRows[0].academy_id) !== scopedAcademyId) {
                return NextResponse.json(
                    { success: false, message: "You can only unlock users belonging to your own academy." },
                    { status: 403 }
                );
            }
        }

        const tableName = scope === "public" ? "cst_public_users" : "cst_users";
        await resetDbLoginLockout(tableName, userId);

        return NextResponse.json({
            success: true,
            message: "Account lockout cleared successfully.",
        });
    } catch (error) {
        console.error("POST /api/auth/login-logs error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update account lock status." },
            { status: 500 }
        );
    }
}
