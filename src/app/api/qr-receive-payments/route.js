import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeStatus(rawStatus, sourceType) {
    const s = String(rawStatus || "").trim().toUpperCase();
    if (sourceType === "SHOP_ORDER") {
        if (s === "PAID" || s === "SUCCESS") return "APPROVED";
        if (s === "REJECTED" || s === "FAILED") return "REJECTED";
        return "PENDING";
    }
    if (s === "APPROVED" || s === "SUCCESS" || s === "PAID") return "APPROVED";
    if (s === "REJECTED" || s === "FAILED") return "REJECTED";
    return "PENDING";
}

// GET: Unified list of all QR Code payments (Pro Store UPI_QR orders + SaaS Subscription QR payments)
// Super Admin ONLY
export async function GET(request) {
    try {
        await ensureEcommerceTables();
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request, {
            skipSubscriptionCheck: true,
        });
        if (errorResponse) return errorResponse;

        if (!authUser?.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can access QR Receive Amount." },
                { status: 403 }
            );
        }

        const { searchParams } = new URL(request.url);
        const sourceFilter = String(searchParams.get("source") || "ALL").trim().toUpperCase();
        const statusFilter = String(searchParams.get("status") || "ALL").trim().toUpperCase();
        const academyIdParam = searchParams.get("academy_id");
        const qrCodeIdParam = searchParams.get("qr_code_id");
        const startDate = searchParams.get("start_date")?.trim() || "";
        const endDate = searchParams.get("end_date")?.trim() || "";
        const search = searchParams.get("search")?.trim().toLowerCase() || "";

        const academyIdFilter = academyIdParam && Number(academyIdParam) > 0 ? Number(academyIdParam) : null;
        const qrIdFilter = qrCodeIdParam && Number(qrCodeIdParam) > 0 ? Number(qrCodeIdParam) : null;

        // 1. Fetch Shop Order QR Payments
        const [shopRows] = await db.execute(`
            SELECT
                o.id,
                o.order_no,
                o.academy_id,
                COALESCE(a.academy_name, ba.academy_name, 'Public / Direct') AS academy_name,
                o.fulfillment_branch_id AS branch_id,
                b.branch_name,
                o.customer_name AS payer_name,
                o.customer_phone AS payer_phone,
                o.customer_email AS payer_email,
                o.grand_total AS amount,
                o.payment_method,
                o.payment_status,
                o.order_status,
                COALESCE(o.transaction_reference, (
                    SELECT COALESCE(op.utr_number, op.transaction_no)
                    FROM cst_order_payments op
                    WHERE op.order_id = o.id
                    ORDER BY op.id DESC LIMIT 1
                )) AS utr_number,
                o.qr_code_id,
                qr.title AS qr_title,
                qr.upi_id AS qr_upi_id,
                o.rejection_reason,
                o.payment_verified_at AS verified_at,
                CONCAT_WS(' ', vb.first_name, vb.last_name) AS verified_by_name,
                o.notes,
                o.created_at
            FROM cst_orders o
            LEFT JOIN cst_academy a ON a.id = o.academy_id
            LEFT JOIN cst_branch b ON b.id = o.fulfillment_branch_id
            LEFT JOIN cst_academy ba ON ba.id = b.academy_id
            LEFT JOIN cst_saas_payment_qr qr ON qr.id = o.qr_code_id
            LEFT JOIN cst_users vb ON vb.id = o.payment_verified_by
            WHERE UPPER(COALESCE(o.payment_method, '')) = 'UPI_QR'
               OR o.qr_code_id IS NOT NULL
            ORDER BY o.id DESC
        `);

        // 2. Fetch Subscription / SaaS QR Payments (optional table safety)
        let subRows = [];
        try {
            const [sRows] = await db.execute(`
                SELECT
                    p.id,
                    p.invoice_number,
                    p.transaction_id,
                    p.payment_reference,
                    p.academy_id,
                    a.academy_name,
                    p.transaction_amount,
                    p.amount,
                    p.payment_mode,
                    p.payment_status,
                    p.payment_type,
                    p.qr_code_id,
                    qr.title AS qr_title,
                    qr.upi_id AS qr_upi_id,
                    p.rejection_reason,
                    p.verified_at,
                    CONCAT_WS(' ', vu.first_name, vu.last_name) AS verified_by_name,
                    CONCAT_WS(' ', ru.first_name, ru.last_name) AS requested_by_name,
                    ru.phone AS payer_phone,
                    ru.email AS payer_email,
                    COALESCE(req_plan.plan_name, sp.plan_name) AS plan_name,
                    p.remarks,
                    p.payment_date,
                    p.created_at
                FROM cst_subscription_payments p
                INNER JOIN cst_academy a ON a.id = p.academy_id
                LEFT JOIN cst_academy_subscriptions s ON s.id = p.subscription_id
                LEFT JOIN cst_subscription_plans sp ON sp.id = s.plan_id
                LEFT JOIN cst_subscription_plans req_plan ON req_plan.id = p.plan_id
                LEFT JOIN cst_saas_payment_qr qr ON qr.id = p.qr_code_id
                LEFT JOIN cst_users vu ON vu.id = p.verified_by
                LEFT JOIN cst_users ru ON ru.id = p.requested_by
                WHERE LOWER(COALESCE(p.payment_mode, '')) IN ('qr_code', 'qr', 'upi')
                   OR p.qr_code_id IS NOT NULL
                ORDER BY p.id DESC
            `);
            subRows = sRows || [];
        } catch (subErr) {
            console.warn("Subscription QR fetch warning:", subErr?.message);
        }

        // 3. Fetch Filter Options (QR codes & Academies)
        let qrCodes = [];
        try {
            const [qrs] = await db.execute(
                `SELECT id, title, account_name, upi_id, is_active FROM cst_saas_payment_qr ORDER BY is_active DESC, id DESC`
            );
            qrCodes = qrs || [];
        } catch (_) {}

        let academies = [];
        try {
            const [acs] = await db.execute(
                `SELECT id, academy_name FROM cst_academy WHERE is_deleted = 0 ORDER BY academy_name ASC`
            );
            academies = acs || [];
        } catch (_) {}

        // 4. Normalize both streams
        const allNormalized = [
            ...shopRows.map((o) => {
                const norm = normalizeStatus(o.payment_status, "SHOP_ORDER");
                const isCancelled = String(o.order_status || "").toLowerCase() === "cancelled";
                return {
                    record_uid: `order-${o.id}`,
                    source_type: "SHOP_ORDER",
                    source_label: "Pro Store Order",
                    record_id: Number(o.id),
                    reference_no: o.order_no || `ORD-${o.id}`,
                    subtitle: o.order_status ? `Order Status: ${o.order_status}` : "Pro Store Gear Order",
                    academy_id: o.academy_id ? Number(o.academy_id) : null,
                    academy_name: o.academy_name || "Public / Direct",
                    branch_name: o.branch_name || null,
                    payer_name: o.payer_name || "Customer",
                    payer_phone: o.payer_phone || "",
                    payer_email: o.payer_email || "",
                    amount: Number(o.amount || 0),
                    utr_number: o.utr_number || "",
                    qr_code_id: o.qr_code_id ? Number(o.qr_code_id) : null,
                    qr_title: o.qr_title || "Active Store QR",
                    qr_upi_id: o.qr_upi_id || "",
                    raw_status: o.payment_status || "PENDING_VERIFICATION",
                    normalized_status: norm,
                    can_verify: norm === "PENDING" && !isCancelled,
                    is_cancelled: isCancelled,
                    rejection_reason: o.rejection_reason || "",
                    verified_by_name: o.verified_by_name?.trim() || "",
                    verified_at: o.verified_at || null,
                    notes: o.notes || "",
                    created_at: o.created_at,
                };
            }),
            ...subRows.map((s) => {
                const norm = normalizeStatus(s.payment_status, "SUBSCRIPTION");
                const amt = Number(s.transaction_amount ?? s.amount ?? 0);
                return {
                    record_uid: `sub-${s.id}`,
                    source_type: "SUBSCRIPTION",
                    source_label: "Academy Subscription",
                    record_id: Number(s.id),
                    reference_no: s.invoice_number || s.transaction_id || `SUB-${s.id}`,
                    subtitle: [s.payment_type, s.plan_name].filter(Boolean).join(" • ") || "Subscription QR",
                    academy_id: s.academy_id ? Number(s.academy_id) : null,
                    academy_name: s.academy_name || "Academy",
                    branch_name: null,
                    payer_name: s.requested_by_name?.trim() || s.academy_name || "Academy Admin",
                    payer_phone: s.payer_phone || "",
                    payer_email: s.payer_email || "",
                    amount: amt,
                    utr_number: s.payment_reference || s.transaction_id || "",
                    qr_code_id: s.qr_code_id ? Number(s.qr_code_id) : null,
                    qr_title: s.qr_title || "SaaS Subscription QR",
                    qr_upi_id: s.qr_upi_id || "",
                    raw_status: s.payment_status || "pending",
                    normalized_status: norm,
                    can_verify: norm === "PENDING",
                    is_cancelled: false,
                    rejection_reason: s.rejection_reason || "",
                    verified_by_name: s.verified_by_name?.trim() || "",
                    verified_at: s.verified_at || null,
                    notes: s.remarks || "",
                    created_at: s.payment_date || s.created_at,
                };
            }),
        ].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

        // 5. Apply Filters
        const filtered = allNormalized.filter((item) => {
            if (sourceFilter !== "ALL" && item.source_type !== sourceFilter) return false;
            if (statusFilter !== "ALL" && item.normalized_status !== statusFilter) return false;
            if (academyIdFilter && Number(item.academy_id) !== academyIdFilter) return false;
            if (qrIdFilter && Number(item.qr_code_id) !== qrIdFilter) return false;

            if (startDate || endDate) {
                const ymd = item.created_at ? String(item.created_at).slice(0, 10) : "";
                if (startDate && ymd && ymd < startDate) return false;
                if (endDate && ymd && ymd > endDate) return false;
            }

            if (search) {
                const hay = [
                    item.reference_no,
                    item.utr_number,
                    item.payer_name,
                    item.payer_phone,
                    item.payer_email,
                    item.academy_name,
                    item.branch_name,
                    item.qr_title,
                    item.qr_upi_id,
                    item.source_label,
                    item.subtitle,
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();
                if (!hay.includes(search)) return false;
            }
            return true;
        });

        // 6. Summary KPIs on filtered rows
        let pendingCount = 0;
        let pendingAmount = 0;
        let approvedCount = 0;
        let approvedAmount = 0;
        let rejectedCount = 0;
        let rejectedAmount = 0;

        for (const row of filtered) {
            if (row.normalized_status === "APPROVED") {
                approvedCount++;
                approvedAmount += row.amount;
            } else if (row.normalized_status === "REJECTED") {
                rejectedCount++;
                rejectedAmount += row.amount;
            } else {
                pendingCount++;
                pendingAmount += row.amount;
            }
        }

        return NextResponse.json({
            success: true,
            summary: {
                total_count: filtered.length,
                pending_count: pendingCount,
                pending_amount: Number(pendingAmount.toFixed(2)),
                approved_count: approvedCount,
                approved_amount: Number(approvedAmount.toFixed(2)),
                rejected_count: rejectedCount,
                rejected_amount: Number(rejectedAmount.toFixed(2)),
            },
            qrCodes,
            academies,
            data: filtered,
        });
    } catch (error) {
        console.error("GET /api/qr-receive-payments error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to load QR received payments." },
            { status: 500 }
        );
    }
}
