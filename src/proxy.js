import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { ROLE_ALLOWED_ROUTES } from "@/app/components/lib/rbac-rules";
import { getJwtSecret } from "@/app/components/lib/jwt-config";

const PANEL_PREFIX = "/next_panel";
const LOGIN_PATH = "/login";
const NO_PERMISSION_PATH = `${PANEL_PREFIX}/no-permission`;

const MANAGEMENT_MODULES = {
    [`${PANEL_PREFIX}/match-management`]: [
        `${PANEL_PREFIX}/matches`,
        `${PANEL_PREFIX}/teams`,
        `${PANEL_PREFIX}/team-players`,
        `${PANEL_PREFIX}/match-players`,
    ],
    [`${PANEL_PREFIX}/tournament-management`]: [
        `${PANEL_PREFIX}/tournaments`,
        `${PANEL_PREFIX}/tournament-teams`,
        `${PANEL_PREFIX}/tournament-team-players`,
        `${PANEL_PREFIX}/tournament-matches`,
    ],
};

// Rate limiter for authentication and password reset endpoints
const rateLimitMap = new Map();
const LOGIN_FLOOD_WINDOW_MS = 60 * 1000;
const MAX_LOGIN_FLOOD_PER_IP = 120; // Shared Wi-Fi safe ceiling; failed-only limits run inside login routes
const OTP_REQUEST_WINDOW_MS = 10 * 60 * 1000;
const MAX_OTP_REQUESTS_PER_IP = 5;
const OTP_VERIFY_WINDOW_MS = 10 * 60 * 1000;
const MAX_OTP_VERIFY_PER_IP = 10;

function checkProxyRateLimit(ip, bucketKey, windowMs, maxAttempts) {
    const key = `${ip}:${bucketKey}`;
    const now = Date.now();
    const entry = rateLimitMap.get(key);

    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
        return { limited: false, retryAfterSeconds: 0 };
    }

    entry.count += 1;
    if (entry.count > maxAttempts) {
        return {
            limited: true,
            retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
        };
    }
    return { limited: false, retryAfterSeconds: 0 };
}

if (typeof setInterval !== "undefined") {
    setInterval(() => {
        const now = Date.now();
        for (const [key, val] of rateLimitMap.entries()) {
            if (now > val.resetAt) {
                rateLimitMap.delete(key);
            }
        }
    }, 5 * 60 * 1000).unref?.();
}

function applySecurityHeaders(response) {
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "SAMEORIGIN");
    response.headers.set("X-XSS-Protection", "1; mode=block");
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    return response;
}

function normalizeMenuPath(value) {
    if (typeof value !== "string" || !value.trim()) return null;

    let path = value.trim().startsWith("/") ? value.trim() : `/${value.trim()}`;
    path = path.length > 1 ? path.replace(/\/+$/, "") : path;

    if (path === PANEL_PREFIX || path.startsWith(`${PANEL_PREFIX}/`)) return path;
    return `${PANEL_PREFIX}${path}`;
}

function matchesMenuPath(pathname, menuPath) {
    return pathname === menuPath || pathname.startsWith(`${menuPath}/`);
}

function hasPagePermission(pathname, permissions) {
    if (permissions.includes("*")) return true;
    const requiredPaths = MANAGEMENT_MODULES[pathname] || [pathname];

    return permissions.some((permission) => {
        const rawUrl = typeof permission === "string" ? permission : permission?.menu_url;
        const menuPath = normalizeMenuPath(rawUrl);
        return menuPath && requiredPaths.some((requiredPath) => matchesMenuPath(requiredPath, menuPath));
    });
}

// Strictly Admin-Only APIs: ANY method (GET, POST, PUT, DELETE) requires valid admin auth
const ADMIN_ONLY_APIS = [
    "/api/users",
    "/api/roles",
    "/api/permissions",
    "/api/role-permissions",
    "/api/menu",
    "/api/menu-permissions",
    "/api/user-roles",
    "/api/user-branches",
    "/api/user-programs",
    "/api/fee-payments",
    "/api/fee-status",
    "/api/player-payments",
    "/api/ground-payments",
    "/api/order-payments",
    "/api/player-program-fees",
    "/api/player-dashboard",
    "/api/password-resets",
    "/api/admission-players",
    "/api/outside-players",
    "/api/staff",
    "/api/student-enquiries-flowup",
    "/api/individual-training",
    "/api/batches",
    "/api/batch-coaches",
    "/api/batch-players",
    "/api/player-attendance",
    "/api/attendance",
    "/api/user-weekly-off",
    "/api/staff-salary",
    "/api/staff-salary-payments",
    "/api/staff-salary-transactions",
    "/api/auth/login-logs",
    "/api/external-grounds",
    "/api/external-ground-bookings",
    "/api/notifications",
    "/api/saas-qr",
    "/api/academy-subscriptions",
    "/api/subscription-payments",
    "/api/subscription-renew",
    "/api/subscription-recharge",
    "/api/subscription-extend",
    "/api/subscription-history",
    "/api/subscription-reports",
];

