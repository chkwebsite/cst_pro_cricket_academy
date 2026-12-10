import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import crypto from "crypto";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

// GET: All orders with filters
export async function GET(request) {
    try {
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

        let sql = `
SELECT
    o.*,
    COALESCE(a.academy_name, ba.academy_name) AS academy_name,
    b.branch_name,
    COALESCE(o.estimated_delivery_date, DATE(DATE_ADD(o.created_at, INTERVAL (CASE WHEN o.fulfillment_type = 'Pickup' THEN 2 ELSE 12 END) DAY))) AS estimated_delivery_date,
    (SELECT COUNT(*) FROM cst_order_items oi WHERE oi.order_id = o.id) AS item_count,
    (SELECT GROUP_CONCAT(oi.product_name SEPARATOR ', ') FROM cst_order_items oi WHERE oi.order_id = o.id) AS item_summary
            FROM cst_orders o
            LEFT JOIN cst_academy a
                ON a.id = o.academy_id
            LEFT JOIN cst_branch b
                ON b.id = o.fulfillment_branch_id
            LEFT JOIN cst_academy ba
                ON ba.id = b.academy_id
            WHERE 1 = 1
    `;

        const values = [];

        const scopeMine =
            searchParams.get("scope") === "mine" || searchParams.get("my_orders") === "1";

        const authResult = await getAuthenticatedUser(request);
        const authUser = authResult?.user?.id ? authResult.user : (authResult?.id ? authResult : null);
        if (authUser) {
            if (authUser.isPlayer || authUser.isCoach || scopeMine) {
                sql += " AND (o.customer_user_id = ? OR LOWER(o.customer_email) = LOWER(?))";
                values.push(authUser.id, authUser.email || "");
            } else if (authUser.isSuperAdmin) {
                // Super Admin: full access, optional filters
                if (academy_id !== null && academy_id !== "" && academy_id !== undefined) {
                    sql += " AND (o.academy_id = ? OR b.academy_id = ?)";
                    values.push(academy_id, academy_id);
                }
                if (fulfillment_branch_id !== null && fulfillment_branch_id !== "" && fulfillment_branch_id !== undefined) {
                    sql += " AND o.fulfillment_branch_id = ?";
                    values.push(fulfillment_branch_id);
                }
            } else if (authUser.isAcademyAdmin) {
                sql += " AND (o.academy_id = ? OR b.academy_id = ?)";
                values.push(authUser.academy_id, authUser.academy_id);
                if (fulfillment_branch_id !== null && fulfillment_branch_id !== "" && fulfillment_branch_id !== undefined) {
                    sql += " AND o.fulfillment_branch_id = ?";
                    values.push(fulfillment_branch_id);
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

        // Enum filters
        if (fulfillment_type) {
            sql += " AND o.fulfillment_type = ?";
            values.push(fulfillment_type);
        }

        if (order_status) {
            sql += " AND o.order_status = ?";
            values.push(order_status);
        }

        if (payment_status) {
            sql += " AND o.payment_status = ?";
            values.push(payment_status);
        }

        if (payment_method) {
            sql += " AND o.payment_method = ?";
            values.push(payment_method);
        }

        // Order number
        if (order_no) {
            sql += " AND o.order_no LIKE ?";
            values.push(`%${order_no}%`);
        }

        // Search order number, customer name, phone and email
        if (search) {
            if (authUser) {
                sql += `
AND(
    o.order_no LIKE ?
    OR o.customer_name LIKE ?
    OR o.customer_phone LIKE ?
    OR o.customer_email LIKE ?
)
    `;

                const keyword = `%${search.trim()}%`;

                values.push(keyword, keyword, keyword, keyword);
            } else {
                // Prevent wildcard PII enumeration for unauthenticated callers
                const exact = search.trim();
                sql += `
AND(
    o.order_no = ?
    OR o.customer_phone = ?
    OR LOWER(o.customer_email) = LOWER(?)
)
    `;
                values.push(exact, exact, exact);
            }
        }

        // Date filters
        if (start_date) {
            sql += " AND o.created_at >= ?";
            values.push(`${start_date} 00:00:00`);
        }

        if (end_date) {
            sql += " AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY)";
            values.push(end_date);
        }

        // Grand total filters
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
        const authResult = await getAuthenticatedUser(request);
        const authUser = authResult?.user?.id ? authResult.user : (authResult?.id ? authResult : null);
        const body = await request.json();

        let {
            academy_id = null,
            customer_user_id = null,
            public_user_id = null,
            fulfillment_branch_id,
            fulfillment_type = "Delivery",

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

            payment_method = "COD",
            payment_status = "Pending",
            order_status = "Processing",
            notes = null,
            estimated_delivery_date = null,
        } = body;

        // When order is created and order number generated, default status to Processing
        if (!body.order_status || body.order_status === "Pending") {
            order_status = "Processing";
        }

        if (authUser) {
            if (authUser.isPlayer) {
                customer_user_id = authUser.id;
                public_user_id = null;
            } else if (!fulfillment_branch_id && Number(authUser.role_id) === 3 && authUser.branch_id) {
                fulfillment_branch_id = authUser.branch_id;
            }
        }

        // Exactly one customer ID is required
        const customerId = customer_user_id === "" ? null : customer_user_id;
        const publicId = public_user_id === "" ? null : public_user_id;

        if (
            (customerId === null || customerId === undefined) ===
            (publicId === null || publicId === undefined)
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Provide either customer_user_id or public_user_id, not both.",
                },
                { status: 400 }
            );
        }

        // Required fields
        if (
            !fulfillment_branch_id ||
            !customer_name?.trim() ||
            !customer_phone?.trim()
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "fulfillment_branch_id, customer_name and customer_phone are required.",
                },
                { status: 400 }
            );
        }

        if (!["Delivery", "Pickup"].includes(fulfillment_type)) {
            return NextResponse.json(
                { success: false, message: "Invalid fulfillment_type." },
                { status: 400 }
            );
        }

        if (
            fulfillment_type === "Delivery" &&
            !delivery_address?.trim()
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "delivery_address is required for Delivery orders.",
                },
                { status: 400 }
            );
        }

        const validPaymentMethods = [
            "Cash",
            "UPI",
            "Card",
            "Bank Transfer",
            "COD",
        ];

        const validPaymentStatuses = [
            "Pending",
            "Partial",
            "Paid",
            "Failed",
            "Refunded",
        ];

        const validOrderStatuses = [
            "Pending",
            "Confirmed",
            "Processing",
            "Ready",
            "Dispatched",
            "Delivered",
            "Cancelled",
            "Returned",
        ];

        if (!validPaymentMethods.includes(payment_method)) {
            return NextResponse.json(
                { success: false, message: "Invalid payment_method." },
                { status: 400 }
            );
        }

        if (!validPaymentStatuses.includes(payment_status)) {
            return NextResponse.json(
                { success: false, message: "Invalid payment_status." },
                { status: 400 }
            );
        }

        if (!validOrderStatuses.includes(order_status)) {
            return NextResponse.json(
                { success: false, message: "Invalid order_status." },
                { status: 400 }
            );
        }

        // Validate amounts
        const amounts = {
            subtotal: Number(subtotal),
            tax_amount: Number(tax_amount),
            delivery_charge: Number(delivery_charge),
            discount_amount: Number(discount_amount),
        };

        for (const [key, amount] of Object.entries(amounts)) {
            if (!Number.isFinite(amount) || amount < 0) {
                return NextResponse.json(
                    {
                        success: false,
                        message: `${key} must be a valid non - negative number.`,
                    },
                    { status: 400 }
                );
            }
        }

        if (amounts.discount_amount > amounts.subtotal + amounts.tax_amount + amounts.delivery_charge) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Discount cannot exceed the order amount.",
                },
                { status: 400 }
            );
        }

        // Calculate total on the server
        const grand_total = Number(
            (
                amounts.subtotal +
                amounts.tax_amount +
                amounts.delivery_charge -
                amounts.discount_amount
            ).toFixed(2)
        );

        // Generate order number if not supplied
        const order_no =
            body.order_no?.trim() ||
            `ORD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

        connection = await db.getConnection();
        await connection.beginTransaction();

        let resolvedAcademyId = academy_id || null;
        if (fulfillment_branch_id) {
            const [bRows] = await connection.execute(
                "SELECT academy_id FROM cst_branch WHERE id = ? LIMIT 1",
                [fulfillment_branch_id]
            );
            if (bRows.length > 0 && bRows[0].academy_id) {
                resolvedAcademyId = bRows[0].academy_id;
            } else {
                resolvedAcademyId = resolvedAcademyId || 1;
            }
        }

        // Calculate estimated delivery date: Branch Pickup = +2 days, Home Delivery = +12 days
        let effectiveDeliveryDate = estimated_delivery_date;
        if (!effectiveDeliveryDate) {
            const addDays = fulfillment_type === "Pickup" ? 2 : 12;
            const targetDate = new Date();
            targetDate.setDate(targetDate.getDate() + addDays);
            const yyyy = targetDate.getFullYear();
            const mm = String(targetDate.getMonth() + 1).padStart(2, "0");
            const dd = String(targetDate.getDate()).padStart(2, "0");
            effectiveDeliveryDate = `${yyyy}-${mm}-${dd}`;
        }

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
        notes,
        estimated_delivery_date
    ) VALUES(
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
        `,
            [
                order_no,
                resolvedAcademyId,
                customerId ?? null,
                publicId ?? null,
                fulfillment_branch_id,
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
                notes || null,
                effectiveDeliveryDate,
            ]
        );

        await connection.commit();

        return NextResponse.json(
            {
                success: true,
                message: "Order created successfully",
                id: result.insertId,
                order_no,
                grand_total,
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