import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { verifyRecordAccess } from "@/app/components/lib/tenant-isolation";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getShopActor } from "@/app/components/lib/shop-auth";

const VALID_FULFILLMENT_TYPES = ["Delivery", "Pickup"];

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

const ORDER_FIELDS = [
    "academy_id",
    "customer_user_id",
    "public_user_id",
    "fulfillment_branch_id",
    "fulfillment_type",
    "customer_name",
    "customer_phone",
    "customer_email",
    "delivery_address",
    "delivery_city",
    "delivery_state",
    "delivery_pincode",
    "subtotal",
    "tax_amount",
    "delivery_charge",
    "discount_amount",
    "payment_method",
    "payment_status",
    "order_status",
    "transaction_reference",
    "qr_code_id",
    "rejection_reason",
    "notes",
    "estimated_delivery_date",
    "estimated_delivery_min_date",
    "estimated_delivery_max_date",
    "estimated_delivery_label",
];

const AMOUNT_FIELDS = [
    "subtotal",
    "tax_amount",
    "delivery_charge",
    "discount_amount",
];

function isPositiveId(value) {
    return (
        value !== null &&
        value !== undefined &&
        value !== "" &&
        Number.isSafeInteger(Number(value)) &&
        Number(value) > 0
    );
}

function normalizeNullableId(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    return Number(value);
}

function validateAmount(value, field) {
    const amount = Number(value);

    if (
        value === null ||
        value === "" ||
        !Number.isFinite(amount) ||
        amount < 0 ||
        !/^\d+(\.\d{1,2})?$/.test(String(value))
    ) {
        return `${field} must be a non-negative amount with up to 2 decimal places.`;
    }

    return null;
}

function validateOrder(body) {
    if (
        !isPositiveId(body.fulfillment_branch_id) ||
        !body.customer_name?.trim() ||
        !body.customer_phone?.trim()
    ) {
        return "fulfillment_branch_id, customer_name and customer_phone are required.";
    }

    const customerId = normalizeNullableId(body.customer_user_id);
    const publicId = normalizeNullableId(body.public_user_id);

    if (customerId !== null && publicId !== null) {
        return "Cannot provide both customer_user_id and public_user_id.";
    }

    if (
        (customerId !== null && !isPositiveId(customerId)) ||
        (publicId !== null && !isPositiveId(publicId))
    ) {
        return "Customer IDs must be positive integers.";
    }

    if (
        body.academy_id !== null &&
        body.academy_id !== undefined &&
        body.academy_id !== "" &&
        !isPositiveId(body.academy_id)
    ) {
        return "academy_id must be a positive integer or null.";
    }

    if (!VALID_FULFILLMENT_TYPES.includes(body.fulfillment_type)) {
        return "Invalid fulfillment_type.";
    }

    if (
        body.fulfillment_type === "Delivery" &&
        !body.delivery_address?.trim()
    ) {
        return "delivery_address is required for Delivery orders.";
    }

    if (!VALID_PAYMENT_METHODS.includes(body.payment_method)) {
        return "Invalid payment_method.";
    }

    if (!VALID_PAYMENT_STATUSES.includes(body.payment_status)) {
        return "Invalid payment_status.";
    }

    if (!VALID_ORDER_STATUSES.includes(body.order_status)) {
        return "Invalid order_status.";
    }

    for (const field of AMOUNT_FIELDS) {
        const error = validateAmount(body[field], field);
        if (error) return error;
    }

    const subtotal = Number(body.subtotal);
    const taxAmount = Number(body.tax_amount);
    const deliveryCharge = Number(body.delivery_charge);
    const discountAmount = Number(body.discount_amount);

    if (discountAmount > subtotal + taxAmount + deliveryCharge) {
        return "Discount cannot exceed the order amount.";
    }

    return null;
}