// Resource APIs where GET is public/viewable, but modifications (POST, PUT, PATCH, DELETE) require admin auth
const PROTECTED_MUTATIONS = [
    "/api/student-enquiries",
    "/api/matches",
    "/api/match-innings",
    "/api/match-players",
    "/api/match-scorecard",
    "/api/match-bowling-scorecard",
    "/api/tournaments",
    "/api/tournament-matches",
    "/api/tournament-teams",
    "/api/tournament-team-players",
    "/api/products",
    "/api/product-categories",
    "/api/product-images",
    "/api/product-stock",
    "/api/gallery-albums",
    "/api/gallery-categories",
    "/api/gallery-images",
    "/api/gallery-videos",
    "/api/academies",
    "/api/branch",
    "/api/ground",
    "/api/ground-slots",
    "/api/coaches",
    "/api/programs",
    "/api/age-groups",
    "/api/teams",
    "/api/team-players",
    "/api/public-users",
    "/api/subscription-plans",
];

export function proxy(request) {
    const { pathname } = request.nextUrl;
    const method = request.method.toUpperCase();
    const isPanelRequest = pathname === PANEL_PREFIX || pathname.startsWith(`${PANEL_PREFIX}/`);
    const isApiRequest = pathname.startsWith("/api");

    // Extract auth token from cookie or Bearer authorization header
    const token =
        request.cookies.get("auth_token")?.value ||
        (request.headers.get("authorization")?.toLowerCase().startsWith("bearer ")
            ? request.headers.get("authorization").slice(7).trim()
            : null);

    let payload = null;
    if (token) {
        try {
            payload = jwt.verify(token, getJwtSecret());
        } catch {
            payload = null;
        }
    }

    // =========================================================
    // 1. API SECURITY LAYER
    // =========================================================
    if (isApiRequest) {
        // A. Rate Limiting on authentication & password reset endpoints
        const forwarded = request.headers.get("x-forwarded-for");
        const ip = (forwarded ? forwarded.split(",")[0].trim() : null) || request.headers.get("x-real-ip") || "127.0.0.1";

        if (pathname.startsWith("/api/auth/forgot-password/request-code")) {
            const rl = checkProxyRateLimit(ip, "otp-request", OTP_REQUEST_WINDOW_MS, MAX_OTP_REQUESTS_PER_IP);
            if (rl.limited) {
                const res = NextResponse.json(
                    {
                        success: false,
                        message: `Too many OTP requests. Please wait ${Math.ceil(rl.retryAfterSeconds / 60)} minute(s) before trying again.`,
                        retryAfterSeconds: rl.retryAfterSeconds,
                    },
                    { status: 429 }
                );
                res.headers.set("Retry-After", String(rl.retryAfterSeconds));
                return applySecurityHeaders(res);
            }
        } else if (
            pathname.startsWith("/api/auth/forgot-password/verify-code") ||
            pathname.startsWith("/api/auth/forgot-password/reset-password") ||
            pathname.startsWith("/api/auth/forgot-password")
        ) {
            const rl = checkProxyRateLimit(ip, "otp-verify", OTP_VERIFY_WINDOW_MS, MAX_OTP_VERIFY_PER_IP);
            if (rl.limited) {
                const res = NextResponse.json(
                    {
                        success: false,
                        message: "Too many verification attempts. Please wait a few minutes and try again.",
                        retryAfterSeconds: rl.retryAfterSeconds,
                    },
                    { status: 429 }
                );
                res.headers.set("Retry-After", String(rl.retryAfterSeconds));
                return applySecurityHeaders(res);
            }
        } else if (
            pathname.startsWith("/api/auth/login") ||
            pathname.startsWith("/api/public-auth/login")
        ) {
            const rl = checkProxyRateLimit(ip, "login-flood", LOGIN_FLOOD_WINDOW_MS, MAX_LOGIN_FLOOD_PER_IP);
            if (rl.limited) {
                const res = NextResponse.json(
                    {
                        success: false,
                        message: "Too many login requests from this network. Please slow down and try again shortly.",
                        retryAfterSeconds: rl.retryAfterSeconds,
                    },
                    { status: 429 }
                );
                res.headers.set("Retry-After", String(rl.retryAfterSeconds));
                return applySecurityHeaders(res);
            }
        }

        // B. Strictly Admin-Only APIs (GET, POST, PUT, DELETE)
        // Exempt read-only authenticated shop customer endpoints that perform strict getShopActor() checks inside their handlers:
        // - GET /api/saas-qr/active and /api/saas-qr/active/image (single active QR for checkout)
        // - GET /api/order-payments (owner-scoped read for order details)
        const isActiveQrRead =
            (pathname === "/api/saas-qr/active" || pathname === "/api/saas-qr/active/image") &&
            method === "GET";
        const isOrderPaymentsRead =
            (pathname === "/api/order-payments" || pathname.startsWith("/api/order-payments/")) &&
            method === "GET";
        const isAdminOnly =
            !isActiveQrRead &&
            !isOrderPaymentsRead &&
            ADMIN_ONLY_APIS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
        if (isAdminOnly) {
            if (!payload) {
                return applySecurityHeaders(
                    NextResponse.json(
                        {
                            success: false,
                            message: "Unauthorized. Administrator authentication required.",
                        },
                        { status: 401 }
                    )
                );
            }

            const rawUserType = String(payload?.user_type || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            const rawRole = String(payload?.role || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            const userType = `${rawUserType} ${rawRole}`;
            const isPlayerUser = userType.includes("player") || rawUserType === "7" || rawRole === "7";
            const PLAYER_RESTRICTED = [
                "/api/users",
                "/api/roles",
                "/api/permissions",
                "/api/role-permissions",
                "/api/menu-permissions",
                "/api/user-roles",
                "/api/user-branches",
                "/api/staff",
                "/api/student-enquiries",
                "/api/student-enquiries-flowup",
                "/api/password-resets",
                "/api/staff-salary",
                "/api/staff-salary-payments",
                "/api/staff-salary-transactions",
                "/api/auth/login-logs",
                "/api/saas-qr",
                "/api/academy-subscriptions",
                "/api/subscription-payments",
                "/api/subscription-renew",
                "/api/subscription-recharge",
                "/api/subscription-extend",
                "/api/subscription-history",
                "/api/subscription-reports",
            ];
            const isWeeklyOffMutation =
                (pathname === "/api/user-weekly-off" || pathname.startsWith("/api/user-weekly-off/")) &&
                ["POST", "PUT", "PATCH", "DELETE"].includes(method);

            if (
                isPlayerUser &&
                (PLAYER_RESTRICTED.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)) || isWeeklyOffMutation)
            ) {
                return applySecurityHeaders(
                    NextResponse.json(
                        {
                            success: false,
                            message: "Forbidden. Players cannot access administrative management endpoints.",
                        },
                        { status: 403 }
                    )
                );
            }
        }

        // C. Protected Resource Mutations (POST, PUT, PATCH, DELETE)
        const isProtectedMutation = PROTECTED_MUTATIONS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
        if (isProtectedMutation && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
            // Allow public submission of new student enquiries / trial bookings from the website
            const isPublicEnquiryPost = pathname === "/api/student-enquiries" && method === "POST";
            if (!isPublicEnquiryPost && !payload) {
                return applySecurityHeaders(
                    NextResponse.json(
                        {
                            success: false,
                            message: "Unauthorized. Authentication required to modify resources.",
                        },
                        { status: 401 }
                    )
                );
            }
        }

        const res = NextResponse.next();
        return applySecurityHeaders(res);
    }

    // =========================================================
    // 2. ADMIN PANEL UI ROUTE PROTECTION (/next_panel)
    // =========================================================
    if (!token || !payload) {
        if (isPanelRequest) {
            const redirectUrl = new URL(`${LOGIN_PATH}?redirect=${encodeURIComponent(pathname)}`, request.url);
            const redirectRes = NextResponse.redirect(redirectUrl);
            if (token && !payload) {
                redirectRes.cookies.delete("auth_token");
            }
            return applySecurityHeaders(redirectRes);
        }

        const res = NextResponse.next();
        return applySecurityHeaders(res);
    }

    if (pathname === LOGIN_PATH) {
        return applySecurityHeaders(NextResponse.redirect(new URL(`${PANEL_PREFIX}/dashboard`, request.url)));
    }

    if (
        isPanelRequest &&
        pathname !== `${PANEL_PREFIX}/dashboard` &&
        pathname !== `${PANEL_PREFIX}/account` &&
        pathname !== `${PANEL_PREFIX}/my-orders` &&
        pathname !== NO_PERMISSION_PATH
    ) {
        const rawUserType = String(payload?.user_type || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const rawRole = String(payload?.role || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const userType = `${rawUserType} ${rawRole}`;
        const isPlayerUser = userType.includes("player") || rawUserType === "7" || rawRole === "7";

        // Super Admin
        if (userType.includes("super")) {
            return applySecurityHeaders(NextResponse.next());
        }

        // Academy Admin
        if (userType.includes("academyadmin") || userType.includes("academy")) {
            const forbiddenForAcademyAdmin = [
                `${PANEL_PREFIX}/menu`,
                `${PANEL_PREFIX}/menu-permissions`,
                `${PANEL_PREFIX}/menu-management`,
                `${PANEL_PREFIX}/permissions`,
                `${PANEL_PREFIX}/roles`,
                `${PANEL_PREFIX}/role-permissions`,
                `${PANEL_PREFIX}/user-roles`,
                `${PANEL_PREFIX}/academies`,
                `${PANEL_PREFIX}/products`,
                `${PANEL_PREFIX}/product-categories`,
                `${PANEL_PREFIX}/product-images`,
                `${PANEL_PREFIX}/product-stock`,
                `${PANEL_PREFIX}/product-stock-ledger`,
                `${PANEL_PREFIX}/qr-receive-amount`,
                `${PANEL_PREFIX}/external-grounds`,
                `${PANEL_PREFIX}/external-ground-bookings`,
                `${PANEL_PREFIX}/external-ground-history`,
                `${PANEL_PREFIX}/external-ground-reports`,
                `${PANEL_PREFIX}/saas-subscriptions`,
                `${PANEL_PREFIX}/subscription-reports`,
                `${PANEL_PREFIX}/subscription-plans/new`,
            ];
            const isPlanEditRoute =
                pathname.startsWith(`${PANEL_PREFIX}/subscription-plans/`) && pathname.endsWith("/edit");
            const isForbidden = isPlanEditRoute || forbiddenForAcademyAdmin.some((f) => matchesMenuPath(pathname, f));
            if (isForbidden) {
                return applySecurityHeaders(NextResponse.redirect(new URL(NO_PERMISSION_PATH, request.url)));
            }
            return applySecurityHeaders(NextResponse.next());
        }

        // Branch Admin
        if (userType.includes("branchadmin") || userType.includes("branch")) {
            const forbiddenForBranchAdmin = [
                `${PANEL_PREFIX}/academies`,
                `${PANEL_PREFIX}/branches`,
                `${PANEL_PREFIX}/menu`,
                `${PANEL_PREFIX}/menu-permissions`,
                `${PANEL_PREFIX}/menu-management`,
                `${PANEL_PREFIX}/permissions`,
                `${PANEL_PREFIX}/roles`,
                `${PANEL_PREFIX}/role-permissions`,
                `${PANEL_PREFIX}/user-roles`,
                `${PANEL_PREFIX}/login-logs`,
                `${PANEL_PREFIX}/products`,
                `${PANEL_PREFIX}/product-categories`,
                `${PANEL_PREFIX}/product-images`,
                `${PANEL_PREFIX}/product-stock`,
                `${PANEL_PREFIX}/product-stock-ledger`,
                `${PANEL_PREFIX}/qr-receive-amount`,
                `${PANEL_PREFIX}/external-grounds`,
                `${PANEL_PREFIX}/external-ground-bookings`,
                `${PANEL_PREFIX}/external-ground-history`,
                `${PANEL_PREFIX}/external-ground-reports`,
                `${PANEL_PREFIX}/saas-subscriptions`,
                `${PANEL_PREFIX}/subscription-reports`,
                `${PANEL_PREFIX}/subscription-plans/new`,
            ];
            const isPlanEditRouteBranch =
                pathname.startsWith(`${PANEL_PREFIX}/subscription-plans/`) && pathname.endsWith("/edit");
            const isForbidden = isPlanEditRouteBranch || forbiddenForBranchAdmin.some((f) => matchesMenuPath(pathname, f));
            if (isForbidden) {
                return applySecurityHeaders(NextResponse.redirect(new URL(NO_PERMISSION_PATH, request.url)));
            }
            return applySecurityHeaders(NextResponse.next());
        }

        // Accountant
        if (userType.includes("account")) {
            const allowedForAccountant = [
                `${PANEL_PREFIX}/dashboard`,
                `${PANEL_PREFIX}/attendance`,
                `${PANEL_PREFIX}/fee-status`,
                `${PANEL_PREFIX}/fee-payments`,
                `${PANEL_PREFIX}/player-attendance`,
                `${PANEL_PREFIX}/player-program-fees`,
                `${PANEL_PREFIX}/player-payments`,
                `${PANEL_PREFIX}/player-fees-matrix`,
                `${PANEL_PREFIX}/ground-payments`,
                `${PANEL_PREFIX}/orders`,
                `${PANEL_PREFIX}/my-orders`,
                `${PANEL_PREFIX}/cart`,
                `${PANEL_PREFIX}/order-payments`,
                `${PANEL_PREFIX}/account`,
            ];
            const isAllowed = allowedForAccountant.some((a) => matchesMenuPath(pathname, a));
            if (!isAllowed) {
                return applySecurityHeaders(NextResponse.redirect(new URL(NO_PERMISSION_PATH, request.url)));
            }
            return applySecurityHeaders(NextResponse.next());
        }

        // Coach
        if (userType.includes("coach")) {
            if (
                pathname.startsWith(`${PANEL_PREFIX}/fee-status/new`) ||
                (pathname.includes("/fee-status/") && pathname.endsWith("/edit"))
            ) {
                return applySecurityHeaders(NextResponse.redirect(new URL(`${PANEL_PREFIX}/fee-status`, request.url)));
            }
            const allowedForCoach = [
                `${PANEL_PREFIX}/dashboard`,
                `${PANEL_PREFIX}/attendance`,
                `${PANEL_PREFIX}/batches`,
                `${PANEL_PREFIX}/batch-players`,
                `${PANEL_PREFIX}/player-attendance`,
                `${PANEL_PREFIX}/fee-status`,
                `${PANEL_PREFIX}/player-program-fees`,
                `${PANEL_PREFIX}/player-fees-matrix`,
                `${PANEL_PREFIX}/my-orders`,
                `${PANEL_PREFIX}/cart`,
                `${PANEL_PREFIX}/orders`,
                `${PANEL_PREFIX}/account`,
            ];
            const isAllowed = allowedForCoach.some((a) => matchesMenuPath(pathname, a));
            if (!isAllowed) {
                return applySecurityHeaders(NextResponse.redirect(new URL(NO_PERMISSION_PATH, request.url)));
            }
            return applySecurityHeaders(NextResponse.next());
        }

        // Management
        if (userType.includes("management")) {
            const forbiddenForManagement = [
                `${PANEL_PREFIX}/menu`,
                `${PANEL_PREFIX}/menu-permissions`,
                `${PANEL_PREFIX}/menu-management`,
                `${PANEL_PREFIX}/permissions`,
                `${PANEL_PREFIX}/roles`,
                `${PANEL_PREFIX}/role-permissions`,
                `${PANEL_PREFIX}/user-roles`,
                `${PANEL_PREFIX}/academies`,
                `${PANEL_PREFIX}/staff-salary`,
                `${PANEL_PREFIX}/staff-salary-payments`,
                `${PANEL_PREFIX}/staff-salary-transactions`,
                `${PANEL_PREFIX}/message-center`,
                `${PANEL_PREFIX}/login-logs`,
                `${PANEL_PREFIX}/products`,
                `${PANEL_PREFIX}/product-categories`,
                `${PANEL_PREFIX}/product-images`,
                `${PANEL_PREFIX}/product-stock`,
                `${PANEL_PREFIX}/product-stock-ledger`,
                `${PANEL_PREFIX}/qr-receive-amount`,
                `${PANEL_PREFIX}/external-grounds`,
                `${PANEL_PREFIX}/external-ground-bookings`,
                `${PANEL_PREFIX}/external-ground-history`,
                `${PANEL_PREFIX}/external-ground-reports`,
                `${PANEL_PREFIX}/saas-subscriptions`,
                `${PANEL_PREFIX}/subscription-plans`,
                `${PANEL_PREFIX}/academy-subscriptions`,
                `${PANEL_PREFIX}/subscription-payments`,
                `${PANEL_PREFIX}/subscription-history`,
                `${PANEL_PREFIX}/subscription-reports`,
            ];
            const isForbidden = forbiddenForManagement.some((f) => matchesMenuPath(pathname, f));
            if (isForbidden) {
                return applySecurityHeaders(NextResponse.redirect(new URL(NO_PERMISSION_PATH, request.url)));
            }
            return applySecurityHeaders(NextResponse.next());
        }

        // Staff / Ground Staff
        if (userType.includes("staff")) {
            const allowedForStaff = [
                `${PANEL_PREFIX}/dashboard`,
                `${PANEL_PREFIX}/attendance`,
                `${PANEL_PREFIX}/batches`,
                `${PANEL_PREFIX}/batch-players`,
                `${PANEL_PREFIX}/player-attendance`,
                `${PANEL_PREFIX}/student-enquiries`,
                `${PANEL_PREFIX}/student-enquiries-flowup`,
                `${PANEL_PREFIX}/grounds`,
                `${PANEL_PREFIX}/ground-bookings`,
                `${PANEL_PREFIX}/ground-slots`,
                `${PANEL_PREFIX}/ground-availability`,
                `${PANEL_PREFIX}/my-orders`,
                `${PANEL_PREFIX}/cart`,
                `${PANEL_PREFIX}/account`,
            ];
            const isAllowed = allowedForStaff.some((a) => matchesMenuPath(pathname, a));
            if (!isAllowed) {
                return applySecurityHeaders(NextResponse.redirect(new URL(NO_PERMISSION_PATH, request.url)));
            }
            return applySecurityHeaders(NextResponse.next());
        }

        // Player
        if (isPlayerUser) {
            // Auto redirect /next_panel/dashboard or /next_panel to /next_panel/player-dashboard
            if (
                pathname === `${PANEL_PREFIX}/dashboard` ||
                pathname === `${PANEL_PREFIX}/dashboard/` ||
                pathname === PANEL_PREFIX ||
                pathname === `${PANEL_PREFIX}/`
            ) {
                return applySecurityHeaders(NextResponse.redirect(new URL(`${PANEL_PREFIX}/player-dashboard`, request.url)));
            }

            // Block Player from accessing Ground & Slot Booking pages
            if (
                pathname.startsWith(`${PANEL_PREFIX}/ground`) ||
                pathname.startsWith(`${PANEL_PREFIX}/slot`)
            ) {
                return applySecurityHeaders(NextResponse.redirect(new URL(`${PANEL_PREFIX}/player-dashboard`, request.url)));
            }

            if (
                pathname.startsWith(`${PANEL_PREFIX}/fee-status/new`) ||
                (pathname.includes("/fee-status/") && pathname.endsWith("/edit"))
            ) {
                return applySecurityHeaders(NextResponse.redirect(new URL(`${PANEL_PREFIX}/fee-status`, request.url)));
            }

            const allowedForPlayer = [
                `${PANEL_PREFIX}/player-dashboard`,
                `${PANEL_PREFIX}/attendance`,
                `${PANEL_PREFIX}/fee-status`,
                `${PANEL_PREFIX}/player-program-fees`,
                `${PANEL_PREFIX}/player-messages`,
                `${PANEL_PREFIX}/my-orders`,
                `${PANEL_PREFIX}/cart`,
                `${PANEL_PREFIX}/orders`,
                `${PANEL_PREFIX}/account`,
            ];
            const isAllowed = allowedForPlayer.some((a) => matchesMenuPath(pathname, a));
            if (!isAllowed) {
                return applySecurityHeaders(NextResponse.redirect(new URL(NO_PERMISSION_PATH, request.url)));
            }
            return applySecurityHeaders(NextResponse.next());
        }

        // Other roles (including Umpire or any custom roles)
        const roleFallback = Array.isArray(ROLE_ALLOWED_ROUTES[payload?.role])
            ? ROLE_ALLOWED_ROUTES[payload.role]
            : [];
        const permissions =
            Array.isArray(payload?.permissions) && payload.permissions.length > 0
                ? payload.permissions
                : roleFallback;
        if (!hasPagePermission(pathname, permissions)) {
            return applySecurityHeaders(NextResponse.redirect(new URL(NO_PERMISSION_PATH, request.url)));
        }
    }

    const finalRes = NextResponse.next();
    return applySecurityHeaders(finalRes);
}

export const config = {
    matcher: ["/login", "/next_panel/:path*", "/api/:path*"],
};
