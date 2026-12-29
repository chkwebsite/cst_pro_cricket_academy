import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { verifyRecordAccess } from "@/app/components/lib/tenant-isolation";
import { notifyOrderPayment } from "@/app/components/lib/email";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getShopActor } from "@/app/components/lib/shop-auth";

const PAYMENT_METHODS = [
    "PAY_AT_BRANCH",
    "UPI_QR",
    "Cash",
    "UPI",
    "Card",
    "Bank Transfer",
    "COD",
];

const PAYMENT_STATUSES = [
    "PENDING",
    "PENDING_VERIFICATION",
    "PAID",
    "REJECTED",
    "Pending",
    "Success",
    "Failed",
    "Refunded",
];

function validId(value) {
    return Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function validAmount(value) {
    return (
        value !== null &&
        value !== "" &&
        /^\d+(\.\d{1,2})?$/.test(String(value)) &&
        Number.isFinite(Number(value)) &&
        Number(value) >= 0
    );
}


// GET: All order payments with filters
export async function GET(request) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        if (!actor) {
            return NextResponse.json(
                { success: false, message: "Unauthorized. Authentication required." },
                { status: 401 }
            );
        }
        const authUser = actor.user;
        const { searchParams } = new URL(request.url);

        const order_id = searchParams.get("order_id");
        const payment_method = searchParams.get("payment_method");
        const payment_status = searchParams.get("payment_status");
        const payment_provider = searchParams.get("payment_provider");
        const transaction_no = searchParams.get("transaction_no");
        const gateway_order_id = searchParams.get("gateway_order_id");
        const gateway_transaction_id = searchParams.get("gateway_transaction_id");
        const search = searchParams.get("search");

        const min_amount = searchParams.get("min_amount");
        const max_amount = searchParams.get("max_amount");
        const start_date = searchParams.get("start_date");
        const end_date = searchParams.get("end_date");

        let sql = `
SELECT
    op.*,
    COALESCE(op.payment_date, op.created_at) AS payment_date,
    COALESCE(op.utr_number, o.transaction_reference, op.transaction_no) AS utr_number,
    o.order_no,
    o.fulfillment_branch_id,
    b.branch_name,
    o.customer_name,
    o.customer_phone,
    o.order_status,
    o.payment_status AS order_payment_status,
    o.rejection_reason AS order_rejection_reason,
    o.payment_verified_at,
    COALESCE(ac.academy_name, ba.academy_name, 'CST Academy') AS academy_name
FROM cst_order_payments op
INNER JOIN cst_orders o
    ON o.id = op.order_id
LEFT JOIN cst_academy ac
    ON ac.id = o.academy_id
LEFT JOIN cst_branch b
    ON b.id = o.fulfillment_branch_id
LEFT JOIN cst_academy ba
    ON ba.id = b.academy_id
WHERE 1 = 1
    `;

        const values = [];

        if (actor) {
            if (actor.isPublic) {
                sql += " AND (o.public_user_id = ? OR LOWER(COALESCE(o.customer_email, '')) = LOWER(?))";
                values.push(actor.userId, actor.user?.email || "");
            } else if (actor.isPlayer || actor.isCoach) {
                sql += " AND (o.customer_user_id = ? OR LOWER(COALESCE(o.customer_email, '')) = LOWER(?))";
                values.push(actor.userId, actor.user?.email || "");
            } else if (actor.isSuperAdmin) {
                const academy_id = searchParams.get("academy_id");
                const branch_id = searchParams.get("branch_id") || searchParams.get("fulfillment_branch_id");
                if (academy_id) {
                    sql += " AND (o.academy_id = ? OR b.academy_id = ?)";
                    values.push(Number(academy_id), Number(academy_id));
                }
                if (branch_id) {
                    sql += " AND o.fulfillment_branch_id = ?";
                    values.push(Number(branch_id));
                }
            } else if (authUser.isAcademyAdmin) {
                sql += " AND (o.academy_id = ? OR b.academy_id = ?)";
                values.push(authUser.academy_id, authUser.academy_id);
                const branch_id = searchParams.get("branch_id") || searchParams.get("fulfillment_branch_id");
                if (branch_id) {
                    sql += " AND o.fulfillment_branch_id = ?";
                    values.push(Number(branch_id));
                }
            } else if (authUser.isBranchAdmin && authUser.branch_id) {
                sql += ` AND (
                    o.fulfillment_branch_id = ?
                    OR o.customer_user_id = ?
                    OR o.customer_user_id IN (SELECT id FROM cst_users WHERE branch_id = ? AND is_deleted = 0)
                    OR LOWER(COALESCE(o.customer_email, '')) IN (
                        SELECT LOWER(email) FROM cst_users
                        WHERE branch_id = ? AND is_deleted = 0 AND email IS NOT NULL AND email != ''
                    )
                )`;
                values.push(authUser.branch_id, authUser.id, authUser.branch_id, authUser.branch_id);
            } else {
                if (authUser.accessibleBranchIds && authUser.accessibleBranchIds.length > 0) {
                    const placeholders = authUser.accessibleBranchIds.map(() => "?").join(", ");
                    sql += ` AND o.fulfillment_branch_id IN (${placeholders})`;
                    values.push(...authUser.accessibleBranchIds);
                } else if (authUser.branch_id) {
                    sql += " AND o.fulfillment_branch_id = ?";
                    values.push(authUser.branch_id);
                } else if (authUser.academy_id) {
                    sql += " AND (o.academy_id = ? OR b.academy_id = ?)";
                    values.push(authUser.academy_id, authUser.academy_id);
                }
            }
        }

        if (order_id !== null) {
            if (!validId(order_id)) {
                return NextResponse.json(
                    { success: false, message: "Invalid order_id." },
                    { status: 400 }
                );
            }

            sql += " AND op.order_id = ?";
            values.push(Number(order_id));
        }

        if (payment_method) {
            if (!PAYMENT_METHODS.includes(payment_method)) {
                return NextResponse.json(
                    { success: false, message: "Invalid payment_method." },
                    { status: 400 }
                );
            }

            sql += " AND op.payment_method = ?";
            values.push(payment_method);
        }

        if (payment_status) {
            if (!PAYMENT_STATUSES.includes(payment_status)) {
                return NextResponse.json(
                    { success: false, message: "Invalid payment_status." },
                    { status: 400 }
                );
            }

            sql += " AND op.payment_status = ?";
            values.push(payment_status);
        }

        if (payment_provider) {
            sql += " AND op.payment_provider LIKE ?";
            values.push(`%${payment_provider.trim()}%`);
        }

        if (transaction_no) {
            sql += " AND op.transaction_no LIKE ?";
            values.push(`%${transaction_no.trim()}%`);
        }

        if (gateway_order_id) {
            sql += " AND op.gateway_order_id LIKE ?";
            values.push(`%${gateway_order_id.trim()}%`);
        }

        if (gateway_transaction_id) {
            sql += " AND op.gateway_transaction_id LIKE ?";
            values.push(`%${gateway_transaction_id.trim()}%`);
        }

        if (search) {
            sql += `
AND(
    o.order_no LIKE ?
    OR o.customer_name LIKE ?
    OR o.customer_phone LIKE ?
    OR op.transaction_no LIKE ?
    OR op.gateway_transaction_id LIKE ?
                )
    `;

            const keyword = `%${search.trim()}%`;
            values.push(keyword, keyword, keyword, keyword, keyword);
        }

        if (min_amount !== null && min_amount !== "") {
            if (!validAmount(min_amount)) {
                return NextResponse.json(
                    { success: false, message: "Invalid min_amount." },
                    { status: 400 }
                );
            }

            sql += " AND op.amount >= ?";
            values.push(Number(min_amount));
        }

        if (max_amount !== null && max_amount !== "") {
            if (!validAmount(max_amount)) {
                return NextResponse.json(
                    { success: false, message: "Invalid max_amount." },
                    { status: 400 }
                );
            }

            sql += " AND op.amount <= ?";
            values.push(Number(max_amount));
        }

        if (start_date) {
            sql += " AND op.created_at >= ?";
            values.push(`${ start_date } 00:00:00`);
        }

        if (end_date) {
            sql += " AND op.created_at < DATE_ADD(?, INTERVAL 1 DAY)";
            values.push(end_date);
        }

        sql += " ORDER BY op.id DESC";

        const [payments] = await db.execute(sql, values);

        return NextResponse.json({
            success: true,
            total: payments.length,
            data: payments,
        });
    } catch (error) {
        console.error("GET Order Payments Error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to fetch order payments." },
            { status: 500 }
        );
    }
}


