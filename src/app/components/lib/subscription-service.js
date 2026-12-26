import pool from "./db.js";
import { ROLES, getUserRole } from "./rbac-rules.js";
import { NextResponse } from "next/server.js";
import { notifySubscriptionExpiry } from "./email";

/**
 * Format a Date object or date-like string to YYYY-MM-DD
 */
export function formatDateToYMD(dateInput) {
    if (!dateInput) return null;
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return null;
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

/**
 * Add days to a YYYY-MM-DD string or Date
 */
export function addDays(dateInput, days) {
    const d = new Date(dateInput);
    d.setDate(d.getDate() + Number(days));
    return formatDateToYMD(d);
}

/**
 * Add months to a YYYY-MM-DD string or Date
 */
export function addMonths(dateInput, months) {
    const d = new Date(dateInput);
    d.setMonth(d.getMonth() + Number(months));
    // Subtract 1 day so 1 month from Jan 1 is Jan 31
    d.setDate(d.getDate() - 1);
    return formatDateToYMD(d);
}

/**
 * Calculate difference in whole days between two YYYY-MM-DD dates (d2 - d1)
 */
export function diffInDays(dateStr1, dateStr2) {
    const d1 = new Date(`${dateStr1}T00:00:00Z`);
    const d2 = new Date(`${dateStr2}T00:00:00Z`);
    const diffMs = d2.getTime() - d1.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Determine if a subscription plan is a paid plan (excludes One Month Free / ₹0 trial plans).
 */
export function isPaidSubscriptionPlan(plan) {
    if (!plan) return false;
    const price = Number(plan.price ?? 0);
    const code = String(plan.plan_code || "").trim().toUpperCase();
    const name = String(plan.plan_name || "").trim().toLowerCase();
    if (code === "PLAN_ONE_MONTH_FREE" || name === "one month free" || name.includes("free trial")) {
        return false;
    }
    return Number.isFinite(price) && price > 0;
}

/**
 * Normalize subscription payment mode to canonical tokens ("manual" or "qr_code").
 */
export function normalizeSubscriptionPaymentMode(mode) {
    const raw = String(mode || "").trim().toLowerCase();
    if (!raw || raw === "manual" || raw === "manual/cash" || raw === "cash") {
        return "manual";
    }
    if (raw === "qr_code" || raw === "qr" || raw === "qr code" || raw === "upi") {
        return "qr_code";
    }
    return null;
}

/**
 * Format payment mode label for human-readable UI & email display.
 */
export function formatSubscriptionPaymentModeLabel(mode) {
    const raw = String(mode || "").trim().toLowerCase();
    if (raw === "qr_code" || raw === "qr" || raw === "qr code") return "QR Code";
    if (raw === "manual" || raw === "manual/cash" || raw === "cash") return "Manual/Cash";
    return raw ? raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Manual/Cash";
}

/**
 * Record an audit entry in cst_saas_payment_qr_history
 */
export async function recordQrAuditHistory({
    connection,
    qrCodeId,
    action,
    actorId = null,
    remarks = null,
    metadata = null,
}) {
    const conn = connection || pool;
    try {
        await conn.query(
            `INSERT INTO cst_saas_payment_qr_history (qr_code_id, action, actor_id, remarks, metadata, created_at)
             VALUES (?, ?, ?, ?, ?, NOW())`,
            [qrCodeId, action, actorId, remarks, metadata ? JSON.stringify(metadata) : null]
        );
    } catch (err) {
        console.error("Failed to record QR audit history:", err);
    }
}

/**
 * Generate a unique invoice number for subscription payments
 */
export function generateInvoiceNumber(academyId) {
    const now = new Date();
    const yr = now.getFullYear();
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `INV-SUB-${yr}-A${academyId || 0}-${Date.now().toString().slice(-6)}${rand}`;
}

/**
 * Generate a unique transaction reference if not provided
 */
export function generateTransactionId() {
    return `TXN-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
}

/**
 * Pure server-side subscription calculation logic.
 * Handles exact boundaries for active, grace period (5 days default), and expiry.
 * 
 * @param {Object|null} sub Row from cst_academy_subscriptions
 * @param {number|string} academyStatus 1 = active, 0 = inactive
 * @param {Date|string} targetDate Reference date (defaults to current server date)
 */
export function calculateSubscriptionStatus(sub, academyStatus = 1, targetDate = new Date()) {
    const todayStr = formatDateToYMD(targetDate);
    const isAcademyActive = Number(academyStatus) === 1;

    if (!sub || !sub.id) {
        return {
            has_subscription: false,
            subscription_id: null,
            academy_id: sub?.academy_id ? Number(sub.academy_id) : null,
            academy_name: sub?.academy_name || "Academy",
            plan_id: null,
            plan_name: "No Active Plan",
            plan_code: null,
            duration_months: 0,
            price: 0,
            subscription_start_date: null,
            subscription_end_date: null,
            grace_period_days: 5,
            grace_end_date: null,
            subscription_status: "none",
            payment_status: "none",
            is_manual: 0,
            is_subscription_active: false,
            is_grace_period: false,
            is_academy_active: isAcademyActive,
            is_read_only: true,
            grace_days_remaining: 0,
            days_until_expiry: 0,
            show_subscription_alert: false,
            is_access_allowed: false,
            message: isAcademyActive
                ? "No active subscription found for this academy. Please subscribe to continue."
                : "Your academy is currently inactive. Please contact the system administrator.",
        };
    }

    const startDateStr = formatDateToYMD(sub.subscription_start_date);
    const endDateStr = formatDateToYMD(sub.subscription_end_date);
    const graceDays = Number(sub.grace_period_days ?? 5);
    // Calculate or use grace_end_date
    const graceEndDateStr = sub.grace_end_date
        ? formatDateToYMD(sub.grace_end_date)
        : addDays(endDateStr, graceDays);

    let calculatedStatus = sub.subscription_status || "active";
    let isSubscriptionActive = false;
    let isGracePeriod = false;
    let graceDaysRemaining = 0;
    let daysUntilExpiry = 0;
    let showAlert = false;
    let message = "";

    // If manually suspended or cancelled, respect explicit status
    if (calculatedStatus === "suspended") {
        isSubscriptionActive = false;
        isGracePeriod = false;
        message = "Your academy subscription has been suspended. Please contact the system administrator.";
    } else if (calculatedStatus === "cancelled") {
        isSubscriptionActive = false;
        isGracePeriod = false;
        message = "Your academy subscription has been cancelled. Please contact the system administrator.";
    } else {
        // Date-driven status determination
        if (todayStr <= endDateStr) {
            // Still in active period
            calculatedStatus = "active";
            isSubscriptionActive = true;
            isGracePeriod = false;
            daysUntilExpiry = Math.max(0, diffInDays(todayStr, endDateStr));
            message = "Subscription is active.";
        } else if (todayStr <= graceEndDateStr) {
            // Expired, but within grace period
            calculatedStatus = "grace_period";
            isSubscriptionActive = true; // Access remains available during grace period!
            isGracePeriod = true;
            showAlert = true;
            // Days remaining includes today
            graceDaysRemaining = Math.max(1, diffInDays(todayStr, graceEndDateStr) + 1);
            message = `Your academy subscription has expired. You are currently using the 5-day grace period (${graceDaysRemaining} day${graceDaysRemaining === 1 ? "" : "s"} remaining). Please renew your subscription to continue using the academy management system.`;
        } else {
            // Past grace period: Expired
            calculatedStatus = "expired";
            isSubscriptionActive = false;
            isGracePeriod = false;
            graceDaysRemaining = 0;
            daysUntilExpiry = 0;
            message = "Your academy subscription has expired beyond the grace period. Access to academy modules is restricted. Please renew to restore full access.";
        }
    }

    // Read-only applies if academy is deactivated OR subscription is not active (expired/suspended/cancelled)
    const isReadOnly = !isAcademyActive || !isSubscriptionActive;

    // Access allowed for normal users requires active academy AND active subscription (active or grace)
    const isAccessAllowed = isAcademyActive && isSubscriptionActive;

    return {
        has_subscription: true,
        subscription_id: sub.id,
        academy_id: Number(sub.academy_id),
        academy_name: sub.academy_name || "Academy",
        plan_id: sub.plan_id ? Number(sub.plan_id) : null,
        plan_name: sub.plan_name || "Standard Plan",
        plan_code: sub.plan_code || "PLAN_STANDARD",
        duration_months: Number(sub.duration_months || 0),
        price: Number(sub.price || 0),
        subscription_start_date: startDateStr,
        subscription_end_date: endDateStr,
        grace_period_days: graceDays,
        grace_end_date: graceEndDateStr,
        subscription_status: calculatedStatus,
        payment_status: sub.payment_status || "success",
        is_manual: Number(sub.is_manual ?? 0),
        is_subscription_active: isSubscriptionActive,
        is_grace_period: isGracePeriod,
        is_academy_active: isAcademyActive,
        is_read_only: isReadOnly,
        grace_days_remaining: graceDaysRemaining,
        days_until_expiry: daysUntilExpiry,
        show_subscription_alert: showAlert,
        is_access_allowed: isAccessAllowed,
        message,
    };
}

/**
 * Fetch academy details and its latest subscription, computing current live status.
 * Also keeps DB status synchronized if it moved into grace_period or expired.
 */
export async function getAcademySubscription(academyId, connectionOrPool = pool) {
    if (!academyId) {
        return calculateSubscriptionStatus(null, 0);
    }

    try {
        // 1. Fetch Academy
        const [academies] = await connectionOrPool.query(
            `SELECT id, academy_name, academy_code, status, is_deleted
             FROM cst_academy
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [academyId]
        );

        if (!academies || academies.length === 0) {
            return calculateSubscriptionStatus(null, 0);
        }

        const academy = academies[0];

        // 2. Fetch Latest Subscription with Plan Info
        const [subs] = await connectionOrPool.query(
            `SELECT 
                s.*,
                p.plan_name,
                p.plan_code,
                p.duration_months,
                p.price,
                p.features,
                p.description AS plan_description
             FROM cst_academy_subscriptions s
             LEFT JOIN cst_subscription_plans p ON p.id = s.plan_id
             WHERE s.academy_id = ?
             ORDER BY s.id DESC
             LIMIT 1`,
            [academyId]
        );

        const rawSub = subs.length > 0 ? { ...subs[0], academy_name: academy.academy_name } : null;
        const computed = calculateSubscriptionStatus(rawSub, academy.status);

        // 3. Opportunistically sync calculated status into DB if changed and not manually suspended/cancelled
        if (
            rawSub &&
            !["suspended", "cancelled"].includes(rawSub.subscription_status) &&
            rawSub.subscription_status !== computed.subscription_status
        ) {
            try {
                await connectionOrPool.query(
                    `UPDATE cst_academy_subscriptions
                     SET subscription_status = ?, updated_at = NOW()
                     WHERE id = ?`,
                    [computed.subscription_status, rawSub.id]
                );
                if (computed.subscription_status === "grace_period" || computed.subscription_status === "expired") {
                    void notifySubscriptionExpiry({
                        academyId: Number(academyId),
                        planName: computed.plan_name,
                        expiryDate: computed.subscription_end_date,
                        graceEndDate: computed.grace_end_date,
                        graceDaysRemaining: computed.grace_days_remaining,
                        isExpired: computed.subscription_status === "expired",
                        dedupeDaily: true,
                    }).catch((err) => console.warn("Subscription expiry email notice error:", err));
                }
            } catch (syncErr) {
                console.warn("Failed to auto-sync subscription_status:", syncErr.message);
            }
        }

        return computed;
    } catch (err) {
        console.error("Error in getAcademySubscription:", err);
        return calculateSubscriptionStatus(null, 0);
    }
}

