import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { ensureMessageCenterMenu } from "@/app/components/lib/message-center-db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";


// GET - List menus
export async function GET(request) {
    let connection;

    try {
        if (!globalThis._ecommerceInitialized) {
            ensureEcommerceTables().catch((e) => console.warn("Ecommerce init error:", e));
        }
        connection = await pool.getConnection();

        // Auto-ensure "Dashboard" menu
        try {
            const [existingDash] = await connection.query(
                "SELECT id FROM cst_menu WHERE (menu_url = '/next_panel/dashboard' OR menu_key = 'dashboard') AND is_deleted = 0 LIMIT 1"
            );
            if (!existingDash || existingDash.length === 0) {
                const [insDash] = await connection.query(
                    `INSERT INTO cst_menu (
                        parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                        menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                    ) VALUES (NULL, 'dashboard', 'Dashboard', 'Dashboard', 'layout-dashboard', '/next_panel/dashboard', 'link', 0, 1, 1, 1, 0)`
                );
                if (insDash?.insertId) {
                    await connection.query(
                        `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                         SELECT ?, id FROM cst_permissions WHERE status = 1`,
                        [insDash.insertId]
                    );
                }
            }
        } catch (_) {}

        // Auto-ensure "Public Users" menu under Appointments & Users
        try {
            const [existingMenu] = await connection.query(
                "SELECT id FROM cst_menu WHERE menu_url = '/next_panel/public-users' LIMIT 1"
            );
            if (!existingMenu || existingMenu.length === 0) {
                const [parentRows] = await connection.query(
                    `SELECT id FROM cst_menu
                     WHERE (id = 17 OR menu_key = 'appointments-users' OR LOWER(menu_title) LIKE '%appointment%')
                       AND is_deleted = 0
                     LIMIT 1`
                );
                const parentId = parentRows && parentRows.length > 0 ? parentRows[0].id : 17;
                const [ins] = await connection.query(
                    `INSERT INTO cst_menu (
                        parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                        menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                    ) VALUES (?, 'public-users', 'Public users', 'Public Users', 'users', '/next_panel/public-users', 'link', 6, 1, 1, 1, 0)`,
                    [parentId]
                );
                if (ins?.insertId) {
                    await connection.query(
                        `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                         SELECT ?, id FROM cst_permissions WHERE status = 1`,
                        [ins.insertId]
                    );
                }
            }
        } catch (_) {}

        // Auto-ensure "Player Dashboard" menu exists and is active for sidebar
        try {
            const [existingPlayerDash] = await connection.query(
                "SELECT id, is_sidebar, is_active, status, is_deleted FROM cst_menu WHERE (menu_url = '/next_panel/player-dashboard' OR menu_key = 'player-dashboard') LIMIT 1"
            );
            if (!existingPlayerDash || existingPlayerDash.length === 0) {
                const [insPlayerDash] = await connection.query(
                    `INSERT INTO cst_menu (
                        parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                        menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                    ) VALUES (NULL, 'player-dashboard', 'Player Dashboard', 'Player Dashboard', 'player-dashboard', '/next_panel/player-dashboard', 'link', 0, 1, 1, 1, 0)`
                );
                if (insPlayerDash?.insertId) {
                    await connection.query(
                        `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                         SELECT ?, id FROM cst_permissions WHERE permission_name = 'view_player_dashboard' OR status = 1 LIMIT 1`,
                        [insPlayerDash.insertId]
                    );
                }
            } else if (existingPlayerDash[0].is_deleted === 1 || existingPlayerDash[0].is_sidebar === 0) {
                await connection.query(
                    "UPDATE cst_menu SET is_sidebar = 1, is_active = 1, status = 1, is_deleted = 0 WHERE id = ?",
                    [existingPlayerDash[0].id]
                );
            }
        } catch (_) {}

        // Auto-ensure "Umpires" menu exists under Match & Tournament (or Appointments & Users)
        try {
            const [existingUmpireMenu] = await connection.query(
                "SELECT id, is_sidebar, is_active, status, is_deleted FROM cst_menu WHERE menu_url = '/next_panel/umpires' OR menu_key = 'umpires' LIMIT 1"
            );
            if (!existingUmpireMenu || existingUmpireMenu.length === 0) {
                const [matchParent] = await connection.query(
                    `SELECT id FROM cst_menu
                     WHERE (id = 28 OR menu_key = 'match-tournament' OR LOWER(menu_title) LIKE '%match%')
                       AND is_deleted = 0
                     LIMIT 1`
                );
                const parentId = matchParent && matchParent.length > 0 ? matchParent[0].id : 28;
                const [insUmpire] = await connection.query(
                    `INSERT INTO cst_menu (
                        parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                        menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                    ) VALUES (?, 'umpires', 'Umpires', 'Umpires', 'user-check', '/next_panel/umpires', 'link', 4, 1, 1, 1, 0)`,
                    [parentId]
                );
                if (insUmpire?.insertId) {
                    await connection.query(
                        `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                         SELECT ?, id FROM cst_permissions WHERE status = 1`,
                        [insUmpire.insertId]
                    );
                }
            } else if (existingUmpireMenu[0].is_deleted === 1 || existingUmpireMenu[0].is_sidebar === 0) {
                await connection.query(
                    "UPDATE cst_menu SET is_sidebar = 1, is_active = 1, status = 1, is_deleted = 0 WHERE id = ?",
                    [existingUmpireMenu[0].id]
                );
                await connection.query(
                    `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                     SELECT ?, id FROM cst_permissions WHERE status = 1`,
                    [existingUmpireMenu[0].id]
                );
            }
        } catch (_) {}

        // Auto-ensure Tournament Management menus under Match & Tournament
        try {
            const [matchParent] = await connection.query(
                `SELECT id FROM cst_menu
                 WHERE (id = 28 OR menu_key = 'match-tournament' OR LOWER(menu_title) LIKE '%match%')
                   AND is_deleted = 0
                 LIMIT 1`
            );
            const parentId = matchParent && matchParent.length > 0 ? matchParent[0].id : 28;

            const tournamentMenusToEnsure = [
                {
                    key: "tournament-management",
                    name: "Tournament Management",
                    title: "Tournament Management",
                    icon: "tournament-management",
                    url: "/next_panel/tournament-management",
                    order: 5,
                },
                {
                    key: "tournament-standings",
                    name: "Points Table & Standings",
                    title: "Points Table & Standings",
                    icon: "tournament-standings",
                    url: "/next_panel/tournament-standings",
                    order: 6,
                },
                {
                    key: "tournament-results",
                    name: "Tournament Results & Win List",
                    title: "Tournament Results",
                    icon: "tournament-results",
                    url: "/next_panel/tournament-results",
                    order: 7,
                },
                {
                    key: "external-team-players",
                    name: "External Team Players",
                    title: "External Team Players",
                    icon: "users",
                    url: "/next_panel/external-team-players",
                    order: 8,
                },
            ];

            for (const item of tournamentMenusToEnsure) {
                const [existing] = await connection.query(
                    "SELECT id, is_sidebar, is_active, status, is_deleted FROM cst_menu WHERE menu_url = ? OR menu_key = ? LIMIT 1",
                    [item.url, item.key]
                );
                if (!existing || existing.length === 0) {
                    const [ins] = await connection.query(
                        `INSERT INTO cst_menu (
                            parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                            menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                        ) VALUES (?, ?, ?, ?, ?, ?, 'link', ?, 1, 1, 1, 0)`,
                        [parentId, item.key, item.name, item.title, item.icon, item.url, item.order]
                    );
                    if (ins?.insertId) {
                        await connection.query(
                            `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                             SELECT ?, id FROM cst_permissions WHERE status = 1`,
                            [ins.insertId]
                        );
                    }
                } else if (existing[0].is_deleted === 1 || existing[0].is_sidebar === 0) {
                    await connection.query(
                        "UPDATE cst_menu SET is_sidebar = 1, is_active = 1, status = 1, is_deleted = 0 WHERE id = ?",
                        [existing[0].id]
                    );
                    await connection.query(
                        `INSERT IGNORE INTO cst_menu_permissions (menu_id, permission_id)
                         SELECT ?, id FROM cst_permissions WHERE status = 1`,
                        [existing[0].id]
                    );
                }
            }
        } catch (_) {}

        // Auto-ensure "Message Center" menu (strictly for Super Admin, Academy Admin & Branch Admin)
        try {
            await ensureMessageCenterMenu(connection);
        } catch (_) {}

        // Auto-ensure "QR Code Management" menu under SaaS Subscriptions (Super Admin only)
        try {
            const [subsParent] = await connection.query(
                `SELECT id FROM cst_menu
                 WHERE (menu_key = 'subscriptions' OR LOWER(menu_title) LIKE '%saas subscription%')
                   AND is_deleted = 0
                 ORDER BY id ASC
                 LIMIT 1`
            );
            if (subsParent && subsParent.length > 0) {
                const subParentId = subsParent[0].id;
                const [existingQrMenu] = await connection.query(
                    `SELECT id, is_deleted, is_sidebar FROM cst_menu
                     WHERE menu_key = 'saas-qr-management'
                        OR menu_url = '/next_panel/saas-subscriptions/qr-management'
                     LIMIT 1`
                );
                if (!existingQrMenu || existingQrMenu.length === 0) {
                    await connection.query(
                        `INSERT INTO cst_menu (
                            parent_id, menu_key, menu_name, menu_title, menu_icon, menu_url,
                            menu_type, menu_order, is_sidebar, is_active, status, is_deleted
                        ) VALUES (?, 'saas-qr-management', 'QR Code Management', 'QR Code Management', 'qr-code', '/next_panel/saas-subscriptions/qr-management', 'link', 6, 1, 1, 1, 0)`,
                        [subParentId]
                    );
                } else if (existingQrMenu[0].is_deleted === 1 || existingQrMenu[0].is_sidebar === 0) {
                    await connection.query(
                        "UPDATE cst_menu SET parent_id = ?, is_sidebar = 1, is_active = 1, status = 1, is_deleted = 0 WHERE id = ?",
                        [subParentId, existingQrMenu[0].id]
                    );
                }
            }
        } catch (_) {}

        const { searchParams } = new URL(request.url);

        const parent_id = searchParams.get("parent_id");
        const menu_type = searchParams.get("menu_type");
        const is_sidebar = searchParams.get("is_sidebar");
        const is_active = searchParams.get("is_active");
        const status = searchParams.get("status");
        const is_deleted = searchParams.get("is_deleted");
        const search = searchParams.get("search");

        const page = Math.max(
            Number(searchParams.get("page") || 1),
            1
        );

        const limit = Math.min(
            Math.max(
                Number(searchParams.get("limit") || 10),
                1
            ),
            100
        );

        const offset = (page - 1) * limit;

        const where = [];
        const values = [];

        if (parent_id !== null && parent_id !== "") {
            if (parent_id === "0" || parent_id === "null") {
                where.push("m.parent_id IS NULL");
            } else {
                where.push("m.parent_id = ?");
                values.push(parent_id);
            }
        }

        if (menu_type) {
            where.push("m.menu_type = ?");
            values.push(menu_type);
        }

        if (is_sidebar !== null && is_sidebar !== "") {
            where.push("m.is_sidebar = ?");
            values.push(is_sidebar);
        }

        if (is_active !== null && is_active !== "") {
            where.push("m.is_active = ?");
            values.push(is_active);
        }

        if (status !== null && status !== "") {
            where.push("m.status = ?");
            values.push(status);
        }

        if (is_deleted !== null && is_deleted !== "") {
            where.push("m.is_deleted = ?");
            values.push(is_deleted);
        } else {
            where.push("m.is_deleted = 0");
        }

        if (search) {
            where.push(`
                (
                    m.menu_key LIKE ?
                    OR m.menu_name LIKE ?
                    OR m.menu_title LIKE ?
                    OR m.menu_url LIKE ?
                    OR pm.menu_name LIKE ?
                )
            `);

            const searchValue = `%${search}%`;

            values.push(
                searchValue,
                searchValue,
                searchValue,
                searchValue,
                searchValue
            );
        }

        const whereSql = where.length
            ? `WHERE ${where.join(" AND ")}`
            : "";

        // Count
        const [countRows] = await connection.query(
            `
            SELECT COUNT(*) AS total

            FROM cst_menu m

            LEFT JOIN cst_menu pm
                ON pm.id = m.parent_id

            ${whereSql}
            `,
            values
        );

        const total = Number(countRows[0]?.total || 0);

        // List
        const [rows] = await connection.query(
            `
            SELECT
                m.id,
                m.parent_id,
                m.menu_key,
                m.menu_name,
                m.menu_title,
                m.menu_icon,
                m.menu_url,
                m.menu_type,
                m.menu_order,
                m.is_sidebar,
                m.is_active,
                m.status,
                m.is_deleted,
                m.created_at,
                m.updated_at,

                pm.menu_name AS parent_menu_name,
                pm.menu_title AS parent_menu_title

            FROM cst_menu m

            LEFT JOIN cst_menu pm
                ON pm.id = m.parent_id

            ${whereSql}

            ORDER BY
                m.menu_order ASC,
                m.id ASC

            LIMIT ? OFFSET ?
            `,
            [
                ...values,
                limit,
                offset,
            ]
        );

        return NextResponse.json({
            success: true,
            data: rows,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });

    } catch (error) {
        console.error("GET menu error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch menus",
                error: error.message,
            },
            { status: 500 }
        );

    } finally {
        if (connection) {
            connection.release();
        }
    }
}


