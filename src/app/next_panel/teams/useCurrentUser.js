"use client";

import { useUser } from "../components/UserContext";

export const ROLES = {
    SUPER: "super_admin",
    ACADEMY: "academy_admin",
    BRANCH: "branch_admin",
};

// Tolerant of "Super Admin", "super-admin", "academy_admin", flags, and numeric role_id
function normalizeRole(user) {
    if (!user) return null;
    if (user.isSuperAdmin === true || Number(user.role_id) === 1 || String(user.user_type) === "1") {
        return ROLES.SUPER;
    }
    if (user.isAcademyAdmin === true || Number(user.role_id) === 2) return ROLES.ACADEMY;
    if (user.isBranchAdmin === true || Number(user.role_id) === 3) return ROLES.BRANCH;
    const r = String(user.role ?? user.role_name ?? user.user_role ?? user.user_type ?? "").toLowerCase();
    if (r.includes("super")) return ROLES.SUPER;
    if (r.includes("academy")) return ROLES.ACADEMY;
    if (r.includes("branch")) return ROLES.BRANCH;
    return null;
}

export default function useCurrentUser() {
    const ctx = useUser();
    const user = ctx && "user" in ctx ? ctx.user : ctx;

    // No loading flag in the context? Treat "no user yet" as still loading.
    const ready = ctx && "loading" in ctx ? !ctx.loading : Boolean(user);
    const role = normalizeRole(user);

    return {
        ready,
        id: user?.id ?? null,
        role,
        isSuper: role === ROLES.SUPER,
        isAcademyAdmin: role === ROLES.ACADEMY,
        isBranchAdmin: role === ROLES.BRANCH,
        academyId: user?.academy_id ?? null,
        branchId: user?.branch_id ?? null,
        academyName: user?.academy_name ?? null,
        branchName: user?.branch_name ?? null,
        user,
    };
}