/**
 * Check academy status directly
 */
export async function checkAcademyStatus(academyId, connectionOrPool = pool) {
    if (!academyId) return { exists: false, isActive: false, academy: null };
    try {
        const [rows] = await connectionOrPool.query(
            "SELECT id, academy_name, status, is_deleted FROM cst_academy WHERE id = ? LIMIT 1",
            [academyId]
        );
        if (!rows || rows.length === 0 || Number(rows[0].is_deleted) === 1) {
            return { exists: false, isActive: false, academy: null };
        }
        return {
            exists: true,
            isActive: Number(rows[0].status) === 1,
            academy: rows[0],
        };
    } catch (err) {
        console.error("checkAcademyStatus error:", err);
        return { exists: false, isActive: false, academy: null };
    }
}

/**
 * Check whether a user should be restricted to Read-Only access.
 * Super Admin is never read-only.
 * Players of inactive or expired academies get Read-Only access.
 */
export function checkReadOnlyAccess(user, subscriptionInfo) {
    if (!user) return { isReadOnly: true, reason: "Unauthenticated" };
    if (user.isSuperAdmin || user.role === ROLES.SUPER_ADMIN) {
        return { isReadOnly: false, reason: null };
    }

    if (!subscriptionInfo) {
        return { isReadOnly: true, reason: "No subscription info available" };
    }

    if (!subscriptionInfo.is_academy_active) {
        return {
            isReadOnly: true,
            reason: "Contact to Academy Administrator",
            detail: "Your academy is currently inactive. Contact to Academy Administrator.",
        };
    }

    if (!subscriptionInfo.is_subscription_active) {
        return {
            isReadOnly: true,
            reason: "Contact to Academy Administrator",
            detail: "Your academy subscription has expired. Contact to Academy Administrator.",
        };
    }

    return { isReadOnly: false, reason: null };
}

