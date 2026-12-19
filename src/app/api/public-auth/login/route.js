import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import db from "@/app/components/lib/db";
import { getPublicJwtSecret } from "@/app/components/lib/jwt-config";
import {
    checkFailedLoginRateLimit,
    clearFailedIdentifierAttempt,
    ensureAuthSecuritySchema,
    formatWaitDuration,
    getClientIp,
    getUserLockStatus,
    logLoginAuditEvent,
    performDummyPasswordCheck,
    recordDbFailedLogin,
    recordFailedRateLimitAttempt,
    resetDbLoginLockout,
} from "@/app/components/lib/auth-security";

export const runtime = "nodejs";

export async function POST(request) {
    try {
        const body = await request.json().catch(() => ({}));
        const login = String(body.login || body.email || body.phone || "").trim();
        const password = String(body.password || "");

        if (!login) {
            return NextResponse.json(
                { success: false, message: "Email or mobile number is required." },
                { status: 400 }
            );
        }
        if (!password) {
            return NextResponse.json(
                { success: false, message: "Password is required." },
                { status: 400 }
            );
        }

        const jwtSecret = getPublicJwtSecret();
        await ensureAuthSecuritySchema();

        const clientIp = getClientIp(request);
        const rateLimitCheck = checkFailedLoginRateLimit(clientIp, "public", login);
        if (rateLimitCheck.blocked) {
            await logLoginAuditEvent({
                request,
                scope: "public",
                identifierTried: login,
                status: "blocked",
                reason: rateLimitCheck.reason || "RATE_LIMITED",
            });
            const res = NextResponse.json(
                {
                    success: false,
                    message: `Too many failed login attempts. Please wait ${formatWaitDuration(rateLimitCheck.retryAfterSeconds)} and try again.`,
                    retryAfterSeconds: rateLimitCheck.retryAfterSeconds,
                },
                { status: 429 }
            );
            res.headers.set("Retry-After", String(rateLimitCheck.retryAfterSeconds));
            return res;
        }

        const cleanLogin = login.replace(/[^0-9]/g, "");

        const [users] = await db.query(
            `SELECT id, name, email, phone, password, profile_image, user_type, status, is_deleted
             FROM cst_public_users
             WHERE (LOWER(email) = LOWER(?) OR phone = ? OR (length(?) >= 10 AND phone = ?))
             LIMIT 1`,
            [login, login, cleanLogin, cleanLogin]
        );

        if (users.length === 0) {
            await performDummyPasswordCheck(password);
            const rl = recordFailedRateLimitAttempt(clientIp, "public", login);
            await logLoginAuditEvent({
                request,
                scope: "public",
                identifierTried: login,
                status: rl.pairLocked ? "locked" : "failed",
                reason: rl.pairLocked ? "IP_IDENTIFIER_LOCKED" : "USER_NOT_FOUND",
            });

            if (rl.pairLocked) {
                const res = NextResponse.json(
                    {
                        success: false,
                        message: `Too many failed login attempts. Please wait ${formatWaitDuration(rl.retryAfterSeconds)} and try again.`,
                        retryAfterSeconds: rl.retryAfterSeconds,
                    },
                    { status: 429 }
                );
                res.headers.set("Retry-After", String(rl.retryAfterSeconds));
                return res;
            }

            return NextResponse.json(
                { success: false, message: "Invalid email/mobile number or password." },
                { status: 401 }
            );
        }

        const user = users[0];

        const lockState = await getUserLockStatus("cst_public_users", user.id);
        if (lockState.locked) {
            await logLoginAuditEvent({
                request,
                scope: "public",
                userId: user.id,
                userType: user.user_type || "Public User",
                identifierTried: login,
                status: "locked",
                reason: "ACCOUNT_LOCKED",
            });
            const res = NextResponse.json(
                {
                    success: false,
                    message: `Account temporarily locked due to multiple failed login attempts. Please wait ${formatWaitDuration(lockState.retryAfterSeconds)} and try again.`,
                    retryAfterSeconds: lockState.retryAfterSeconds,
                },
                { status: 429 }
            );
            res.headers.set("Retry-After", String(lockState.retryAfterSeconds));
            return res;
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            const dbFail = await recordDbFailedLogin("cst_public_users", user.id);
            const rl = recordFailedRateLimitAttempt(clientIp, "public", login);
            const isLocked = dbFail.lockedNow || rl.pairLocked;
            const retryAfterSeconds = Math.max(dbFail.retryAfterSeconds || 0, rl.retryAfterSeconds || 0);

            await logLoginAuditEvent({
                request,
                scope: "public",
                userId: user.id,
                userType: user.user_type || "Public User",
                identifierTried: login,
                status: isLocked ? "locked" : "failed",
                reason: isLocked ? "ACCOUNT_LOCKED" : "INVALID_PASSWORD",
            });

            if (isLocked) {
                const res = NextResponse.json(
                    {
                        success: false,
                        message: `Too many failed login attempts. Your account is temporarily locked for ${formatWaitDuration(retryAfterSeconds)}.`,
                        retryAfterSeconds,
                    },
                    { status: 429 }
                );
                res.headers.set("Retry-After", String(retryAfterSeconds));
                return res;
            }

            return NextResponse.json(
                { success: false, message: "Invalid email/mobile number or password." },
                { status: 401 }
            );
        }

        if (Number(user.is_deleted) === 1) {
            await logLoginAuditEvent({
                request,
                scope: "public",
                userId: user.id,
                userType: user.user_type || "Public User",
                identifierTried: login,
                status: "blocked",
                reason: "DELETED_ACCOUNT",
            });
            return NextResponse.json(
                { success: false, message: "Invalid email/mobile number or password." },
                { status: 401 }
            );
        }
        if (Number(user.status) !== 1) {
            await logLoginAuditEvent({
                request,
                scope: "public",
                userId: user.id,
                userType: user.user_type || "Public User",
                identifierTried: login,
                status: "blocked",
                reason: "INACTIVE_ACCOUNT",
            });
            return NextResponse.json(
                { success: false, message: "Your account is inactive. Please contact support." },
                { status: 403 }
            );
        }

        await resetDbLoginLockout("cst_public_users", user.id);
        clearFailedIdentifierAttempt(clientIp, "public", login);
        try {
            await db.query("UPDATE cst_public_users SET last_login_at = NOW() WHERE id = ?", [user.id]);
        } catch {}

        const userPayload = {
            id: user.id,
            name: user.name,
            first_name: user.name.split(" ")[0] || user.name,
            last_name: user.name.split(" ").slice(1).join(" ") || "",
            email: user.email,
            phone: user.phone,
            user_type: user.user_type || "Public User",
            profile_image: user.profile_image || null,
            is_public: true,
        };

        const session = {
            user: userPayload,
            permissions: ["public_user", "ground_booking"],
        };

        const token = jwt.sign(
            { public_user_id: user.id, email: user.email, name: user.name, user_type: "public" },
            jwtSecret,
            { expiresIn: "30d" }
        );

        const response = NextResponse.json({
            success: true,
            message: "Login successful!",
            user: userPayload,
            session,
            token,
        });

        response.cookies.set("public_auth_token", token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: 30 * 24 * 60 * 60,
        });

        return response;
    } catch (error) {
        console.error("Public Login POST error:", error);
        return NextResponse.json(
            { success: false, message: error.message || "Failed to sign in." },
            { status: 500 }
        );
    }
}
