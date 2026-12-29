import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getShopActor } from "@/app/components/lib/shop-auth";

function validateOwner(public_user_id, customer_user_id) {
    const hasPublicUser =
        public_user_id !== null && public_user_id !== undefined &&
        public_user_id !== "";

    const hasCustomerUser =
        customer_user_id !== null && customer_user_id !== undefined &&
        customer_user_id !== "";

    if (hasPublicUser === hasCustomerUser) {
        return "Provide either public_user_id or customer_user_id, not both.";
    }

    const id = hasPublicUser ? public_user_id : customer_user_id;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
        return "Owner ID must be a positive integer.";
    }

    return null;
}

// GET: All carts with filters (supports ?mine=1 to get or create actor's cart)
export async function GET(request) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        const { searchParams } = new URL(request.url);
        const mine = searchParams.get("mine") === "1" || searchParams.get("ensure") === "1";

        if (mine) {
            if (!actor) {
                return NextResponse.json(
                    { success: false, message: "Authentication required for personal cart." },
                    { status: 401 }
                );
            }

            const ownerCondition = actor.isPublic
                ? "public_user_id = ? AND customer_user_id IS NULL"
                : "customer_user_id = ? AND public_user_id IS NULL";
            let [existing] = await db.execute(
                `SELECT * FROM cst_cart WHERE ${ownerCondition} ORDER BY id DESC LIMIT 1`,
                [actor.userId]
            );

            if (existing.length === 0) {
                const publicId = actor.isPublic ? actor.userId : null;
                const customerId = actor.isPublic ? null : actor.userId;
                const [ins] = await db.execute(
                    "INSERT INTO cst_cart (public_user_id, customer_user_id) VALUES (?, ?)",
                    [publicId, customerId]
                );
                [existing] = await db.execute("SELECT * FROM cst_cart WHERE id = ?", [ins.insertId]);
            }

            return NextResponse.json({
                success: true,
                count: existing.length,
                data: existing,
                cart: existing[0],
            });
        }

        const conditions = [];
        const values = [];

        if (actor && !actor.isSuperAdmin) {
            if (actor.isPublic) {
                conditions.push("c.public_user_id = ?");
                values.push(actor.userId);
            } else if (!actor.isAcademyAdmin && !actor.isBranchAdmin) {
                conditions.push("c.customer_user_id = ?");
                values.push(actor.userId);
            }
        }

        const id = searchParams.get("id");
        const public_user_id = searchParams.get("public_user_id");
        const customer_user_id = searchParams.get("customer_user_id");
        const start_date = searchParams.get("start_date");
        const end_date = searchParams.get("end_date");

        if (id) {
            if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
                return NextResponse.json(
                    { success: false, message: "Invalid cart id" },
                    { status: 400 }
                );
            }

            conditions.push("c.id = ?");
            values.push(Number(id));
        }

        if (public_user_id) {
            if (
                !Number.isInteger(Number(public_user_id)) ||
                Number(public_user_id) <= 0
            ) {
                return NextResponse.json(
                    { success: false, message: "Invalid public_user_id" },
                    { status: 400 }
                );
            }

            conditions.push("c.public_user_id = ?");
            values.push(Number(public_user_id));
        }

        if (customer_user_id) {
            if (
                !Number.isInteger(Number(customer_user_id)) ||
                Number(customer_user_id) <= 0
            ) {
                return NextResponse.json(
                    { success: false, message: "Invalid customer_user_id" },
                    { status: 400 }
                );
            }

            conditions.push("c.customer_user_id = ?");
            values.push(Number(customer_user_id));
        }

        if (start_date) {
            conditions.push("c.created_at >= ?");
            values.push(`${start_date} 00:00:00`);
        }

        if (end_date) {
            conditions.push("c.created_at <= ?");
            values.push(`${end_date} 23:59:59`);
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        const [rows] = await db.execute(
            `SELECT
                c.*,
                pu.name AS public_user_name,
                pu.email AS public_user_email,
                CONCAT(cu.first_name, ' ', COALESCE(cu.last_name, '')) AS customer_user_name,
                cu.email AS customer_user_email
             FROM cst_cart c
             LEFT JOIN cst_public_users pu
                ON pu.id = c.public_user_id
             LEFT JOIN cst_users cu
                ON cu.id = c.customer_user_id
             ${where}
             ORDER BY c.id DESC`,
            values
        );

        return NextResponse.json({
            success: true,
            count: rows.length,
            data: rows,
        });
    } catch (error) {
        console.error("Get carts error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to fetch carts" },
            { status: 500 }
        );
    }
}

// POST: Create (or return existing) cart
export async function POST(request) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        const body = await request.json().catch(() => ({}));

        let public_user_id =
            body.public_user_id === "" || body.public_user_id === undefined
                ? null
                : body.public_user_id;

        let customer_user_id =
            body.customer_user_id === "" || body.customer_user_id === undefined
                ? null
                : body.customer_user_id;

        if (actor && (!actor.isSuperAdmin || (!public_user_id && !customer_user_id))) {
            if (actor.isPublic) {
                public_user_id = actor.userId;
                customer_user_id = null;
            } else {
                customer_user_id = actor.userId;
                public_user_id = null;
            }
        }

        const validationError = validateOwner(public_user_id, customer_user_id);

        if (validationError) {
            return NextResponse.json(
                { success: false, message: validationError },
                { status: 400 }
            );
        }

        const publicId = public_user_id === null ? null : Number(public_user_id);
        const customerId = customer_user_id === null ? null : Number(customer_user_id);

        const [existing] = await db.execute(
            customerId
                ? "SELECT * FROM cst_cart WHERE customer_user_id = ? ORDER BY id DESC LIMIT 1"
                : "SELECT * FROM cst_cart WHERE public_user_id = ? ORDER BY id DESC LIMIT 1",
            [customerId || publicId]
        );

        if (existing.length > 0) {
            return NextResponse.json(
                {
                    success: true,
                    message: "Cart retrieved successfully",
                    data: existing[0],
                },
                { status: 200 }
            );
        }

        const [result] = await db.execute(
            `INSERT INTO cst_cart (public_user_id, customer_user_id) VALUES (?, ?)`,
            [publicId, customerId]
        );

        const [rows] = await db.execute(
            "SELECT * FROM cst_cart WHERE id = ?",
            [result.insertId]
        );

        return NextResponse.json(
            {
                success: true,
                message: "Cart created successfully",
                data: rows[0],
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Create cart error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message: "A cart already exists for this user.",
                },
                { status: 409 }
            );
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return NextResponse.json(
                {
                    success: false,
                    message: "The specified user does not exist.",
                },
                { status: 400 }
            );
        }

        return NextResponse.json(
            { success: false, message: "Failed to create cart" },
            { status: 500 }
        );
    }
}
