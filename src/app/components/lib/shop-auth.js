import jwt from "jsonwebtoken";
import pool from "./db";
import { getAuthUser } from "./rbac";
import { getPublicJwtSecret } from "./jwt-config";
import { getAuthenticatedUser } from "./tenant-isolation";

/**
 * Resolves either an authenticated Academy User (auth_token / Bearer)
 * or an authenticated Public User (public_auth_token / Bearer).
 */
export async function getShopActor(request) {
    // 1. Try Academy User first
    const academyAuth = await getAuthenticatedUser(request, { skipSubscriptionCheck: true });
    if (academyAuth?.user?.id) {
        const u = academyAuth.user;
        return {
            authenticated: true,
            isPublic: false,
            user: u,
            userId: Number(u.id),
            academyId: u.academy_id ? Number(u.academy_id) : null,
            branchId: u.branch_id ? Number(u.branch_id) : null,
            assignedBranchIds: Array.isArray(u.assignedBranchIds) ? u.assignedBranchIds : [],
            isSuperAdmin: Boolean(u.isSuperAdmin),
            isAcademyAdmin: Boolean(u.isAcademyAdmin),
            isBranchAdmin: Boolean(u.isBranchAdmin),
            isAccountant: Boolean(u.isAccountant),
            isPlayer: Boolean(u.isPlayer),
            isCoach: Boolean(u.isCoach),
        };
    }

    // 2. Try Public User (cookie or Bearer token)
    let publicToken = null;
    try {
        if (request && typeof request.cookies?.get === "function") {
            publicToken = request.cookies.get("public_auth_token")?.value || null;
        }
        if (!publicToken && request && typeof request.headers?.get === "function") {
            const authHeader = request.headers.get("authorization");
            if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
                publicToken = authHeader.slice(7).trim();
            }
        }
        if (!publicToken) {
            const nextHeaders = await import("next/headers");
            const cookieStore = await nextHeaders.cookies();
            publicToken = cookieStore.get("public_auth_token")?.value || null;
        }
    } catch (_) {}

    if (publicToken) {
        try {
            const decoded = jwt.verify(publicToken, getPublicJwtSecret());
            const publicId = decoded?.public_user_id;
            if (publicId) {
                const [rows] = await pool.query(
                    `SELECT id, name, email, phone, address, profile_image, user_type, status, is_deleted
                     FROM cst_public_users
                     WHERE id = ?
                     LIMIT 1`,
                    [publicId]
                );
                if (rows.length > 0 && Number(rows[0].is_deleted) !== 1 && Number(rows[0].status) === 1) {
                    const pu = rows[0];
                    return {
                        authenticated: true,
                        isPublic: true,
                        user: {
                            id: Number(pu.id),
                            name: pu.name,
                            first_name: pu.name?.split(" ")[0] || pu.name,
                            last_name: pu.name?.split(" ").slice(1).join(" ") || "",
                            email: pu.email || "",
                            phone: pu.phone || "",
                            address: pu.address || "",
                            user_type: pu.user_type || "Public User",
                            is_public: true,
                        },
                        userId: Number(pu.id),
                        academyId: null,
                        branchId: null,
                        assignedBranchIds: [],
                        isSuperAdmin: false,
                        isAcademyAdmin: false,
                        isBranchAdmin: false,
                        isAccountant: false,
                        isPlayer: false,
                        isCoach: false,
                    };
                }
            }
        } catch (_) {
            // Also check if public token was passed without matching secret -> ignore
        }
    }

    // Fallback check via getAuthUser directly if tenant-isolation failed on anything
    const fallbackAcademy = await getAuthUser(request);
    if (fallbackAcademy?.id) {
        return {
            authenticated: true,
            isPublic: false,
            user: fallbackAcademy,
            userId: Number(fallbackAcademy.id),
            academyId: fallbackAcademy.academy_id ? Number(fallbackAcademy.academy_id) : null,
            branchId: fallbackAcademy.branch_id ? Number(fallbackAcademy.branch_id) : null,
            assignedBranchIds: fallbackAcademy.branch_id ? [Number(fallbackAcademy.branch_id)] : [],
            isSuperAdmin: Boolean(fallbackAcademy.isSuperAdmin),
            isAcademyAdmin: Boolean(fallbackAcademy.isAcademyAdmin),
            isBranchAdmin: Boolean(fallbackAcademy.isBranchAdmin),
            isAccountant: Boolean(fallbackAcademy.isAccountant),
            isPlayer: Boolean(fallbackAcademy.isPlayer),
            isCoach: Boolean(fallbackAcademy.isCoach),
        };
    }

    return null;
}