// GET: Get a single order with items, payments & history
export async function GET(request, context) {
    try {
        await ensureEcommerceTables();

        const { id } = await context.params;

        if (!isPositiveId(id)) {
            return NextResponse.json(
                { success: false, message: "Invalid order ID." },
                { status: 400 }
            );
        }

        const [orders] = await db.execute(
            `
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
    o.transaction_reference AS utr_number
FROM cst_orders o
LEFT JOIN cst_academy a
    ON a.id = o.academy_id
LEFT JOIN cst_branch b
    ON b.id = o.fulfillment_branch_id
LEFT JOIN cst_academy ba
    ON ba.id = b.academy_id
LEFT JOIN cst_users vb
    ON vb.id = o.payment_verified_by
WHERE o.id = ?
LIMIT 1
            `,
            [Number(id)]
        );

        if (orders.length === 0) {
            return NextResponse.json(
                { success: false, message: "Order not found." },
                { status: 404 }
            );
        }

        const order = orders[0];
        const actor = await getShopActor(request);
        if (actor) {
            if (actor.isPublic) {
                if (
                    Number(order.public_user_id) !== Number(actor.userId) &&
                    String(order.customer_email || "").toLowerCase() !== String(actor.user?.email || "").toLowerCase()
                ) {
                    return NextResponse.json(
                        { success: false, message: "Forbidden. You can only view your own orders." },
                        { status: 403 }
                    );
                }
            } else if (actor.isPlayer || actor.isCoach) {
                if (
                    Number(order.customer_user_id) !== Number(actor.userId) &&
                    String(order.customer_email || "").toLowerCase() !== String(actor.user?.email || "").toLowerCase()
                ) {
                    return NextResponse.json(
                        { success: false, message: "Forbidden. You can only view your own orders." },
                        { status: 403 }
                    );
                }
            } else if (actor.isBranchAdmin && actor.branchId) {
                let isBranchCustomer =
                    Number(order.fulfillment_branch_id) === Number(actor.branchId) ||
                    Number(order.customer_user_id) === Number(actor.userId);
                if (!isBranchCustomer && order.customer_user_id) {
                    const [cuRows] = await db.execute(
                        "SELECT id FROM cst_users WHERE id = ? AND branch_id = ? AND is_deleted = 0 LIMIT 1",
                        [order.customer_user_id, actor.branchId]
                    );
                    isBranchCustomer = cuRows.length > 0;
                }
                if (!isBranchCustomer && order.customer_email) {
                    const [ceRows] = await db.execute(
                        "SELECT id FROM cst_users WHERE LOWER(email) = LOWER(?) AND branch_id = ? AND is_deleted = 0 LIMIT 1",
                        [order.customer_email, actor.branchId]
                    );
                    isBranchCustomer = ceRows.length > 0;
                }
                if (!isBranchCustomer) {
                    return NextResponse.json(
                        { success: false, message: "Forbidden. Order belongs to another branch." },
                        { status: 403 }
                    );
                }
            } else if (!verifyRecordAccess(actor.user, { academy_id: order.academy_id, branch_id: order.fulfillment_branch_id })) {
                return NextResponse.json(
                    { success: false, message: "Forbidden. Order belongs to another academy or branch." },
                    { status: 403 }
                );
            }
        } else {
            const { searchParams } = new URL(request.url);
            const order_no = searchParams.get("order_no");
            const customer_email = searchParams.get("customer_email");
            const customer_phone = searchParams.get("customer_phone");
            if (!order_no || (!customer_email && !customer_phone) || order.order_no !== order_no) {
                return NextResponse.json(
                    { success: false, message: "Unauthorized. Authentication required to view order." },
                    { status: 401 }
                );
            }
        }

        const [items] = await db.execute(
            `SELECT
                oi.*,
                p.slug AS product_slug,
                (SELECT pi.image_path FROM cst_product_images pi WHERE pi.product_id = p.id AND pi.status = 1 AND pi.is_primary = 1 LIMIT 1) AS image_path
             FROM cst_order_items oi
             LEFT JOIN cst_products p ON p.id = oi.product_id
             WHERE oi.order_id = ?
             ORDER BY oi.id ASC`,
            [Number(id)]
        );

        const [payments] = await db.execute(
            `SELECT * FROM cst_order_payments WHERE order_id = ? ORDER BY id DESC`,
            [Number(id)]
        );

        let statusHistory = [];
        try {
            const [histRows] = await db.execute(
                `SELECT * FROM cst_order_status_history WHERE order_id = ? ORDER BY id DESC`,
                [Number(id)]
            );
            statusHistory = histRows;
        } catch {
            statusHistory = [];
        }

        return NextResponse.json({
            success: true,
            data: {
                ...order,
                items,
                payments,
                status_history: statusHistory,
            },
        });
    } catch (error) {
        console.error("GET Single Order Error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to fetch order." },
            { status: 500 }
        );
    }
}