/**
 * Centralized API-level authorization and subscription validator.
 * Enforces rules for Super Admin, Academy Admin, Branch Admin, Staff, and Players.
 * 
 * Rules:
 * 1. Super Admin: Always allowed, never read-only.
 * 2. If Academy is manually deactivated or subscription expired past grace:
 *    - Academy Admin, Branch Admin, Staff, Coach, Accountant: BLOCKED (403 Forbidden).
 *    - Player: Allowed in READ-ONLY mode.
 *      - GET/HEAD requests: Allowed.
 *      - POST/PUT/PATCH/DELETE requests: BLOCKED (403 Forbidden with exact message "Contact to Academy Administrator").
 * 3. During 5-day grace period:
 *    - All users allowed.
 *    - Returned metadata indicates `is_grace_period: true, show_subscription_alert: true`.
 * 
 * @param {Request} request 
 * @param {Object} user Authenticated user object
 * @returns {Promise<{ allowed: boolean, isReadOnly: boolean, subscription: Object, errorResponse: NextResponse|null }>}
 */
export async function validateAcademyAccess(request, user) {
    if (!user) {
        return {
            allowed: false,
            isReadOnly: true,
            subscription: null,
            errorResponse: NextResponse.json(
                { success: false, message: "Unauthorized: Please log in." },
                { status: 401 }
            ),
        };
    }

    // Super Admin is never restricted by academy subscription
    if (user.isSuperAdmin || user.role === ROLES.SUPER_ADMIN) {
        return {
            allowed: true,
            isReadOnly: false,
            subscription: {
                is_subscription_active: true,
                is_academy_active: true,
                is_grace_period: false,
                is_read_only: false,
                isSuperAdmin: true,
            },
            errorResponse: null,
        };
    }

    const academyId = user.academy_id ? Number(user.academy_id) : null;
    if (!academyId) {
        return {
            allowed: false,
            isReadOnly: true,
            subscription: null,
            errorResponse: NextResponse.json(
                { success: false, message: "Forbidden: No academy associated with this user." },
                { status: 403 }
            ),
        };
    }

    const sub = await getAcademySubscription(academyId);
    const isPlayer =
        user.isPlayer ||
        user.role === ROLES.PLAYER ||
        user.user_type === "7" ||
        String(user.user_type || "").toLowerCase().includes("player");

    // Case 1: Academy is manually deactivated (cst_academy.status !== 1)
    if (!sub.is_academy_active) {
        if (isPlayer) {
            // Player allowed in read-only mode
            const method = (request?.method || "GET").toUpperCase();
            if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
                return {
                    allowed: false,
                    isReadOnly: true,
                    subscription: sub,
                    errorResponse: NextResponse.json(
                        {
                            success: false,
                            message: "Contact to Academy Administrator",
                            code: "ACADEMY_INACTIVE_READ_ONLY",
                        },
                        { status: 403 }
                    ),
                };
            }
            return {
                allowed: true,
                isReadOnly: true,
                subscription: sub,
                errorResponse: null,
            };
        } else {
            // Academy Admin, Branch Admin, Staff blocked
            return {
                allowed: false,
                isReadOnly: true,
                subscription: sub,
                errorResponse: NextResponse.json(
                    {
                        success: false,
                        message: "Your academy is currently inactive. Please contact the system administrator.",
                        code: "ACADEMY_INACTIVE",
                    },
                    { status: 403 }
                ),
            };
        }
    }

    // Case 2: Subscription is NOT active (expired past grace period, suspended, or cancelled)
    if (!sub.is_subscription_active) {
        if (isPlayer) {
            // Player allowed in read-only mode
            const method = (request?.method || "GET").toUpperCase();
            if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
                return {
                    allowed: false,
                    isReadOnly: true,
                    subscription: sub,
                    errorResponse: NextResponse.json(
                        {
                            success: false,
                            message: "Contact to Academy Administrator",
                            code: "SUBSCRIPTION_EXPIRED_READ_ONLY",
                        },
                        { status: 403 }
                    ),
                };
            }
            return {
                allowed: true,
                isReadOnly: true,
                subscription: sub,
                errorResponse: null,
            };
        } else {
            // Non-players blocked
            const msg =
                sub.subscription_status === "suspended"
                    ? "Your academy subscription is suspended. Please contact the system administrator."
                    : sub.subscription_status === "cancelled"
                    ? "Your academy subscription has been cancelled. Please contact the system administrator."
                    : "Your academy subscription has expired. Please contact the system administrator to renew.";

            return {
                allowed: false,
                isReadOnly: true,
                subscription: sub,
                errorResponse: NextResponse.json(
                    {
                        success: false,
                        message: msg,
                        code: "SUBSCRIPTION_RESTRICTED",
                        subscription_status: sub.subscription_status,
                    },
                    { status: 403 }
                ),
            };
        }
    }

    // Case 3: Subscription is active OR in grace period
    return {
        allowed: true,
        isReadOnly: false,
        subscription: sub,
        errorResponse: null,
    };
}

