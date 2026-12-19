import bcrypt from "bcryptjs";
import pool from "./db.js";

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCK_MINUTES = 15;
export const IP_FAILED_WINDOW_MS = 10 * 60 * 1000;
export const MAX_FAILED_ATTEMPTS_PER_IP = 25;
export const IDENTIFIER_FAILED_WINDOW_MS = ACCOUNT_LOCK_MINUTES * 60 * 1000;
export const MAX_FAILED_ATTEMPTS_PER_IP_IDENTIFIER = MAX_FAILED_LOGIN_ATTEMPTS;

// Valid bcrypt hash of a random string used to equalize timing when a user does not exist
const DUMMY_BCRYPT_HASH =
    "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

const globalForAuthSec = globalThis;

if (!globalForAuthSec._authSecurityStores) {
    globalForAuthSec._authSecurityStores = {
        schemaPromise: null,
        schemaReady: false,
        ipFailures: new Map(),
        ipIdentifierFailures: new Map(),
        lastPruneAt: 0,
    };
}

function pruneFailureMaps(now) {
    const stores = globalForAuthSec._authSecurityStores;
    if (now - stores.lastPruneAt < 60 * 1000) return;
    stores.lastPruneAt = now;

    for (const [k, entry] of stores.ipFailures.entries()) {
        if (!entry || now > entry.resetAt) stores.ipFailures.delete(k);
    }
    for (const [k, entry] of stores.ipIdentifierFailures.entries()) {
        if (!entry || now > entry.resetAt) stores.ipIdentifierFailures.delete(k);
    }
}

export function getClientIp(request) {
    const forwarded = request?.headers?.get?.("x-forwarded-for");
    const firstForwarded = forwarded ? forwarded.split(",")[0].trim() : null;
    const realIp = request?.headers?.get?.("x-real-ip")?.trim();
    return (firstForwarded || realIp || "127.0.0.1").slice(0, 64);
}

export function getClientUserAgent(request) {
    return String(request?.headers?.get?.("user-agent") || "").slice(0, 255);
}

export function detectClientPlatform(request) {
    const explicit = String(request?.headers?.get?.("x-client-platform") || "").toLowerCase();
    if (explicit.includes("flutter") || explicit.includes("mobile") || explicit.includes("android") || explicit.includes("ios")) {
        return "flutter_app";
    }
    const ua = String(request?.headers?.get?.("user-agent") || "").toLowerCase();
    if (ua.includes("dart/") || ua.includes("flutter")) {
        return "flutter_app";
    }
    return "web";
}

export function normalizeLoginIdentifier(identifier) {
    return String(identifier || "").trim().toLowerCase().slice(0, 180);
}

/**
 * Ensures MySQL lockout columns and audit log table exist (idempotent, runs once per server process).
 */
