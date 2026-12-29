/**
 * Canonical Role Constants and Pure Route Validation
 * Safe for Client Components, Middleware, and Server APIs.
 */

export const ROLES = {
    SUPER_ADMIN: "SUPER_ADMIN",
    ACADEMY_ADMIN: "ACADEMY_ADMIN",
    BRANCH_ADMIN: "BRANCH_ADMIN",
    MANAGEMENT: "MANAGEMENT",
    ACCOUNTANT: "ACCOUNTANT",
    COACH: "COACH",
    STAFF: "STAFF",
    GROUND_STAFF: "GROUND_STAFF",
    UMPIRE: "UMPIRE",
    PLAYER: "PLAYER",
    PUBLIC_USER: "PUBLIC_USER",
};

/**
 * Normalizes user_type string into a canonical role key
 */
export function getUserRole(user) {
    if (!user) return null;

    if (user.isUmpire) return ROLES.UMPIRE;

    const roleId = Number(user.role_id || user.role);
    if (roleId === 1) return ROLES.SUPER_ADMIN;
    if (roleId === 2) return ROLES.ACADEMY_ADMIN;
    if (roleId === 3) return ROLES.BRANCH_ADMIN;
    if (roleId === 4) return ROLES.COACH;
    if (roleId === 7) return ROLES.PLAYER;
    if (roleId === 31) return ROLES.UMPIRE;

    const raw = String(user.user_type || user.role_name || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

    if (raw.includes("super")) return ROLES.SUPER_ADMIN;
    if (raw.includes("management")) return ROLES.MANAGEMENT;
    if (raw.includes("academyadmin") || raw.includes("academy")) return ROLES.ACADEMY_ADMIN;
    if (raw.includes("branchadmin") || raw.includes("branch")) return ROLES.BRANCH_ADMIN;
    if (raw.includes("account") || raw.includes("accountant") || raw.includes("accountent")) return ROLES.ACCOUNTANT;
    if (raw.includes("coach")) return ROLES.COACH;
    if (raw.includes("groundstaff") || raw.includes("staffground")) return ROLES.GROUND_STAFF;
    if (raw.includes("staff")) return ROLES.STAFF;
    if (raw.includes("umpire")) return ROLES.UMPIRE;
    if (raw.includes("player") || raw === "7" || String(user.user_type) === "7") return ROLES.PLAYER;
    if (raw.includes("public")) return ROLES.PUBLIC_USER;

    // If an academy is assigned, user belongs to that academy (not Super Admin)
    if (user.academy_id) {
        if (user.branch_id) return ROLES.BRANCH_ADMIN;
        return ROLES.ACADEMY_ADMIN;
    }

    return ROLES.SUPER_ADMIN;
}

/**
 * Standard Allowed Routes per Role (Enterprise Best-Practice Standard)
 */
export const ROLE_ALLOWED_ROUTES = {
    [ROLES.SUPER_ADMIN]: ["*"],

    [ROLES.ACADEMY_ADMIN]: [
        "/next_panel/dashboard",
        "/next_panel/branches",
        "/next_panel/age-groups",
        "/next_panel/programs",
        "/next_panel/coaches",
        "/next_panel/staff",
        "/next_panel/batches",
        "/next_panel/batch-coaches",
        "/next_panel/batch-players",
        "/next_panel/admission-players",
        "/next_panel/outside-players",
        "/next_panel/Players",
        "/next_panel/attendance",
        "/next_panel/user-weekly-off",
        "/next_panel/staff-salary",
        "/next_panel/staff-salary-payments",
        "/next_panel/staff-salary-transactions",
        "/next_panel/player-attendance",
        "/next_panel/player-program-fees",
        "/next_panel/player-fees-matrix",
        "/next_panel/fee-status",
        "/next_panel/fee-payments",
        "/next_panel/player-payments",
        "/next_panel/grounds",
        "/next_panel/ground-slots",
        "/next_panel/ground-availability",
        "/next_panel/ground-bookings",
        "/next_panel/ground-booking-requests",
        "/next_panel/ground-payments",
        "/next_panel/ground-images",
        "/next_panel/matches",
        "/next_panel/match-types",
        "/next_panel/match-management",
        "/next_panel/match-innings",
        "/next_panel/match-players",
        "/next_panel/match-scorecard",
        "/next_panel/match-bowling-scorecard",
        "/next_panel/tournaments",
        "/next_panel/tournament-management",
        "/next_panel/tournament-matches",
        "/next_panel/tournament-teams",
        "/next_panel/tournament-team-players",
        "/next_panel/teams",
        "/next_panel/team-players",
        "/next_panel/products",
        "/next_panel/product-categories",
        "/next_panel/product-images",
        "/next_panel/product-stock",
        "/next_panel/orders",
        "/next_panel/my-orders",
        "/next_panel/cart",
        "/next_panel/order-payments",
        "/next_panel/account",
        "/next_panel/umpire-payments",
        "/next_panel/individual-training",
        "/next_panel/gallery-categories",
        "/next_panel/gallery-albums",
        "/next_panel/gallery-images",
        "/next_panel/gallery-videos",
        "/next_panel/gallery-management",
        "/next_panel/public-users",
        "/next_panel/password-resets",
        "/next_panel/umpires",
        "/next_panel/umpire-payments",
        "/next_panel/financial-summary",
        "/next_panel/email-center",
        "/next_panel/message-center",
        "/next_panel/login-logs",
        "/next_panel/subscription-plans",
        "/next_panel/academy-subscriptions",
        "/next_panel/subscription-payments",
        "/next_panel/subscription-history",
        "/next_panel/Settings",
    ],

    [ROLES.BRANCH_ADMIN]: [
        "/next_panel/dashboard",
        "/next_panel/users",
        "/next_panel/user-branches",
        "/next_panel/age-groups",
        "/next_panel/programs",
        "/next_panel/coaches",
        "/next_panel/staff",
        "/next_panel/batches",
        "/next_panel/batch-coaches",
        "/next_panel/batch-players",
        "/next_panel/admission-players",
        "/next_panel/outside-players",
        "/next_panel/Players",
        "/next_panel/attendance",
        "/next_panel/user-weekly-off",
        "/next_panel/staff-salary",
        "/next_panel/staff-salary-payments",
        "/next_panel/staff-salary-transactions",
        "/next_panel/player-attendance",
        "/next_panel/player-program-fees",
        "/next_panel/player-fees-matrix",
        "/next_panel/fee-status",
        "/next_panel/fee-payments",
        "/next_panel/player-payments",
        "/next_panel/grounds",
        "/next_panel/ground-slots",
        "/next_panel/ground-availability",
        "/next_panel/ground-bookings",
        "/next_panel/ground-booking-requests",
        "/next_panel/ground-payments",
        "/next_panel/ground-images",
        "/next_panel/matches",
        "/next_panel/match-types",
        "/next_panel/match-management",
        "/next_panel/match-innings",
        "/next_panel/match-players",
        "/next_panel/match-scorecard",
        "/next_panel/match-bowling-scorecard",
        "/next_panel/tournaments",
        "/next_panel/tournament-management",
        "/next_panel/tournament-matches",
        "/next_panel/tournament-teams",
        "/next_panel/tournament-team-players",
        "/next_panel/teams",
        "/next_panel/team-players",
        "/next_panel/products",
        "/next_panel/product-categories",
        "/next_panel/product-images",
        "/next_panel/product-stock",
        "/next_panel/orders",
        "/next_panel/my-orders",
        "/next_panel/cart",
        "/next_panel/order-payments",
        "/next_panel/account",
        "/next_panel/umpire-payments",
        "/next_panel/individual-training",
        "/next_panel/gallery-categories",
        "/next_panel/gallery-albums",
        "/next_panel/gallery-images",
        "/next_panel/gallery-videos",
        "/next_panel/gallery-management",
        "/next_panel/public-users",
        "/next_panel/password-resets",
        "/next_panel/umpires",
        "/next_panel/umpire-payments",
        "/next_panel/financial-summary",
        "/next_panel/email-center",
        "/next_panel/message-center",
        "/next_panel/login-logs",
        "/next_panel/subscription-plans",
        "/next_panel/academy-subscriptions",
        "/next_panel/subscription-payments",
        "/next_panel/subscription-history",
        "/next_panel/Settings",
    ],

    [ROLES.MANAGEMENT]: [
        "/next_panel/dashboard",
        "/next_panel/batches",
        "/next_panel/batch-coaches",
        "/next_panel/batch-players",
        "/next_panel/admission-players",
        "/next_panel/outside-players",
        "/next_panel/coaches",
        "/next_panel/staff",
        "/next_panel/attendance",
        "/next_panel/user-weekly-off",
        "/next_panel/staff-salary",
        "/next_panel/staff-salary-payments",
        "/next_panel/staff-salary-transactions",
        "/next_panel/player-attendance",
        "/next_panel/matches",
        "/next_panel/match-management",
        "/next_panel/tournaments",
        "/next_panel/tournament-management",
        "/next_panel/grounds",
        "/next_panel/ground-bookings",
        "/next_panel/products",
        "/next_panel/orders",
        "/next_panel/my-orders",
        "/next_panel/cart",
        "/next_panel/umpire-payments",
        "/next_panel/financial-summary",
    ],

    [ROLES.ACCOUNTANT]: [
        "/next_panel/dashboard",
        "/next_panel/attendance",
        "/next_panel/fee-status",
        "/next_panel/fee-payments",
        "/next_panel/player-attendance",
        "/next_panel/player-program-fees",
        "/next_panel/player-payments",
        "/next_panel/player-fees-matrix",
        "/next_panel/ground-payments",
        "/next_panel/orders",
        "/next_panel/my-orders",
        "/next_panel/cart",
        "/next_panel/order-payments",
        "/next_panel/account",
        "/next_panel/umpire-payments",
        "/next_panel/financial-summary",
    ],

    [ROLES.COACH]: [
        "/next_panel/dashboard",
        "/next_panel/attendance",
        "/next_panel/batches",
        "/next_panel/batch-players",
        "/next_panel/player-attendance",
        "/next_panel/player-program-fees",
        "/next_panel/player-fees-matrix",
        "/next_panel/fee-status",
        "/next_panel/my-orders",
        "/next_panel/cart",
        "/next_panel/orders",
        "/next_panel/account",
    ],

    [ROLES.PLAYER]: [
        "/next_panel/player-dashboard",
        "/next_panel/dashboard",
        "/next_panel/attendance",
        "/next_panel/fee-status",
        "/next_panel/player-program-fees",
        "/next_panel/player-messages",
        "/next_panel/my-orders",
        "/next_panel/cart",
        "/next_panel/orders",
        "/next_panel/account",
    ],

    [ROLES.STAFF]: [
        "/next_panel/dashboard",
        "/next_panel/attendance",
        "/next_panel/batches",
        "/next_panel/batch-players",
        "/next_panel/player-attendance",
        "/next_panel/grounds",
        "/next_panel/ground-bookings",
        "/next_panel/ground-slots",
        "/next_panel/ground-availability",
        "/next_panel/my-orders",
        "/next_panel/cart",
        "/next_panel/account",
    ],

    [ROLES.GROUND_STAFF]: [
        "/next_panel/dashboard",
        "/next_panel/attendance",
        "/next_panel/grounds",
        "/next_panel/ground-slots",
        "/next_panel/ground-availability",
        "/next_panel/ground-bookings",
        "/next_panel/my-orders",
        "/next_panel/cart",
        "/next_panel/account",
    ],

    [ROLES.UMPIRE]: [
        "/next_panel/dashboard",
        "/next_panel/matches",
        "/next_panel/match-management",
        "/next_panel/match-scorecard",
        "/next_panel/match-players",
        "/next_panel/match-innings",
        "/next_panel/match-bowling-scorecard",
        "/next_panel/ground-bookings",
        "/next_panel/ground-availability",
        "/next_panel/umpires",
        "/next_panel/my-orders",
        "/next_panel/cart",
        "/next_panel/account",
    ],
};

/**
 * Checks whether a pathname is permitted for a role
 */
export function isRoutePermittedForRole(roleKey, pathname) {
    if (!roleKey) return false;
    const normalized = pathname.toLowerCase().replace(/\/$/, "");
    if (
        normalized === "/next_panel/account" ||
        normalized.startsWith("/next_panel/account/") ||
        normalized === "/next_panel/my-orders" ||
        normalized.startsWith("/next_panel/my-orders/") ||
        normalized === "/next_panel/cart" ||
        normalized.startsWith("/next_panel/cart/")
    ) {
        return true;
    }
    const allowed = ROLE_ALLOWED_ROUTES[roleKey];
    if (!allowed) return false;
    if (allowed.includes("*")) return true;

    return allowed.some((route) => {
        const normRoute = route.toLowerCase().replace(/\/$/, "");
        return normalized === normRoute || normalized.startsWith(normRoute + "/");
    });
}