/**
 * Record an audit entry in cst_subscription_history
 */
export async function recordSubscriptionHistory({
    connection,
    academyId,
    subscriptionId = null,
    eventType,
    planId = null,
    previousValues = null,
    newValues = null,
    changedBy = null,
    remarks = null,
}) {
    const conn = connection || pool;
    try {
        await conn.query(
            `INSERT INTO cst_subscription_history 
             (academy_id, subscription_id, event_type, plan_id, previous_values, new_values, changed_by, remarks, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
            [
                academyId,
                subscriptionId,
                eventType,
                planId,
                previousValues ? JSON.stringify(previousValues) : null,
                newValues ? JSON.stringify(newValues) : null,
                changedBy,
                remarks,
            ]
        );
    } catch (err) {
        console.error("Failed to record subscription history:", err);
    }
}

/**
 * Subscription Renewal Workflow with Full Database Transaction.
 * 
 * Logic:
 * - If renewed during active or grace period:
 *   Next cycle starts from (previous subscription_end_date + 1 day).
 * - If renewed after expiry:
 *   Next cycle starts from current date (or specified forceStartDate).
 * 
 * @param {Object} params
 * @param {number} params.academyId
 * @param {number} params.planId
 * @param {string} params.paymentMode 'online' | 'cash' | 'bank_transfer' | 'cheque' | 'manual'
 * @param {string} [params.transactionId]
 * @param {number} [params.amount]
 * @param {string} [params.remarks]
 * @param {number} [params.createdBy] Super Admin user ID
 * @param {string} [params.forceStartDate] Optional custom start date
 * @param {number} [params.gracePeriodDays] Default 5
 */
export async function renewSubscription({
    academyId,
    planId,
    paymentMode = "manual",
    transactionId = null,
    paymentReference = null,
    qrCodeId = null,
    amount = null,
    remarks = "Subscription renewed",
    createdBy = null,
    branchId = null,
    forceStartDate = null,
    gracePeriodDays = 5,
    requestType = "renewal",
}) {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        // 1. Fetch Plan
        const [plans] = await conn.query(
            "SELECT * FROM cst_subscription_plans WHERE id = ? AND is_deleted = 0 LIMIT 1",
            [planId]
        );
        if (!plans || plans.length === 0) {
            throw new Error("Invalid or inactive subscription plan selected");
        }
        const plan = plans[0];
        const durationMonths = Number(plan.duration_months || 1);
        const planPrice = amount !== null && amount !== undefined ? Number(amount) : Number(plan.price || 0);
        const normalizedMode = normalizeSubscriptionPaymentMode(paymentMode) || "manual";

        // 2. Fetch Latest Subscription
        const [currentSubs] = await conn.query(
            `SELECT * FROM cst_academy_subscriptions
             WHERE academy_id = ?
             ORDER BY id DESC LIMIT 1 FOR UPDATE`,
            [academyId]
        );

        const currentSub = currentSubs.length > 0 ? currentSubs[0] : null;
        const todayStr = formatDateToYMD(new Date());

        let newStartDate;
        if (forceStartDate) {
            newStartDate = formatDateToYMD(forceStartDate);
        } else if (currentSub && currentSub.subscription_end_date) {
            const curEndDateStr = formatDateToYMD(currentSub.subscription_end_date);
            const curGraceEndStr = currentSub.grace_end_date
                ? formatDateToYMD(currentSub.grace_end_date)
                : addDays(curEndDateStr, currentSub.grace_period_days || 5);

            // If active or within grace period: next cycle start = previous subscription_end_date + 1 day
            if (todayStr <= curGraceEndStr) {
                newStartDate = addDays(curEndDateStr, 1);
            } else {
                // Expired past grace period: starts from today
                newStartDate = todayStr;
            }
        } else {
            newStartDate = todayStr;
        }

        // Calculate end date and grace end date
        const newEndDate = addMonths(newStartDate, durationMonths);
        const newGraceEndDate = addDays(newEndDate, gracePeriodDays);
        const finalTxnId = transactionId || paymentReference || generateTransactionId();
        const invoiceNo = generateInvoiceNumber(academyId);

        // 3. Insert New Subscription Record
        const [subResult] = await conn.query(
            `INSERT INTO cst_academy_subscriptions 
             (academy_id, plan_id, subscription_start_date, subscription_end_date, grace_period_days, grace_end_date, subscription_status, payment_status, is_manual, remarks, created_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'active', 'success', ?, ?, ?, NOW(), NOW())`,
            [
                academyId,
                planId,
                newStartDate,
                newEndDate,
                gracePeriodDays,
                newGraceEndDate,
                normalizedMode === "manual" ? 1 : 0,
                remarks,
                createdBy,
            ]
        );
        const newSubscriptionId = subResult.insertId;

        // 4. Insert Payment Record (Approved immediately since executed directly by Super Admin)
        const [payResult] = await conn.query(
            `INSERT INTO cst_subscription_payments
             (academy_id, subscription_id, plan_id, request_type, transaction_id, invoice_number, amount, transaction_amount, payment_mode, payment_reference, qr_code_id, payment_date, transaction_date, payment_status, verified_by, verified_at, requested_by, branch_id, remarks, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), 'approved', ?, NOW(), ?, ?, ?, NOW(), NOW())`,
            [
                academyId,
                newSubscriptionId,
                planId,
                requestType,
                finalTxnId,
                invoiceNo,
                planPrice,
                planPrice,
                normalizedMode,
                paymentReference || finalTxnId,
                qrCodeId ? Number(qrCodeId) : null,
                createdBy,
                createdBy,
                branchId ? Number(branchId) : null,
                remarks || `Renewal payment for ${plan.plan_name}`,
            ]
        );

        // 5. Audit History Record
        await recordSubscriptionHistory({
            connection: conn,
            academyId,
            subscriptionId: newSubscriptionId,
            eventType: currentSub ? "renewal" : "initial_assignment",
            planId,
            previousValues: currentSub
                ? {
                      id: currentSub.id,
                      plan_id: currentSub.plan_id,
                      subscription_start_date: formatDateToYMD(currentSub.subscription_start_date),
                      subscription_end_date: formatDateToYMD(currentSub.subscription_end_date),
                      subscription_status: currentSub.subscription_status,
                  }
                : null,
            newValues: {
                id: newSubscriptionId,
                plan_id: planId,
                plan_name: plan.plan_name,
                subscription_start_date: newStartDate,
                subscription_end_date: newEndDate,
                grace_end_date: newGraceEndDate,
                subscription_status: "active",
                amount: planPrice,
                payment_mode: normalizedMode,
                invoice_number: invoiceNo,
            },
            changedBy: createdBy,
            remarks: `Renewed with plan ${plan.plan_name} (${durationMonths} month(s)) via ${formatSubscriptionPaymentModeLabel(normalizedMode)}`,
        });

        // 6. Ensure Academy status is active
        await conn.query("UPDATE cst_academy SET status = 1, updated_at = NOW() WHERE id = ?", [academyId]);

        await conn.commit();

        return {
            success: true,
            pending_verification: false,
            subscription_id: newSubscriptionId,
            payment_id: payResult.insertId,
            invoice_number: invoiceNo,
            transaction_id: finalTxnId,
            payment_mode: normalizedMode,
            start_date: newStartDate,
            end_date: newEndDate,
            grace_end_date: newGraceEndDate,
            plan_name: plan.plan_name,
            amount: planPrice,
        };
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

/**
 * Submit a pending subscription recharge / renewal / extension payment request
 * from Academy Admin or Branch Admin.
 * IMPORTANT: Never activates or extends a subscription until verified & approved by Super Admin.
 */
export async function submitSubscriptionPaymentRequest({
    academyId,
    planId = null,
    paymentMode = "manual",
    paymentReference = null,
    qrCodeId = null,
    requestType = "recharge",
    extensionDays = null,
    remarks = "",
    requestedBy = null,
    branchId = null,
}) {
    const normalizedMode = normalizeSubscriptionPaymentMode(paymentMode);
    if (!normalizedMode) {
        const err = new Error("Invalid payment mode. Please choose Manual/Cash or QR Code.");
        err.statusCode = 400;
        throw err;
    }

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        // 1. Validate target academy
        const [academies] = await conn.query(
            "SELECT id, academy_name FROM cst_academy WHERE id = ? AND is_deleted = 0 LIMIT 1",
            [academyId]
        );
        if (!academies || academies.length === 0) {
            const err = new Error("Target academy not found.");
            err.statusCode = 404;
            throw err;
        }

        // 2. Validate paid subscription plan if provided (mandatory for recharge/renewal)
        let plan = null;
        if (planId) {
            const [plans] = await conn.query(
                "SELECT * FROM cst_subscription_plans WHERE id = ? AND is_deleted = 0 AND status = 1 LIMIT 1",
                [planId]
            );
            if (!plans || plans.length === 0) {
                const err = new Error("Selected subscription plan not found or inactive.");
                err.statusCode = 400;
                throw err;
            }
            plan = plans[0];
            if (!isPaidSubscriptionPlan(plan)) {
                const err = new Error("Free plans are not valid for subscription recharge or renewal.");
                err.statusCode = 400;
                throw err;
            }
        } else if (requestType !== "extension") {
            const err = new Error("A paid subscription plan is required.");
            err.statusCode = 400;
            throw err;
        }

        // 3. For QR Code payments, enforce active non-deleted QR existence & reference
        let verifiedQrId = null;
        if (normalizedMode === "qr_code") {
            const ref = String(paymentReference || "").trim();
            if (!ref) {
                const err = new Error("Payment Reference / UTR number is required for QR Code payments.");
                err.statusCode = 400;
                throw err;
            }

            const [activeQrs] = await conn.query(
                "SELECT id, title FROM cst_saas_payment_qr WHERE is_active = 1 AND is_deleted = 0 LIMIT 1"
            );
            if (!activeQrs || activeQrs.length === 0) {
                const err = new Error("No active SaaS payment QR code is currently configured. Please use Manual/Cash or contact Super Admin.");
                err.statusCode = 400;
                throw err;
            }
            if (qrCodeId && Number(qrCodeId) !== Number(activeQrs[0].id)) {
                const err = new Error("Selected QR code is inactive or outdated. Please refresh and scan the currently active QR code.");
                err.statusCode = 400;
                throw err;
            }
            verifiedQrId = Number(activeQrs[0].id);
        }

        // 4. Resolve latest subscription ID if any (linked strictly for reference, NOT activated)
        const [currentSubs] = await conn.query(
            "SELECT id, plan_id FROM cst_academy_subscriptions WHERE academy_id = ? ORDER BY id DESC LIMIT 1",
            [academyId]
        );
        const currentSubId = currentSubs.length > 0 ? currentSubs[0].id : null;

        const amount = plan ? Number(plan.price) : 0;
        const invoiceNo = generateInvoiceNumber(academyId);
        const txnId = String(paymentReference || "").trim() || generateTransactionId();

        const [payResult] = await conn.query(
            `INSERT INTO cst_subscription_payments
             (academy_id, subscription_id, plan_id, request_type, transaction_id, invoice_number, amount, transaction_amount, payment_mode, payment_reference, qr_code_id, payment_date, transaction_date, payment_status, requested_by, branch_id, extension_days, remarks, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), 'pending', ?, ?, ?, ?, NOW(), NOW())`,
            [
                academyId,
                currentSubId,
                plan ? Number(plan.id) : null,
                requestType,
                txnId,
                invoiceNo,
                amount,
                amount,
                normalizedMode,
                String(paymentReference || "").trim() || null,
                verifiedQrId,
                requestedBy,
                branchId ? Number(branchId) : null,
                extensionDays ? Number(extensionDays) : null,
                remarks || `${requestType} payment submitted via ${formatSubscriptionPaymentModeLabel(normalizedMode)} (Pending Verification)`,
            ]
        );

        await recordSubscriptionHistory({
            connection: conn,
            academyId: Number(academyId),
            subscriptionId: currentSubId,
            eventType: `${requestType}_requested`,
            planId: plan ? Number(plan.id) : null,
            previousValues: null,
            newValues: {
                payment_id: payResult.insertId,
                invoice_number: invoiceNo,
                request_type: requestType,
                plan_name: plan?.plan_name || null,
                amount,
                payment_mode: normalizedMode,
                payment_reference: String(paymentReference || "").trim() || null,
                qr_code_id: verifiedQrId,
                payment_status: "pending",
            },
            changedBy: requestedBy,
            remarks: `Submitted ${requestType} payment request (₹${amount}) via ${formatSubscriptionPaymentModeLabel(normalizedMode)} — awaiting Super Admin verification`,
        });

        await conn.commit();

        return {
            success: true,
            pending_verification: true,
            payment_id: payResult.insertId,
            invoice_number: invoiceNo,
            transaction_id: txnId,
            payment_mode: normalizedMode,
            payment_status: "pending",
            amount,
            plan_name: plan?.plan_name || "Subscription Extension",
        };
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

/**
 * Super Admin Verification: Approve or Reject a pending subscription payment inside a transaction.
 * Approving activates/renews/extends the academy subscription atomically.
 */
export async function verifySubscriptionPayment({
    paymentId,
    action,
    verifierId,
    remarks = "",
    rejectionReason = "",
}) {
    const normalizedAction = String(action || "").trim().toLowerCase();
    if (!["approve", "reject"].includes(normalizedAction)) {
        const err = new Error("Action must be 'approve' or 'reject'.");
        err.statusCode = 400;
        throw err;
    }

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [payRows] = await conn.query(
            `SELECT p.*, sp.plan_name, sp.duration_months, sp.price AS plan_price
             FROM cst_subscription_payments p
             LEFT JOIN cst_subscription_plans sp ON sp.id = p.plan_id
             WHERE p.id = ?
             LIMIT 1 FOR UPDATE`,
            [paymentId]
        );

        if (!payRows || payRows.length === 0) {
            const err = new Error("Subscription payment record not found.");
            err.statusCode = 404;
            throw err;
        }

        const pay = payRows[0];
        if (String(pay.payment_status).toLowerCase() !== "pending") {
            const err = new Error(`Payment is already marked as "${pay.payment_status}" and cannot be modified.`);
            err.statusCode = 409;
            throw err;
        }

        if (normalizedAction === "reject") {
            const reason = String(rejectionReason || remarks || "Payment verification rejected by Super Admin").trim();
            await conn.query(
                `UPDATE cst_subscription_payments
                 SET payment_status = 'rejected', verified_by = ?, verified_at = NOW(), rejection_reason = ?, remarks = CONCAT(IFNULL(remarks, ''), ' | Rejected: ', ?), updated_at = NOW()
                 WHERE id = ?`,
                [verifierId, reason, reason, paymentId]
            );

            await recordSubscriptionHistory({
                connection: conn,
                academyId: Number(pay.academy_id),
                subscriptionId: pay.subscription_id ? Number(pay.subscription_id) : null,
                eventType: "payment_rejected",
                planId: pay.plan_id ? Number(pay.plan_id) : null,
                previousValues: { payment_status: "pending" },
                newValues: { payment_id: Number(paymentId), payment_status: "rejected", rejection_reason: reason },
                changedBy: verifierId,
                remarks: `Rejected subscription payment ${pay.invoice_number}: ${reason}`,
            });

            await conn.commit();
            return {
                success: true,
                action: "reject",
                payment_id: Number(paymentId),
                academy_id: Number(pay.academy_id),
                invoice_number: pay.invoice_number,
                payment_status: "rejected",
                rejection_reason: reason,
            };
        }

        // APPROVE: Activate / Renew / Extend subscription atomically
        const [currentSubs] = await conn.query(
            `SELECT * FROM cst_academy_subscriptions
             WHERE academy_id = ?
             ORDER BY id DESC LIMIT 1 FOR UPDATE`,
            [pay.academy_id]
        );
        const currentSub = currentSubs.length > 0 ? currentSubs[0] : null;
        const todayStr = formatDateToYMD(new Date());

        let resolvedSubId = currentSub ? Number(currentSub.id) : null;
        let newStartDate = currentSub ? formatDateToYMD(currentSub.subscription_start_date) : todayStr;
        let newEndDate = currentSub ? formatDateToYMD(currentSub.subscription_end_date) : todayStr;
        let newGraceEndDate = currentSub ? formatDateToYMD(currentSub.grace_end_date) : todayStr;
        let resolvedPlanName = pay.plan_name || "Subscription Plan";

        if (pay.request_type === "extension" && Number(pay.extension_days) > 0 && currentSub && !pay.plan_id) {
            const baseDate =
                currentSub.subscription_end_date && formatDateToYMD(currentSub.subscription_end_date) >= todayStr
                    ? formatDateToYMD(currentSub.subscription_end_date)
                    : todayStr;
            newEndDate = addDays(baseDate, Number(pay.extension_days));
            newGraceEndDate = addDays(newEndDate, currentSub.grace_period_days || 5);
            await conn.query(
                `UPDATE cst_academy_subscriptions
                 SET subscription_status = 'active', payment_status = 'success', subscription_end_date = ?, grace_end_date = ?, updated_at = NOW()
                 WHERE id = ?`,
                [newEndDate, newGraceEndDate, currentSub.id]
            );
            resolvedSubId = Number(currentSub.id);
        } else {
            const planIdToUse = pay.plan_id || currentSub?.plan_id;
            if (!planIdToUse) {
                const err = new Error("Cannot activate subscription: missing plan_id on payment request.");
                err.statusCode = 400;
                throw err;
            }
            const [pRows] = await conn.query(
                "SELECT * FROM cst_subscription_plans WHERE id = ? AND is_deleted = 0 LIMIT 1",
                [planIdToUse]
            );
            if (!pRows || pRows.length === 0) {
                const err = new Error("Linked subscription plan no longer exists.");
                err.statusCode = 400;
                throw err;
            }
            const plan = pRows[0];
            resolvedPlanName = plan.plan_name;
            const durationMonths = Number(plan.duration_months || 1);

            if (currentSub && currentSub.subscription_end_date) {
                const curEndStr = formatDateToYMD(currentSub.subscription_end_date);
                const curGraceStr = currentSub.grace_end_date
                    ? formatDateToYMD(currentSub.grace_end_date)
                    : addDays(curEndStr, currentSub.grace_period_days || 5);
                newStartDate = todayStr <= curGraceStr ? addDays(curEndStr, 1) : todayStr;
            } else {
                newStartDate = todayStr;
            }
            newEndDate = addMonths(newStartDate, durationMonths);
            if (Number(pay.extension_days) > 0) {
                newEndDate = addDays(newEndDate, Number(pay.extension_days));
            }
            newGraceEndDate = addDays(newEndDate, 5);

            const [subIns] = await conn.query(
                `INSERT INTO cst_academy_subscriptions
                 (academy_id, plan_id, subscription_start_date, subscription_end_date, grace_period_days, grace_end_date, subscription_status, payment_status, is_manual, remarks, created_by, created_at, updated_at)
                 VALUES (?, ?, ?, ?, 5, ?, 'active', 'success', ?, ?, ?, NOW(), NOW())`,
                [
                    pay.academy_id,
                    planIdToUse,
                    newStartDate,
                    newEndDate,
                    newGraceEndDate,
                    pay.payment_mode === "manual" ? 1 : 0,
                    `Verified & activated from payment ${pay.invoice_number}`,
                    verifierId,
                ]
            );
            resolvedSubId = subIns.insertId;
        }

        await conn.query("UPDATE cst_academy SET status = 1, updated_at = NOW() WHERE id = ?", [pay.academy_id]);

        const note = String(remarks || "Verified and approved by Super Admin").trim();
        await conn.query(
            `UPDATE cst_subscription_payments
             SET subscription_id = ?, payment_status = 'approved', verified_by = ?, verified_at = NOW(), remarks = CONCAT(IFNULL(remarks, ''), ' | Approved: ', ?), updated_at = NOW()
             WHERE id = ?`,
            [resolvedSubId, verifierId, note, paymentId]
        );

        await recordSubscriptionHistory({
            connection: conn,
            academyId: Number(pay.academy_id),
            subscriptionId: resolvedSubId,
            eventType: "payment_approved",
            planId: pay.plan_id ? Number(pay.plan_id) : currentSub?.plan_id || null,
            previousValues: { payment_status: "pending" },
            newValues: {
                payment_id: Number(paymentId),
                payment_status: "approved",
                subscription_id: resolvedSubId,
                subscription_start_date: newStartDate,
                subscription_end_date: newEndDate,
                grace_end_date: newGraceEndDate,
            },
            changedBy: verifierId,
            remarks: `Approved payment ${pay.invoice_number} and activated ${resolvedPlanName} until ${newEndDate}`,
        });

        await conn.commit();
        return {
            success: true,
            action: "approve",
            payment_id: Number(paymentId),
            academy_id: Number(pay.academy_id),
            subscription_id: resolvedSubId,
            invoice_number: pay.invoice_number,
            transaction_id: pay.transaction_id,
            amount: Number(pay.amount || 0),
            payment_mode: pay.payment_mode,
            payment_status: "approved",
            plan_name: resolvedPlanName,
            start_date: newStartDate,
            end_date: newEndDate,
            grace_end_date: newGraceEndDate,
        };
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}
