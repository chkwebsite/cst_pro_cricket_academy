import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import crypto from "crypto";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getShopActor, getAuthoritativeCheckoutProfile } from "@/app/components/lib/shop-auth";
import { getServerDeliveryEstimate } from "@/app/components/lib/delivery-estimate";

const VALID_PAYMENT_METHODS = [
    "PAY_AT_BRANCH",
    "UPI_QR",
    "Cash",
    "UPI",
    "Card",
    "Bank Transfer",
    "COD",
];

const VALID_PAYMENT_STATUSES = [
    "PENDING",
    "PENDING_VERIFICATION",
    "PAID",
    "REJECTED",
    "Pending",
    "Partial",
    "Paid",
    "Failed",
    "Refunded",
];

const VALID_ORDER_STATUSES = [
    "Pending",
    "Confirmed",
    "Processing",
    "Ready",
    "Dispatched",
    "Delivered",
    "Cancelled",
    "Returned",
    "CONFIRMED",
    "PROCESSING",
    "READY",
    "DISPATCHED",
    "DELIVERED",
    "CANCELLED",
];

// GET: All orders with filters
export async function GET(request) {
    try {
        await ensureEcommerceTables();

        const { searchParams } = new URL(request.url);

        const academy_id = searchParams.get("academy_id");
        const fulfillment_branch_id = searchParams.get("fulfillment_branch_id");
        const customer_user_id = searchParams.get("customer_user_id");
        const customer_email = searchParams.get("customer_email");
        const customer_phone = searchParams.get("customer_phone");
        const public_user_id = searchParams.get("public_user_id");
        const order_nos = searchParams.get("order_nos");

        const fulfillment_type = searchParams.get("fulfillment_type");
        const order_status = searchParams.get("order_status");
        const payment_status = searchParams.get("payment_status");
        const payment_method = searchParams.get("payment_method");

        const order_no = searchParams.get("order_no");
        const search = searchParams.get("search");

        const start_date = searchParams.get("start_date");
        const end_date = searchParams.get("end_date");

        const min_total = searchParams.get("min_total");
        const max_total = searchParams.get("max_total");
        const include_items =
            searchParams.get("include_items") === "1" ||
            searchParams.get("with_items") === "1";

        let sql = `
SELECT
    o.*,
    COALESCE(a.academy_name, ba.academy_name) AS academy_name,
    b.branch_name,
    b.address AS branch_address,
    b.city AS branch_city,
    b.state AS branch_state,
    b.phone AS branch_phone,
    CONCAT(COALESCE(vb.first_name, ''), IF(vb.last_name IS NOT NULL AND vb.last_name != '', CONCAT(' ', vb.last_name), '')) AS payment_verified_by_name,
    COALESCE(o.estimated_delivery_max_date, o.estimated_delivery_date, DATE(DATE_ADD(o.created_at, INTERVAL 5 DAY))) AS estimated_delivery_date,
    COALESCE(o.estimated_delivery_label, '3–5 Working Days') AS estimated_delivery_label,
    o.transaction_reference AS utr_number,
    (SELECT COUNT(*) FROM cst_order_items oi WHERE oi.order_id = o.id) AS item_count,
    (SELECT GROUP_CONCAT(oi.product_name SEPARATOR ', ') FROM cst_order_items oi WHERE oi.order_id = o.id) AS item_summary
FROM cst_orders o
LEFT JOIN cst_academy a
    ON a.id = o.academy_id
LEFT JOIN cst_branch b
    ON b.id = o.fulfillment_branch_id
LEFT JOIN cst_academy ba
    ON ba.id = b.academy_id
LEFT JOIN cst_users vb
    ON vb.id = o.payment_verified_by
WHERE 1 = 1
        `;

        const values = [];

        const scopeMine =
            searchParams.get("scope") === "mine" ||
            searchParams.get("my_orders") === "1";

        const actor = await getShopActor(request);
        if (actor) {
            if (actor.isPublic) {
                sql += " AND (o.public_user_id = ? OR LOWER(COALESCE(o.customer_email, '')) = LOWER(?))";
                values.push(actor.userId, actor.user?.email || "");
            } else if (actor.isPlayer || actor.isCoach || scopeMine) {
                sql += " AND (o.customer_user_id = ? OR LOWER(COALESCE(o.customer_email, '')) = LOWER(?))";
                values.push(actor.userId, actor.user?.email || "");
            } else if (actor.isSuperAdmin) {
                if (academy_id !== null && academy_id !== "" && academy_id !== undefined) {
                    sql += " AND (o.academy_id = ? OR b.academy_id = ?)";
                    values.push(academy_id, academy_id);
                }
                if (fulfillment_branch_id !== null && fulfillment_branch_id !== "" && fulfillment_branch_id !== undefined) {
                    sql += " AND o.fulfillment_branch_id = ?";
                    values.push(fulfillment_branch_id);
                }
            } else if (actor.isAcademyAdmin) {
                sql += " AND (o.academy_id = ? OR b.academy_id = ?)";
                values.push(actor.academyId, actor.academyId);
                if (fulfillment_branch_id !== null && fulfillment_branch_id !== "" && fulfillment_branch_id !== undefined) {
                    sql += " AND o.fulfillment_branch_id = ?";
                    values.push(fulfillment_branch_id);
                }
            } else if (actor.isBranchAdmin && actor.branchId) {
                sql += ` AND (
                    o.fulfillment_branch_id = ?
                    OR o.customer_user_id = ?
                    OR o.customer_user_id IN (SELECT id FROM cst_users WHERE branch_id = ? AND is_deleted = 0)
                    OR LOWER(COALESCE(o.customer_email, '')) IN (
                        SELECT LOWER(email) FROM cst_users
                        WHERE branch_id = ? AND is_deleted = 0 AND email IS NOT NULL AND email != ''
                    )
                )`;
                values.push(actor.branchId, actor.userId, actor.branchId, actor.branchId);
            } else {
                const accessibleIds = actor.user?.accessibleBranchIds || actor.assignedBranchIds || [];
                if (accessibleIds.length > 0) {
                    const placeholders = accessibleIds.map(() => "?").join(", ");
                    sql += ` AND o.fulfillment_branch_id IN (${placeholders})`;
                    values.push(...accessibleIds);
                } else if (actor.branchId) {
                    sql += " AND o.fulfillment_branch_id = ?";
                    values.push(actor.branchId);
                } else if (actor.academyId) {
                    sql += " AND (o.academy_id = ? OR b.academy_id = ?)";
                    values.push(actor.academyId, actor.academyId);
                }
            }
        } else {
            // Unauthenticated website customer lookup:
            // Require explicit lookup identifier (exact order_no, order_nos, email, phone, or user id)
            const hasLookupFilter =
                Boolean(order_no?.trim()) ||
                Boolean(order_nos?.trim()) ||
                Boolean(customer_email?.trim()) ||
                Boolean(customer_phone?.trim()) ||
                Boolean(customer_user_id) ||
                Boolean(public_user_id) ||
                Boolean(search?.trim());

            if (!hasLookupFilter) {
                return NextResponse.json(
                    { success: false, message: "Unauthorized. Authentication or order lookup identifier required." },
                    { status: 401 }
                );
            }
        }

        if (customer_user_id && public_user_id) {
            sql += " AND (o.customer_user_id = ? OR o.public_user_id = ?)";
            values.push(customer_user_id, public_user_id);
        } else if (customer_user_id !== null && customer_user_id !== "" && customer_user_id !== undefined) {
            sql += " AND o.customer_user_id = ?";
            values.push(customer_user_id);
        } else if (public_user_id !== null && public_user_id !== "" && public_user_id !== undefined) {
            sql += " AND o.public_user_id = ?";
            values.push(public_user_id);
        }

        if (customer_phone && customer_email) {
            sql += " AND (o.customer_phone = ? OR LOWER(o.customer_email) = LOWER(?))";
            values.push(customer_phone.trim(), customer_email.trim());
        } else if (customer_phone) {
            sql += " AND o.customer_phone = ?";
            values.push(customer_phone.trim());
        } else if (customer_email) {
            sql += " AND LOWER(o.customer_email) = LOWER(?)";
            values.push(customer_email.trim());
        }

        if (order_nos) {
            const nos = order_nos.split(",").map((n) => n.trim()).filter(Boolean);
            if (nos.length > 0) {
                const placeholders = nos.map(() => "?").join(", ");
                sql += ` AND o.order_no IN (${placeholders})`;
                values.push(...nos);
            }
        }

        if (fulfillment_type) {
            sql += " AND o.fulfillment_type = ?";
            values.push(fulfillment_type);
        }

        if (order_status) {
            sql += " AND UPPER(o.order_status) = UPPER(?)";
            values.push(order_status);
        }

        if (payment_status) {
            sql += " AND UPPER(o.payment_status) = UPPER(?)";
            values.push(payment_status);
        }

        if (payment_method) {
            sql += " AND UPPER(o.payment_method) = UPPER(?)";
            values.push(payment_method);
        }

        if (order_no) {
            sql += " AND o.order_no LIKE ?";
            values.push(`%${order_no}%`);
        }

        if (search) {
            if (actor) {
                sql += `
AND (
    o.order_no LIKE ?
    OR o.customer_name LIKE ?
    OR o.customer_phone LIKE ?
    OR o.customer_email LIKE ?
    OR COALESCE(o.transaction_reference, '') LIKE ?
)
                `;
                const keyword = `%${search.trim()}%`;
                values.push(keyword, keyword, keyword, keyword, keyword);
            } else {
                const exact = search.trim();
                sql += `
AND (
    o.order_no = ?
    OR o.customer_phone = ?
    OR LOWER(o.customer_email) = LOWER(?)
)
                `;
                values.push(exact, exact, exact);
            }
        }

        if (start_date) {
            sql += " AND o.created_at >= ?";
            values.push(`${start_date} 00:00:00`);
        }

        if (end_date) {
            sql += " AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY)";
            values.push(end_date);
        }

        if (min_total !== null && min_total !== "") {
            sql += " AND o.grand_total >= ?";
            values.push(min_total);
        }

        if (max_total !== null && max_total !== "") {
            sql += " AND o.grand_total <= ?";
            values.push(max_total);
        }

        sql += " ORDER BY o.created_at DESC";

        const [orders] = await db.query(sql, values);

        if (include_items && orders.length > 0) {
            const orderIds = orders.map((o) => o.id);
            const placeholders = orderIds.map(() => "?").join(", ");
            const [itemRows] = await db.query(
                `SELECT
                    oi.*,
                    p.slug AS product_slug,
                    (SELECT pi.image_path FROM cst_product_images pi WHERE pi.product_id = p.id AND pi.status = 1 AND pi.is_primary = 1 LIMIT 1) AS image_path
                 FROM cst_order_items oi
                 LEFT JOIN cst_products p ON p.id = oi.product_id
                 WHERE oi.order_id IN (${placeholders})
                 ORDER BY oi.id ASC`,
                orderIds
            );
            const itemsMap = new Map();
            for (const item of itemRows) {
                if (!itemsMap.has(item.order_id)) itemsMap.set(item.order_id, []);
                itemsMap.get(item.order_id).push(item);
            }
            for (const order of orders) {
                order.items = itemsMap.get(order.id) || [];
            }
        }

        return NextResponse.json({
            success: true,
            total: orders.length,
            data: orders,
        });
    } catch (error) {
        console.error("GET Orders Error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch orders",
            },
            { status: 500 }
        );
    }
}