export async function ensureAuthSecuritySchema() {
    const stores = globalForAuthSec._authSecurityStores;
    if (stores.schemaReady) return;
    if (stores.schemaPromise) {
        await stores.schemaPromise;
        return;
    }

    stores.schemaPromise = (async () => {
        const ensureColumnsOnTable = async (tableName) => {
            const [cols] = await pool.query(`SHOW COLUMNS FROM \`${tableName}\``);
            const names = new Set((cols || []).map((c) => String(c.Field).toLowerCase()));

            if (!names.has("failed_login_attempts")) {
                try {
                    await pool.query(
                        `ALTER TABLE \`${tableName}\` ADD COLUMN failed_login_attempts INT NOT NULL DEFAULT 0`
                    );
                } catch (err) {
                    if (!String(err?.message || "").includes("Duplicate column")) throw err;
                }
            }
            if (!names.has("locked_until")) {
                try {
                    await pool.query(
                        `ALTER TABLE \`${tableName}\` ADD COLUMN locked_until DATETIME NULL DEFAULT NULL`
                    );
                } catch (err) {
                    if (!String(err?.message || "").includes("Duplicate column")) throw err;
                }
            }
        };

        await ensureColumnsOnTable("cst_users");
        await ensureColumnsOnTable("cst_public_users");

        await pool.query(`
            CREATE TABLE IF NOT EXISTS cst_login_audit_logs (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                scope VARCHAR(20) NOT NULL DEFAULT 'academy',
                user_id INT NULL,
                academy_id INT NULL,
                branch_id INT NULL,
                user_type VARCHAR(60) NULL,
                identifier_tried VARCHAR(180) NOT NULL,
                ip_address VARCHAR(64) NOT NULL,
                user_agent VARCHAR(255) NULL,
                platform VARCHAR(40) NOT NULL DEFAULT 'web',
                status VARCHAR(30) NOT NULL DEFAULT 'failed',
                reason VARCHAR(80) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_audit_created (created_at),
                INDEX idx_audit_identifier (identifier_tried),
                INDEX idx_audit_ip (ip_address),
                INDEX idx_audit_scope (scope)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        stores.schemaReady = true;
    })();

    try {
        await stores.schemaPromise;
    } finally {
        stores.schemaPromise = null;
    }
}

/**
 * Constant-time dummy bcrypt check to avoid timing side channels when user lookup fails.
 */
export async function performDummyPasswordCheck(candidatePassword) {
    try {
        await bcrypt.compare(String(candidatePassword || ""), DUMMY_BCRYPT_HASH);
    } catch {
        // Ignore
    }
}

/**
 * Evaluates in-memory failed-only rate limits (never blocks successful logins on shared Wi-Fi).
 */
export function checkFailedLoginRateLimit(ip, scope, identifier) {
    const now = Date.now();
    pruneFailureMaps(now);
    const stores = globalForAuthSec._authSecurityStores;

    const ipKey = `${scope}:${ip}`;
    const ipEntry = stores.ipFailures.get(ipKey);
    if (ipEntry && now < ipEntry.resetAt && ipEntry.count >= MAX_FAILED_ATTEMPTS_PER_IP) {
        return {
            blocked: true,
            reason: "IP_RATE_LIMITED",
            retryAfterSeconds: Math.max(1, Math.ceil((ipEntry.resetAt - now) / 1000)),
        };
    }

    const normId = normalizeLoginIdentifier(identifier);
    if (normId) {
        const pairKey = `${scope}:${ip}:${normId}`;
        const pairEntry = stores.ipIdentifierFailures.get(pairKey);
        if (
            pairEntry &&
            now < pairEntry.resetAt &&
            pairEntry.count >= MAX_FAILED_ATTEMPTS_PER_IP_IDENTIFIER
        ) {
            return {
                blocked: true,
                reason: "IP_IDENTIFIER_LOCKED",
                retryAfterSeconds: Math.max(1, Math.ceil((pairEntry.resetAt - now) / 1000)),
            };
        }
    }

    return { blocked: false, reason: null, retryAfterSeconds: 0 };
}

export function recordFailedRateLimitAttempt(ip, scope, identifier) {
    const now = Date.now();
    pruneFailureMaps(now);
    const stores = globalForAuthSec._authSecurityStores;

    const ipKey = `${scope}:${ip}`;
    const ipEntry = stores.ipFailures.get(ipKey);
    if (!ipEntry || now > ipEntry.resetAt) {
        stores.ipFailures.set(ipKey, { count: 1, resetAt: now + IP_FAILED_WINDOW_MS });
    } else {
        ipEntry.count += 1;
    }

    const normId = normalizeLoginIdentifier(identifier);
    let pairCount = 0;
    let pairResetAt = now + IDENTIFIER_FAILED_WINDOW_MS;
    if (normId) {
        const pairKey = `${scope}:${ip}:${normId}`;
        const pairEntry = stores.ipIdentifierFailures.get(pairKey);
        if (!pairEntry || now > pairEntry.resetAt) {
            stores.ipIdentifierFailures.set(pairKey, {
                count: 1,
                resetAt: now + IDENTIFIER_FAILED_WINDOW_MS,
            });
            pairCount = 1;
        } else {
            pairEntry.count += 1;
            pairCount = pairEntry.count;
            pairResetAt = pairEntry.resetAt;
        }
    }

    return {
        pairCount,
        pairLocked: pairCount >= MAX_FAILED_ATTEMPTS_PER_IP_IDENTIFIER,
        retryAfterSeconds: Math.max(1, Math.ceil((pairResetAt - now) / 1000)),
    };
}

export function clearFailedIdentifierAttempt(ip, scope, identifier) {
    const stores = globalForAuthSec._authSecurityStores;
    const normId = normalizeLoginIdentifier(identifier);
    if (normId) {
        stores.ipIdentifierFailures.delete(`${scope}:${ip}:${normId}`);
    }
}

/**
 * Checks whether a MySQL user row is currently locked via locked_until.
 * Queries TIMESTAMPDIFF/NOW directly or compares JS Date safely with dateStrings support.
 */
export async function getUserLockStatus(tableName, userId) {
    if (!userId) return { locked: false, retryAfterSeconds: 0 };
    const [rows] = await pool.query(
        `SELECT failed_login_attempts,
                CASE
                    WHEN locked_until IS NOT NULL AND locked_until > NOW()
                    THEN TIMESTAMPDIFF(SECOND, NOW(), locked_until)
                    ELSE 0
                END AS remaining_seconds
         FROM \`${tableName}\`
         WHERE id = ?
         LIMIT 1`,
        [userId]
    );
    if (!rows || rows.length === 0) {
        return { locked: false, retryAfterSeconds: 0, failedAttempts: 0 };
    }
    const remaining = Number(rows[0].remaining_seconds || 0);
    return {
        locked: remaining > 0,
        retryAfterSeconds: Math.max(0, remaining),
        failedAttempts: Number(rows[0].failed_login_attempts || 0),
    };
}

/**
 * Increments failed_login_attempts in MySQL and locks for ACCOUNT_LOCK_MINUTES after 5 failures.
 */
export async function recordDbFailedLogin(tableName, userId) {
    if (!userId) return { lockedNow: false, attempts: 0, retryAfterSeconds: 0 };

    // If an expired lock still sits on the row, reset count to 0 before incrementing
    const [rows] = await pool.query(
        `SELECT failed_login_attempts,
                CASE
                    WHEN locked_until IS NOT NULL AND locked_until <= NOW() THEN 1
                    ELSE 0
                END AS lock_expired
         FROM \`${tableName}\`
         WHERE id = ?
         LIMIT 1`,
        [userId]
    );
    const currentAttempts =
        rows && rows.length > 0 && Number(rows[0].lock_expired) === 0
            ? Number(rows[0].failed_login_attempts || 0)
            : 0;
    const nextAttempts = currentAttempts + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;

    if (shouldLock) {
        await pool.query(
            `UPDATE \`${tableName}\`
             SET failed_login_attempts = ?,
                 locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE)
             WHERE id = ?`,
            [nextAttempts, ACCOUNT_LOCK_MINUTES, userId]
        );
    } else {
        await pool.query(
            `UPDATE \`${tableName}\`
             SET failed_login_attempts = ?,
                 locked_until = NULL
             WHERE id = ?`,
            [nextAttempts, userId]
        );
    }

    return {
        lockedNow: shouldLock,
        attempts: nextAttempts,
        retryAfterSeconds: shouldLock ? ACCOUNT_LOCK_MINUTES * 60 : 0,
    };
}

/**
 * Clears failed_login_attempts, locked_until, AND in-memory IP+identifier entries for this user.
 */
export async function resetDbLoginLockout(tableName, userId) {
    if (!userId) return;
    await pool.query(
        `UPDATE \`${tableName}\`
         SET failed_login_attempts = 0, locked_until = NULL
         WHERE id = ?`,
        [userId]
    );

    try {
        const scope = tableName === "cst_public_users" ? "public" : "academy";
        const cols = tableName === "cst_public_users"
            ? "email, phone"
            : "email, phone, appointment_no";
        const [rows] = await pool.query(
            `SELECT ${cols} FROM \`${tableName}\` WHERE id = ? LIMIT 1`,
            [userId]
        );
        if (rows && rows.length > 0) {
            const u = rows[0];
            const idSet = new Set(
                [u.email, u.phone, u.appointment_no]
                    .map(normalizeLoginIdentifier)
                    .filter(Boolean)
            );
            const stores = globalForAuthSec._authSecurityStores;
            for (const key of stores.ipIdentifierFailures.keys()) {
                for (const idStr of idSet) {
                    if (key.startsWith(`${scope}:`) && key.endsWith(`:${idStr}`)) {
                        stores.ipIdentifierFailures.delete(key);
                        break;
                    }
                }
            }
        }
    } catch {
        // Best-effort in-memory cleanup
    }
}

export function formatWaitDuration(seconds) {
    const secs = Math.max(1, Math.ceil(Number(seconds || 0)));
    if (secs < 60) {
        return `${secs} second${secs === 1 ? "" : "s"}`;
    }
    const mins = Math.ceil(secs / 60);
    return `${mins} minute${mins === 1 ? "" : "s"}`;
}

/**
 * Records a security/audit event in cst_login_audit_logs (best-effort, never blocks response).
 */
export async function logLoginAuditEvent({
    request = null,
    scope = "academy",
    userId = null,
    academyId = null,
    branchId = null,
    userType = null,
    identifierTried = "",
    status = "failed",
    reason = "INVALID_CREDENTIALS",
}) {
    try {
        await ensureAuthSecuritySchema();
        const ip = request ? getClientIp(request) : "127.0.0.1";
        const ua = request ? getClientUserAgent(request) : "";
        const platform = request ? detectClientPlatform(request) : "web";
        const cleanIdentifier = String(identifierTried || "").trim().slice(0, 180) || "(empty)";

        await pool.query(
            `INSERT INTO cst_login_audit_logs
             (scope, user_id, academy_id, branch_id, user_type, identifier_tried, ip_address, user_agent, platform, status, reason)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                scope,
                userId || null,
                academyId || null,
                branchId || null,
                userType ? String(userType).slice(0, 60) : null,
                cleanIdentifier,
                ip,
                ua || null,
                platform,
                status,
                String(reason).slice(0, 80),
            ]
        );
    } catch (err) {
        console.error("logLoginAuditEvent error:", err?.message || err);
    }
}