// POST - Create menu
export async function POST(request) {
    let connection;

    try {
        const authUser = await getAuthenticatedUser(request);
        if (!authUser || !authUser.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Only super admin can manage system menus." },
                { status: 403 }
            );
        }

        connection = await pool.getConnection();

        const body = await request.json();

        const {
            parent_id = null,
            menu_key,
            menu_name,
            menu_title,
            menu_icon = null,
            menu_url = null,
            menu_type = "module",
            menu_order = 0,
            is_sidebar = 1,
            is_active = 1,
            status = 1,
        } = body;

        // Required validation
        const errors = {};
        if (!menu_key?.trim()) errors.menu_key = "Menu key is required.";
        if (!menu_name?.trim()) errors.menu_name = "Menu name is required.";
        if (!menu_title?.trim()) errors.menu_title = "Menu title is required.";

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Validation failed",
                    errors,
                },
                { status: 400 }
            );
        }

        // Validate menu type
        const allowedMenuTypes = [
            "module",
            "link",
            "heading",
        ];

        if (!allowedMenuTypes.includes(menu_type)) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "menu_type must be module, link, or heading",
                },
                { status: 400 }
            );
        }

        // Check duplicate menu_key
        const [duplicateRows] = await connection.query(
            `
            SELECT id
            FROM cst_menu
            WHERE menu_key = ?
            LIMIT 1
            `,
            [menu_key]
        );

        if (duplicateRows.length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "menu_key already exists",
                    errors: { menu_key: "Menu key already exists." },
                },
                { status: 409 }
            );
        }

        // Check parent menu
        if (parent_id !== null && parent_id !== "") {
            const [parentRows] = await connection.query(
                `
                SELECT id
                FROM cst_menu
                WHERE id = ?
                  AND is_deleted = 0
                LIMIT 1
                `,
                [parent_id]
            );

            if (parentRows.length === 0) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Parent menu not found",
                    },
                    { status: 404 }
                );
            }
        }

        const [result] = await connection.query(
            `
            INSERT INTO cst_menu
            (
                parent_id,
                menu_key,
                menu_name,
                menu_title,
                menu_icon,
                menu_url,
                menu_type,
                menu_order,
                is_sidebar,
                is_active,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                parent_id || null,
                menu_key,
                menu_name,
                menu_title,
                menu_icon || null,
                menu_url || null,
                menu_type,
                Number(menu_order),
                Number(is_sidebar) ? 1 : 0,
                Number(is_active) ? 1 : 0,
                Number(status) ? 1 : 0,
            ]
        );

        return NextResponse.json(
            {
                success: true,
                message: "Menu created successfully",
                data: {
                    id: result.insertId,
                },
            },
            { status: 201 }
        );

    } catch (error) {
        console.error("POST menu error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to create menu",
                error: error.message,
            },
            { status: 500 }
        );

    } finally {
        if (connection) {
            connection.release();
        }
    }
}