// POST: Create a new order
export async function POST(request) {
    let connection;

    try {
        await ensureEcommerceTables();

        const actor = await getShopActor(request);
        const body = await request.json();

        let {
            academy_id = null,
            customer_user_id = null,
            public_user_id = null,
            fulfillment_branch_id,
            fulfillment_type = "Pickup",

            customer_name,
            customer_phone,
            customer_email = null,

            delivery_address = null,
            delivery_city = null,
            delivery_state = null,
            delivery_pincode = null,

            subtotal = 0,
            tax_amount = 0,
            delivery_charge = 0,
            discount_amount = 0,

            payment_method = "PAY_AT_BRANCH",
            payment_status = "PENDING",
            order_status = "Processing",
            transaction_reference = null,
            utr_number = null,
            qr_code_id = null,
            notes = null,
            estimated_delivery_date = null,
            items = null,
            clear_cart = true,
            create_payment_record = true,
        } = body;

        if (!body.order_status || String(body.order_status).toUpperCase() === "PENDING") {
            order_status = "Processing";
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const isAdminManualOrder =
            Boolean(body.is_admin_manual_order) &&
            Boolean(actor && (actor.isSuperAdmin || actor.isAcademyAdmin || actor.isBranchAdmin));

        let authoritativeProfile = null;
        if (actor) {
            authoritativeProfile = await getAuthoritativeCheckoutProfile(connection, actor);

            if (!isAdminManualOrder) {
                // Enforce customer ownership from verified session
                if (actor.isPublic) {
                    public_user_id = actor.userId;
                    customer_user_id = null;
                } else {
                    customer_user_id = actor.userId;
                    public_user_id = null;
                }

                // Contact information is READ-ONLY from database profile
                if (authoritativeProfile) {
                    if (authoritativeProfile.full_name) {
                        customer_name = authoritativeProfile.full_name;
                    }
                    if (authoritativeProfile.phone) {
                        customer_phone = authoritativeProfile.phone;
                    }
                    if (authoritativeProfile.email) {
                        customer_email = authoritativeProfile.email;
                    }
                    if (!delivery_address && authoritativeProfile.address) {
                        delivery_address = authoritativeProfile.address;
                    }
                }
            }

            // Branch restriction for assigned Academy Users (Players, Coaches, Branch Staff, single-branch users)
            if (authoritativeProfile?.is_branch_locked && authoritativeProfile.branch_id) {
                const lockedBranchId = Number(authoritativeProfile.branch_id);
                if (
                    fulfillment_branch_id !== undefined &&
                    fulfillment_branch_id !== null &&
                    fulfillment_branch_id !== "" &&
                    Number(fulfillment_branch_id) !== lockedBranchId
                ) {
                    await connection.rollback();
                    return NextResponse.json(
                        {
                            success: false,
                            message: "Forbidden. You can only place orders for your assigned academy branch.",
                        },
                        { status: 403 }
                    );
                }
                fulfillment_branch_id = lockedBranchId;
                academy_id = authoritativeProfile.academy_id || academy_id;
            } else if (actor.isAcademyAdmin && !actor.isSuperAdmin && fulfillment_branch_id) {
                // Academy Admin can select branches within their own academy only
                const [branchCheck] = await connection.execute(
                    "SELECT id, academy_id FROM cst_branch WHERE id = ? AND is_deleted = 0 LIMIT 1",
                    [Number(fulfillment_branch_id)]
                );
                if (branchCheck.length === 0 || Number(branchCheck[0].academy_id) !== Number(actor.academyId)) {
                    await connection.rollback();
                    return NextResponse.json(
                        {
                            success: false,
                            message: "Forbidden. Selected branch does not belong to your academy.",
                        },
                        { status: 403 }
                    );
                }
            }
        }

        // Exactly one customer ID is required
        const customerId = customer_user_id === "" ? null : customer_user_id;
        const publicId = public_user_id === "" ? null : public_user_id;

        if (
            (customerId === null || customerId === undefined) ===
            (publicId === null || publicId === undefined)
        ) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: "Authentication required or provide either customer_user_id or public_user_id.",
                },
                { status: 400 }
            );
        }

        if (!fulfillment_branch_id || !customer_name?.trim() || !customer_phone?.trim()) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: "fulfillment_branch_id, customer_name and customer_phone are required.",
                },
                { status: 400 }
            );
        }

        if (!["Delivery", "Pickup"].includes(fulfillment_type)) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Invalid fulfillment_type." },
                { status: 400 }
            );
        }

        if (fulfillment_type === "Delivery" && !delivery_address?.trim()) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: "delivery_address is required for Delivery orders.",
                },
                { status: 400 }
            );
        }

        // Normalize payment method and enforce payment rules
        const normalizedMethod = String(payment_method || "PAY_AT_BRANCH").trim();
        if (!VALID_PAYMENT_METHODS.includes(normalizedMethod)) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Invalid payment_method. Allowed: PAY_AT_BRANCH, UPI_QR." },
                { status: 400 }
            );
        }

        const effectiveRef = String(transaction_reference || utr_number || "").trim() || null;

        if (normalizedMethod === "PAY_AT_BRANCH") {
            payment_method = "PAY_AT_BRANCH";
            payment_status = "PENDING";
            order_status = isAdminManualOrder && body.order_status ? body.order_status : "Processing";
        } else if (normalizedMethod === "UPI_QR") {
            if (!effectiveRef || effectiveRef.length < 4) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: "UTR / Transaction Reference Number is required for UPI / QR Code payment.",
                    },
                    { status: 400 }
                );
            }
            payment_method = "UPI_QR";
            // Always require Super Admin verification; never auto-mark PAID
            payment_status = "PENDING_VERIFICATION";
            order_status = "Processing";
        } else {
            payment_method = normalizedMethod;
            if (!VALID_PAYMENT_STATUSES.includes(payment_status)) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Invalid payment_status." },
                    { status: 400 }
                );
            }
        }

        if (!VALID_ORDER_STATUSES.includes(order_status)) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Invalid order_status." },
                { status: 400 }
            );
        }

        // Validate branch & resolve academy
        const [bRows] = await connection.execute(
            "SELECT id, academy_id FROM cst_branch WHERE id = ? AND is_deleted = 0 LIMIT 1",
            [Number(fulfillment_branch_id)]
        );
        if (bRows.length === 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Selected academy branch was not found." },
                { status: 400 }
            );
        }
        const resolvedAcademyId = bRows[0].academy_id || academy_id || 1;

        // Resolve active SaaS QR code ID if UPI_QR and not provided
        let resolvedQrId = qr_code_id ? Number(qr_code_id) : null;
        if (payment_method === "UPI_QR" && !resolvedQrId) {
            try {
                const [qrRows] = await connection.execute(
                    "SELECT id FROM cst_saas_payment_qr WHERE is_active = 1 ORDER BY id DESC LIMIT 1"
                );
                if (qrRows.length > 0) resolvedQrId = qrRows[0].id;
            } catch {
                /* optional */
            }
        }

        // Calculate authoritative working-day delivery estimate (3-5 working days excluding Sundays & academy holidays)
        const deliveryEst = await getServerDeliveryEstimate(connection, resolvedAcademyId);
        const effectiveMinDate = deliveryEst.estimated_delivery_min_date;
        const effectiveMaxDate = estimated_delivery_date || deliveryEst.estimated_delivery_max_date;
        const effectiveLabel = deliveryEst.estimated_delivery_label;

        // Validate and optionally compute totals from items[]
        const hasLineItems = Array.isArray(items) && items.length > 0;
        const validatedItems = [];
        let computedSubtotal = 0;
        let computedTaxAmount = 0;
        let computedDiscountAmount = Number(discount_amount) || 0;

        if (hasLineItems) {
            for (const rawItem of items) {
                const pid = rawItem.product_id ? Number(rawItem.product_id) : null;
                const qty = Number(rawItem.quantity || 1);
                if (!pid || !Number.isInteger(qty) || qty <= 0) {
                    await connection.rollback();
                    return NextResponse.json(
                        { success: false, message: "Each order item requires a valid product_id and positive quantity." },
                        { status: 400 }
                    );
                }

                const [prodRows] = await connection.execute(
                    "SELECT id, product_name, product_code, price, sale_price, tax_percent FROM cst_products WHERE id = ? AND is_deleted = 0 LIMIT 1",
                    [pid]
                );
                if (prodRows.length === 0) {
                    await connection.rollback();
                    return NextResponse.json(
                        { success: false, message: `Product #${pid} was not found.` },
                        { status: 400 }
                    );
                }

                const prod = prodRows[0];
                const effectivePrice = prod.sale_price !== null && Number(prod.sale_price) > 0
                    ? Number(prod.sale_price)
                    : Number(prod.price);
                const taxPct = Number(prod.tax_percent || 0);
                const itemDiscount = Math.max(0, Number(rawItem.discount_amount || 0));
                const lineTotal = Number((qty * effectivePrice - itemDiscount).toFixed(2));
                const taxable = Number((taxPct > 0 ? lineTotal / (1 + taxPct / 100) : lineTotal).toFixed(2));
                const lineTax = Number((lineTotal - taxable).toFixed(2));

                computedSubtotal += Number((qty * effectivePrice).toFixed(2));
                computedTaxAmount += lineTax;

                validatedItems.push({
                    product_id: pid,
                    product_name: prod.product_name,
                    product_code: prod.product_code || null,
                    selected_size: rawItem.selected_size ? String(rawItem.selected_size).trim() : null,
                    selected_variant: rawItem.selected_variant ? String(rawItem.selected_variant).trim() : null,
                    quantity: qty,
                    unit_price: effectivePrice,
                    tax_percent: taxPct,
                    tax_amount: lineTax,
                    discount_amount: itemDiscount,
                    line_total: lineTotal,
                });
            }
            computedSubtotal = Number(computedSubtotal.toFixed(2));
            computedTaxAmount = Number(computedTaxAmount.toFixed(2));
        }

        const amounts = {
            subtotal: hasLineItems ? computedSubtotal : Number(subtotal),
            tax_amount: hasLineItems ? computedTaxAmount : Number(tax_amount),
            delivery_charge: Number(delivery_charge),
            discount_amount: hasLineItems ? computedDiscountAmount : Number(discount_amount),
        };

        for (const [key, amount] of Object.entries(amounts)) {
            if (!Number.isFinite(amount) || amount < 0) {
                await connection.rollback();
                return NextResponse.json(
                    {
                        success: false,
                        message: `${key} must be a valid non-negative number.`,
                    },
                    { status: 400 }
                );
            }
        }

        // GST-inclusive pricing on shop items when items[] is supplied: grand_total = subtotal + delivery_charge - discount_amount
        const grand_total = hasLineItems
            ? Number(Math.max(0, amounts.subtotal + amounts.delivery_charge - amounts.discount_amount).toFixed(2))
            : Number(
                Math.max(
                    0,
                    amounts.subtotal +
                        amounts.tax_amount +
                        amounts.delivery_charge -
                        amounts.discount_amount
                ).toFixed(2)
            );

        if (amounts.discount_amount > amounts.subtotal + amounts.tax_amount + amounts.delivery_charge) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: "Discount cannot exceed the order amount.",
                },
                { status: 400 }
            );
        }

        const order_no =
            body.order_no?.trim() ||
            `ORD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

        const [result] = await connection.execute(
            `
            INSERT INTO cst_orders(
                order_no,
                academy_id,
                customer_user_id,
                public_user_id,
                fulfillment_branch_id,
                fulfillment_type,
                customer_name,
                customer_phone,
                customer_email,
                delivery_address,
                delivery_city,
                delivery_state,
                delivery_pincode,
                subtotal,
                tax_amount,
                delivery_charge,
                discount_amount,
                grand_total,
                payment_method,
                payment_status,
                order_status,
                transaction_reference,
                qr_code_id,
                notes,
                estimated_delivery_date,
                estimated_delivery_min_date,
                estimated_delivery_max_date,
                estimated_delivery_label
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                order_no,
                resolvedAcademyId,
                customerId ?? null,
                publicId ?? null,
                Number(fulfillment_branch_id),
                fulfillment_type,
                customer_name.trim(),
                customer_phone.trim(),
                customer_email || null,
                delivery_address || null,
                delivery_city || null,
                delivery_state || null,
                delivery_pincode || null,
                amounts.subtotal,
                amounts.tax_amount,
                amounts.delivery_charge,
                amounts.discount_amount,
                grand_total,
                payment_method,
                payment_status,
                order_status,
                effectiveRef,
                resolvedQrId,
                notes || null,
                effectiveMaxDate,
                effectiveMinDate,
                effectiveMaxDate,
                effectiveLabel,
            ]
        );

        const orderId = result.insertId;

        // Atomically insert order items & deduct stock if items[] provided
        if (hasLineItems) {
            for (const item of validatedItems) {
                await connection.execute(
                    `INSERT INTO cst_order_items (
                        order_id, product_id, product_name, product_code,
                        selected_size, selected_variant,
                        quantity, unit_price, tax_percent, tax_amount,
                        discount_amount, line_total
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        orderId,
                        item.product_id,
                        item.product_name,
                        item.product_code,
                        item.selected_size,
                        item.selected_variant,
                        item.quantity,
                        item.unit_price,
                        item.tax_percent,
                        item.tax_amount,
                        item.discount_amount,
                        item.line_total,
                    ]
                );

                // Deduct from shared global stock pool (and sync cst_product_stock + write SALE ledger)
                const [prodStockRows] = await connection.execute(
                    "SELECT id, product_name, stock_quantity, reserved_quantity, low_stock_alert FROM cst_products WHERE id = ? LIMIT 1 FOR UPDATE",
                    [item.product_id]
                );
                if (prodStockRows.length > 0) {
                    const prevQty = Number(prodStockRows[0].stock_quantity || 0);
                    const resQty = Number(prodStockRows[0].reserved_quantity || 0);
                    const availQty = Math.max(0, prevQty - resQty);
                    if (availQty < Number(item.quantity)) {
                        await connection.rollback();
                        return NextResponse.json(
                            {
                                success: false,
                                message: `Insufficient stock for "${prodStockRows[0].product_name}". Only ${availQty} unit(s) available globally.`,
                            },
                            { status: 400 }
                        );
                    }
                    const newQty = Math.max(0, prevQty - Number(item.quantity));
                    await connection.execute(
                        "UPDATE cst_products SET stock_quantity = ? WHERE id = ?",
                        [newQty, item.product_id]
                    );
                    await connection.execute(
                        "UPDATE cst_product_stock SET quantity = ? WHERE product_id = ?",
                        [newQty, item.product_id]
                    );
                    const nowDate = new Date();
                    const stockMonth = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}`;
                    await connection.execute(
                        `INSERT INTO cst_product_stock_ledger
                            (product_id, entry_type, quantity_change, previous_quantity, balance_after, low_stock_alert, stock_month, academy_id, branch_id, order_id, order_no, notes, created_by)
                         VALUES (?, 'SALE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            item.product_id,
                            -Number(item.quantity),
                            prevQty,
                            newQty,
                            prodStockRows[0].low_stock_alert ?? 5,
                            stockMonth,
                            resolvedAcademyId,
                            Number(fulfillment_branch_id),
                            orderId,
                            order_no,
                            `Order ${order_no} (${fulfillment_type})`,
                            customerId || publicId || null,
                        ]
                    );
                }
            }
        }

        // Record initial order payment row so payment_method & status stay in sync across Website & Super Admin
        if (create_payment_record) {
            await connection.execute(
                `INSERT INTO cst_order_payments (
                    order_id,
                    amount,
                    payment_method,
                    payment_provider,
                    transaction_no,
                    utr_number,
                    qr_code_id,
                    payment_status,
                    payment_date,
                    notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
                [
                    orderId,
                    grand_total,
                    payment_method,
                    payment_method === "UPI_QR" ? "UPI QR Code" : "Academy Branch Counter",
                    effectiveRef,
                    effectiveRef,
                    resolvedQrId,
                    payment_status,
                    payment_method === "UPI_QR"
                        ? "Customer submitted UPI/QR UTR reference awaiting Super Admin verification."
                        : "Pay at Branch (Cash / UPI) selected during checkout.",
                ]
            );
        }

        // Record initial order status history
        try {
            await connection.execute(
                `INSERT INTO cst_order_status_history (
                    order_id, old_status, new_status, remarks, actor_type, actor_id, created_at
                ) VALUES (?, NULL, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
                [
                    orderId,
                    order_status,
                    payment_method === "UPI_QR"
                        ? `Order placed with UPI/QR (UTR: ${effectiveRef}). Payment status: PENDING_VERIFICATION.`
                        : "Order placed with Pay at Branch (Cash / UPI). Payment status: PENDING.",
                    actor ? (actor.isPublic ? "PublicUser" : "Customer") : "Guest",
                    customerId ?? publicId ?? null,
                ]
            );
        } catch {
            /* non-fatal */
        }

        // Optionally clear backend cart for the authenticated customer
        if (clear_cart && (customerId || publicId)) {
            const [cartRows] = await connection.execute(
                customerId
                    ? "SELECT id FROM cst_cart WHERE customer_user_id = ? LIMIT 1"
                    : "SELECT id FROM cst_cart WHERE public_user_id = ? LIMIT 1",
                [customerId || publicId]
            );
            if (cartRows.length > 0) {
                await connection.execute(
                    "DELETE FROM cst_cart_items WHERE cart_id = ?",
                    [cartRows[0].id]
                );
            }
        }

        await connection.commit();

        return NextResponse.json(
            {
                success: true,
                message: "Order created successfully",
                id: orderId,
                order_no,
                grand_total,
                payment_method,
                payment_status,
                order_status,
                transaction_reference: effectiveRef,
                estimated_delivery_min_date: effectiveMinDate,
                estimated_delivery_max_date: effectiveMaxDate,
                estimated_delivery_date: effectiveMaxDate,
                estimated_delivery_label: effectiveLabel,
            },
            { status: 201 }
        );
    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("POST Order Error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message: "This order_no already exists.",
                },
                { status: 409 }
            );
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Invalid academy, branch, or customer ID. Please verify the related records.",
                },
                { status: 400 }
            );
        }

        return NextResponse.json(
            {
                success: false,
                message: "Failed to create order",
            },
            { status: 500 }
        );
    } finally {
        if (connection) {
            connection.release();
        }
    }
}