/**
 * Fetches authoritative read-only contact info and branch restriction rules
 * directly from the database for an authenticated shop actor.
 */
export async function getAuthoritativeCheckoutProfile(connectionOrPool, actor) {
    if (!actor || !actor.authenticated) return null;

    if (actor.isPublic) {
        const [rows] = await connectionOrPool.query(
            `SELECT id, name, email, phone, address, user_type
             FROM cst_public_users
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [actor.userId]
        );
        const pu = rows[0] || actor.user || {};
        return {
            user_id: Number(actor.userId),
            is_public: true,
            full_name: String(pu.name || "").trim() || "Customer",
            phone: String(pu.phone || "").trim(),
            email: String(pu.email || "").trim(),
            address: String(pu.address || "").trim(),
            academy_id: null,
            academy_name: null,
            branch_id: null,
            branch_name: null,
            assigned_branch_ids: [],
            is_super_admin: false,
            is_academy_admin: false,
            is_branch_locked: false,
            user_type: pu.user_type || "Public User",
        };
    }

    const [users] = await connectionOrPool.query(
        `SELECT
            u.id,
            u.academy_id,
            u.branch_id,
            u.first_name,
            u.last_name,
            u.email,
            u.phone,
            u.user_type,
            a.academy_name,
            b.branch_name
         FROM cst_users u
         LEFT JOIN cst_academy a ON a.id = u.academy_id
         LEFT JOIN cst_branch b ON b.id = u.branch_id
         WHERE u.id = ? AND u.is_deleted = 0
         LIMIT 1`,
        [actor.userId]
    );

    if (!users || users.length === 0) return null;
    const u = users[0];

    // Fetch address from admission profile if available (for players / enrolled users)
    let addressParts = [];
    try {
        const [admRows] = await connectionOrPool.query(
            `SELECT address, city, state, pin_code
             FROM cst_admission_players
             WHERE user_id = ? AND is_deleted = 0
             ORDER BY id DESC
             LIMIT 1`,
            [actor.userId]
        );
        if (admRows.length > 0) {
            const ad = admRows[0];
            addressParts = [ad.address, ad.city, ad.state, ad.pin_code]
                .map((x) => String(x || "").trim())
                .filter(Boolean);
        }
    } catch (_) {}

    // Fallback to branch address if personal address is not recorded
    let branchAddress = "";
    if (u.branch_id) {
        try {
            const [brRows] = await connectionOrPool.query(
                `SELECT address, city, state, pin_code FROM cst_branch WHERE id = ? LIMIT 1`,
                [u.branch_id]
            );
            if (brRows.length > 0) {
                branchAddress = [brRows[0].address, brRows[0].city, brRows[0].state, brRows[0].pin_code]
                    .map((x) => String(x || "").trim())
                    .filter(Boolean)
                    .join(", ");
            }
        } catch (_) {}
    }

    const fullName = [u.first_name, u.last_name]
        .map((x) => String(x || "").trim())
        .filter(Boolean)
        .join(" ") || String(u.email || "Academy User");

    const academyId = u.academy_id ? Number(u.academy_id) : null;
    const branchId = u.branch_id ? Number(u.branch_id) : null;

    // Academy Users (non-SuperAdmin, non-multi-branch-AcademyAdmin) with a registered branch are strictly locked to it
    const isSuperAdmin = Boolean(actor.isSuperAdmin);
    const isAcademyAdmin = Boolean(actor.isAcademyAdmin);
    const assignedBranchIds = Array.isArray(actor.assignedBranchIds) ? actor.assignedBranchIds : [];
    const effectiveBranchId = branchId || (assignedBranchIds.length > 0 ? assignedBranchIds[0] : null);

    // Lock branch whenever an Academy User is NOT Super Admin and (is not Academy Admin OR has an explicit registered branch)
    const isBranchLocked = !isSuperAdmin && (!isAcademyAdmin || Boolean(effectiveBranchId)) && Boolean(effectiveBranchId);

    return {
        user_id: Number(u.id),
        is_public: false,
        full_name: fullName,
        phone: String(u.phone || "").trim(),
        email: String(u.email || "").trim(),
        address: addressParts.join(", ") || branchAddress || "",
        academy_id: academyId,
        academy_name: u.academy_name || null,
        branch_id: effectiveBranchId,
        branch_name: u.branch_name || null,
        assigned_branch_ids: assignedBranchIds,
        is_super_admin: isSuperAdmin,
        is_academy_admin: isAcademyAdmin,
        is_branch_locked: isBranchLocked,
        user_type: u.user_type || "Academy User",
    };
}