// PUT: Update an order
export async function PUT(request, context) {
    await ensureEcommerceTables();

    const actor = await getShopActor(request);
    if (!actor) {
        return NextResponse.json(
            { success: false, message: "Unauthorized. Authentication required to update orders." },
            { status: 401 }
        );
    }

    let connection;

    try {
        const { id } = await context.params;

        if (!isPositiveId(id)) {
            return NextResponse.json(
                { success: false, message: "Invalid order ID." },
                { status: 400 }
            );
        }

        const body = await request.json();

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [existingOrders] = await connection.execute(
            "SELECT * FROM cst_orders WHERE id = ? FOR UPDATE",
            [Number(id)]
        );

        if (existingOrders.length === 0) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: "Order not found." },
                { status: 404 }
            );
        }

        const existing = existingOrders[0];

        const isSelfCustomer = actor.isPublic
            ? (Number(existing.public_user_id) === Number(actor.userId) ||
               String(existing.customer_email || "").toLowerCase() === String(actor.user?.email || "").toLowerCase())
            : (actor.isPlayer || actor.isCoach) &&
              (Number(existing.customer_user_id) === Number(actor.userId) ||
               String(existing.customer_email || "").toLowerCase() === String(actor.user?.email || "").toLowerCase());

        // Customers (Player / Coach / Public User) may ONLY cancel their own non-dispatched order
        if (actor.isPublic || actor.isPlayer || actor.isCoach) {
            if (!isSelfCustomer) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Forbidden. You can only manage your own orders." },
                    { status: 403 }
                );
            }
            if (String(body.order_status || "").toLowerCase() !== "cancelled") {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Forbidden. Customers can only cancel their own orders." },
                    { status: 403 }
                );
            }
        } else if (!verifyRecordAccess(actor.user, { academy_id: existing.academy_id, branch_id: existing.fulfillment_branch_id })) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Forbidden. Order belongs to another academy or branch." },
                { status: 403 }
            );
        }

        const updated = { ...existing };

        if (actor.isPublic || actor.isPlayer || actor.isCoach) {
            updated.order_status = "Cancelled";
            if (body.notes !== undefined) updated.notes = body.notes;
        } else {
            for (const field of ORDER_FIELDS) {
                if (Object.prototype.hasOwnProperty.call(body, field)) {
                    updated[field] = body[field];
                }
            }
        }

        const prevStatusLower = String(existing.order_status || "").toLowerCase();
        const nextStatusLower = String(updated.order_status || "").toLowerCase();

        // Business rule: Cannot cancel an order if it is already Dispatched or Delivered
        if (
            nextStatusLower === "cancelled" &&
            (prevStatusLower === "dispatched" || prevStatusLower === "delivered")
        ) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: `Cannot cancel an order that is already ${existing.order_status.toLowerCase()}.`,
                },
                { status: 400 }
            );
        }

        // Business rule: Once Delivered, order cannot be reverted to earlier stages
        if (
            prevStatusLower === "delivered" &&
            nextStatusLower !== "delivered" &&
            nextStatusLower !== "returned"
        ) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: "Order is already Delivered and cannot be modified.",
                },
                { status: 400 }
            );
        }

        // Restrict UPI_QR payment confirmation/rejection to Super Admin (enforce /verify-payment rules consistently)
        if (
            updated.payment_status !== existing.payment_status &&
            String(existing.payment_method || "").toUpperCase() === "UPI_QR" &&
            !actor.isSuperAdmin
        ) {
            await connection.rollback();
            return NextResponse.json(
                {
                    success: false,
                    message: "Forbidden. Only Super Admin can confirm or reject UPI / QR Code payments.",
                },
                { status: 403 }
            );
        }

        updated.customer_user_id = normalizeNullableId(updated.customer_user_id);
        updated.public_user_id = normalizeNullableId(updated.public_user_id);
        updated.academy_id = normalizeNullableId(updated.academy_id);

        const validationError = validateOrder(updated);

        if (validationError) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: validationError },
                { status: 400 }
            );
        }

        const subtotal = Number(updated.subtotal);
        const taxAmount = Number(updated.tax_amount);
        const deliveryCharge = Number(updated.delivery_charge);
        const discountAmount = Number(updated.discount_amount);

        const grandTotal = Number(
            Math.max(
                0,
                subtotal + taxAmount + deliveryCharge - discountAmount
            ).toFixed(2)
        );

        const setParts = [];
        const values = [];

        for (const field of ORDER_FIELDS) {
            if (
                field === "subtotal" ||
                field === "tax_amount" ||
                field === "delivery_charge" ||
                field === "discount_amount"
            ) {
                updated[field] = Number(updated[field]);
            }

            setParts.push(`${field} = ?`);
            values.push(updated[field] ?? null);
        }

        setParts.push("grand_total = ?");
        values.push(grandTotal);

        if (nextStatusLower === "cancelled" && prevStatusLower !== "cancelled") {
            setParts.push("cancelled_at = CURRENT_TIMESTAMP");

            const [orderItems] = await connection.execute(
                "SELECT product_id, quantity FROM cst_order_items WHERE order_id = ? AND product_id IS NOT NULL",
                [Number(id)]
            );
            const branchId = existing.fulfillment_branch_id;
            const nowDate = new Date();
            const stockMonth = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}`;
            for (const it of orderItems) {
                const restoreQty = Number(it.quantity);
                const [prodRows] = await connection.execute(
                    "SELECT id, stock_quantity, low_stock_alert FROM cst_products WHERE id = ? LIMIT 1 FOR UPDATE",
                    [it.product_id]
                );
                if (prodRows.length > 0) {
                    const prevQty = Number(prodRows[0].stock_quantity || 0);
                    const newQty = prevQty + restoreQty;
                    await connection.execute(
                        "UPDATE cst_products SET stock_quantity = ? WHERE id = ?",
                        [newQty, it.product_id]
                    );
                    await connection.execute(
                        "UPDATE cst_product_stock SET quantity = ? WHERE product_id = ?",
                        [newQty, it.product_id]
                    );
                    await connection.execute(
                        `INSERT INTO cst_product_stock_ledger
                            (product_id, entry_type, quantity_change, previous_quantity, balance_after, low_stock_alert, stock_month, academy_id, branch_id, order_id, order_no, notes, created_by)
                         VALUES (?, 'CANCEL_RESTORE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            it.product_id,
                            restoreQty,
                            prevQty,
                            newQty,
                            prodRows[0].low_stock_alert ?? 5,
                            stockMonth,
                            existing.academy_id || null,
                            branchId || null,
                            Number(id),
                            existing.order_no || null,
                            `Order #${existing.order_no || id} cancelled — stock restored`,
                            actor.userId || null,
                        ]
                    );
                }
            }
        } else if (
            nextStatusLower !== "cancelled" &&
            prevStatusLower === "cancelled" &&
            Object.prototype.hasOwnProperty.call(body, "order_status")
        ) {
            setParts.push("cancelled_at = NULL");

            const [orderItems] = await connection.execute(
                "SELECT product_id, quantity FROM cst_order_items WHERE order_id = ? AND product_id IS NOT NULL",
                [Number(id)]
            );
            const branchId = updated.fulfillment_branch_id || existing.fulfillment_branch_id;
            for (const it of orderItems) {
                await connection.execute(
                    "UPDATE cst_product_stock SET quantity = GREATEST(0, CAST(quantity AS SIGNED) - ?) WHERE product_id = ? AND branch_id = ?",
                    [Number(it.quantity), it.product_id, branchId]
                );
            }
        }

        if (nextStatusLower === "delivered" && prevStatusLower !== "delivered") {
            setParts.push("delivered_at = CURRENT_TIMESTAMP");
        } else if (
            nextStatusLower !== "delivered" &&
            Object.prototype.hasOwnProperty.call(body, "order_status")
        ) {
            setParts.push("delivered_at = NULL");
        }

        values.push(Number(id));

        await connection.execute(
            `UPDATE cst_orders SET ${setParts.join(", ")} WHERE id = ?`,
            values
        );

        if (updated.order_status !== existing.order_status) {
            const actorType = body.actor_type || (actor.isPublic ? "PublicUser" : "Staff");
            const actorId = body.actor_id || actor.userId || null;
            const historyNotes = body.notes || `Order status updated to ${updated.order_status}`;
            try {
                await connection.execute(
                    `INSERT INTO cst_order_status_history (order_id, old_status, new_status, remarks, actor_type, actor_id, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
                    [Number(id), existing.order_status, updated.order_status, historyNotes, actorType, actorId]
                );
            } catch (histErr) {
                console.warn("Status history insert warning:", histErr.message);
            }
        }

        await connection.commit();

        return NextResponse.json({
            success: true,
            message: "Order updated successfully.",
            id: Number(id),
            order_status: updated.order_status,
            payment_status: updated.payment_status,
            grand_total: grandTotal,
        });
    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("PUT Order Error:", error);

        if (
            error.code === "ER_NO_REFERENCED_ROW_2" ||
            error.code === "ER_NO_REFERENCED_ROW"
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid academy, branch, or customer ID. Verify the related records.",
                },
                { status: 400 }
            );
        }

        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                { success: false, message: "Duplicate order number." },
                { status: 409 }
            );
        }

        return NextResponse.json(
            { success: false, message: "Failed to update order." },
            { status: 500 }
        );
    } finally {
        if (connection) {
            connection.release();
        }
    }
}

// DELETE: Delete an order
export async function DELETE(request, context) {
    const actor = await getShopActor(request);
    if (!actor || actor.isPlayer || actor.isCoach || actor.isPublic) {
        return NextResponse.json(
            { success: false, message: "Unauthorized. Admin authorization required to delete orders." },
            { status: 403 }
        );
    }

    let connection;

    try {
        await ensureEcommerceTables();
        const { id } = await context.params;

        if (!isPositiveId(id)) {
            return NextResponse.json(
                { success: false, message: "Invalid order ID." },
                { status: 400 }
            );
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [orders] = await connection.execute(
            "SELECT id, order_no, academy_id, fulfillment_branch_id FROM cst_orders WHERE id = ? FOR UPDATE",
            [Number(id)]
        );

        if (orders.length === 0) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: "Order not found." },
                { status: 404 }
            );
        }

        if (!verifyRecordAccess(actor.user, { academy_id: orders[0].academy_id, branch_id: orders[0].fulfillment_branch_id })) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Forbidden. Order belongs to another academy or branch." },
                { status: 403 }
            );
        }

        await connection.execute(
            "DELETE FROM cst_orders WHERE id = ?",
            [Number(id)]
        );

        await connection.commit();

        return NextResponse.json({
            success: true,
            message: "Order deleted successfully.",
            data: orders[0],
        });
    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("DELETE Order Error:", error);

        if (
            error.code === "ER_ROW_IS_REFERENCED_2" ||
            error.code === "ER_ROW_IS_REFERENCED"
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "This order cannot be deleted because related records exist.",
                },
                { status: 409 }
            );
        }

        return NextResponse.json(
            { success: false, message: "Failed to delete order." },
            { status: 500 }
        );
    } finally {
        if (connection) {
            connection.release();
        }
    }
}