// POST: Create a payment record
export async function POST(request) {
    await ensureEcommerceTables();
    const actor = await getShopActor(request);
    if (!actor) {
        return NextResponse.json(
            { success: false, message: "Unauthorized. Authentication required." },
            { status: 401 }
        );
    }
    const authUser = actor.user;

    if (actor.isPlayer || actor.isCoach || actor.isPublic) {
        return NextResponse.json(
            { success: false, message: "Forbidden. Customers cannot manually record order payments." },
            { status: 403 }
        );
    }

    let connection;

    try {
        const body = await request.json();

        const {
            order_id,
            amount,
            payment_method,
            payment_provider = null,
            gateway_order_id = null,
            gateway_transaction_id = null,
            transaction_no = null,
            utr_number = null,
            payment_status = "PENDING",
            payment_date = null,
            notes = null,
        } = body;

        if (!validId(order_id)) {
            return NextResponse.json(
                { success: false, message: "Valid order_id is required." },
                { status: 400 }
            );
        }

        if (!validAmount(amount) || Number(amount) <= 0) {
            return NextResponse.json(
                { success: false, message: "amount must be greater than zero." },
                { status: 400 }
            );
        }

        if (!PAYMENT_METHODS.includes(payment_method)) {
            return NextResponse.json(
                { success: false, message: "Invalid payment_method." },
                { status: 400 }
            );
        }

        if (!PAYMENT_STATUSES.includes(payment_status)) {
            return NextResponse.json(
                { success: false, message: "Invalid payment_status." },
                { status: 400 }
            );
        }

        if (
            payment_date !== null &&
            payment_date !== "" &&
            Number.isNaN(Date.parse(payment_date))
        ) {
            return NextResponse.json(
                { success: false, message: "Invalid payment_date." },
                { status: 400 }
            );
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [orders] = await connection.execute(
            "SELECT id, grand_total, academy_id, fulfillment_branch_id, customer_user_id FROM cst_orders WHERE id = ? FOR UPDATE",
            [Number(order_id)]
        );

        if (orders.length === 0) {
            await connection.rollback();

            return NextResponse.json(
                { success: false, message: "Order not found." },
                { status: 404 }
            );
        }

        if (authUser) {
            if (authUser.isPlayer) {
                if (Number(orders[0].customer_user_id) !== Number(authUser.id)) {
                    await connection.rollback();
                    return NextResponse.json(
                        { success: false, message: "Forbidden. You can only make payments for your own orders." },
                        { status: 403 }
                    );
                }
            } else if (!verifyRecordAccess(authUser, { academy_id: orders[0].academy_id, branch_id: orders[0].fulfillment_branch_id })) {
                await connection.rollback();
                return NextResponse.json(
                    { success: false, message: "Forbidden. Order belongs to another academy or branch." },
                    { status: 403 }
                );
            }
        }

        // Do not accept a second successful payment beyond the order balance.
        if (payment_status === "Success" || payment_status === "PAID") {
            const [paidRows] = await connection.execute(
                `
                SELECT COALESCE(SUM(amount), 0) AS paid_amount
                FROM cst_order_payments
                WHERE order_id = ?
    AND payment_status IN ('Success', 'PAID', 'Paid')
        `,
                [Number(order_id)]
            );

            const alreadyPaid = Number(paidRows[0].paid_amount);
            const grandTotal = Number(orders[0].grand_total);

            if (alreadyPaid + Number(amount) > grandTotal + 0.001) {
                await connection.rollback();

                return NextResponse.json(
                    {
                        success: false,
                        message: "Payment amount exceeds the remaining order balance.",
                        remaining_amount: Number(
                            Math.max(0, grandTotal - alreadyPaid).toFixed(2)
                        ),
                    },
                    { status: 400 }
                );
            }
        }

        const effectivePaymentDate = payment_date && !Number.isNaN(Date.parse(payment_date))
            ? new Date(payment_date).toISOString().slice(0, 19).replace("T", " ")
            : new Date().toISOString().slice(0, 19).replace("T", " ");

        const effectiveUtr = utr_number || transaction_no || null;

        const [result] = await connection.execute(
            `
            INSERT INTO cst_order_payments(
            order_id,
            amount,
            payment_method,
            payment_provider,
            gateway_order_id,
            gateway_transaction_id,
            transaction_no,
            utr_number,
            payment_status,
            payment_date,
            notes
        ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                Number(order_id),
                Number(amount),
                payment_method,
                payment_provider || null,
                gateway_order_id || null,
                gateway_transaction_id || null,
                transaction_no || effectiveUtr,
                effectiveUtr,
                payment_status,
                effectivePaymentDate,
                notes || null,
            ]
        );

        // Recalculate parent order payment status.
        const [summary] = await connection.execute(
            `
SELECT
COALESCE(SUM(
    CASE WHEN payment_status IN ('Success', 'PAID', 'Paid')
                    THEN amount ELSE 0 END
), 0) AS paid_amount,
    COALESCE(SUM(
        CASE WHEN payment_status = 'Refunded'
                    THEN amount ELSE 0 END
    ), 0) AS refunded_amount,
        SUM(payment_status = 'PENDING_VERIFICATION') AS verification_count,
        SUM(payment_status = 'REJECTED') AS rejected_count,
        SUM(payment_status = 'Failed') AS failed_count
            FROM cst_order_payments
            WHERE order_id = ?
    `,
            [Number(order_id)]
        );

        const paidAmount = Number(summary[0].paid_amount);
        const refundedAmount = Number(summary[0].refunded_amount);
        const grandTotal = Number(orders[0].grand_total);

        let orderPaymentStatus = "PENDING";

        if (paidAmount > 0 && paidAmount >= grandTotal) {
            orderPaymentStatus = "PAID";
        } else if (paidAmount > 0) {
            orderPaymentStatus = "Partial";
        } else if (refundedAmount > 0) {
            orderPaymentStatus = "Refunded";
        } else if (Number(summary[0].verification_count) > 0) {
            orderPaymentStatus = "PENDING_VERIFICATION";
        } else if (Number(summary[0].rejected_count) > 0) {
            orderPaymentStatus = "REJECTED";
        } else if (Number(summary[0].failed_count) > 0) {
            orderPaymentStatus = "Failed";
        }

        await connection.execute(
            "UPDATE cst_orders SET payment_status = ? WHERE id = ?",
            [orderPaymentStatus, Number(order_id)]
        );

        await connection.commit();

        let emailNotification = null;
        if (payment_status === "Success" || payment_status === "PAID" || payment_status === "Paid") {
            emailNotification = await notifyOrderPayment({
                orderId: Number(order_id),
                orderPaymentId: result.insertId,
                amount: Number(amount),
                paymentMethod: payment_method,
                transactionNo: transaction_no || gateway_transaction_id || null,
                paymentDate: effectivePaymentDate || new Date(),
                actorUserId: Number(authUser.id),
            });
        }

        return NextResponse.json(
            {
                success: true,
                message: "Payment record created successfully.",
                id: result.insertId,
                order_payment_status: orderPaymentStatus,
                email_notification: emailNotification,
            },
            { status: 201 }
        );
    } catch (error) {
        if (connection) await connection.rollback();

        console.error("POST Order Payment Error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message: "This gateway_transaction_id already exists.",
                },
                { status: 409 }
            );
        }

        if (
            error.code === "ER_NO_REFERENCED_ROW_2" ||
            error.code === "ER_NO_REFERENCED_ROW"
        ) {
            return NextResponse.json(
                { success: false, message: "Invalid order_id." },
                { status: 400 }
            );
        }

        return NextResponse.json(
            { success: false, message: "Failed to create payment." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
