import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getShopActor } from "@/app/components/lib/shop-auth";

async function resolveActorCartId(actor) {
    if (!actor) return null;
    const ownerCondition = actor.isPublic
        ? "public_user_id = ? AND customer_user_id IS NULL"
        : "customer_user_id = ? AND public_user_id IS NULL";
    const [existing] = await db.execute(
        `SELECT id FROM cst_cart WHERE ${ownerCondition} ORDER BY id DESC LIMIT 1`,
        [actor.userId]
    );
    if (existing.length > 0) return existing[0].id;

    const publicId = actor.isPublic ? actor.userId : null;
    const customerId = actor.isPublic ? null : actor.userId;
    const [ins] = await db.execute(
        "INSERT INTO cst_cart (public_user_id, customer_user_id) VALUES (?, ?)",
        [publicId, customerId]
    );
    return ins.insertId;
}

// GET: All cart items with filters (always strictly user-scoped unless Super Admin requests ?scope=all)
export async function GET(request) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        const { searchParams } = new URL(request.url);

        const conditions = [];
        const values = [];
        const allowAdminAll = actor?.isSuperAdmin && searchParams.get("scope") === "all";

        if (actor && !allowAdminAll) {
            if (actor.isPublic) {
                conditions.push("c.public_user_id = ? AND c.customer_user_id IS NULL");
                values.push(actor.userId);
            } else {
                conditions.push("c.customer_user_id = ? AND c.public_user_id IS NULL");
                values.push(actor.userId);
            }
        }

        const filters = [
            ["id", "ci.id"],
            ["cart_id", "ci.cart_id"],
            ["product_id", "ci.product_id"],
            ["quantity", "ci.quantity"],
        ];

        for (const [key, column] of filters) {
            const value = searchParams.get(key);

            if (value !== null && value.trim() !== "") {
                const number = Number(value);

                if (!Number.isInteger(number) || number <= 0) {
                    return NextResponse.json(
                        {
                            success: false,
                            message: `Invalid ${key}`,
                        },
                        { status: 400 }
                    );
                }

                conditions.push(`${column} = ?`);
                values.push(number);
            }
        }

        const min_quantity = searchParams.get("min_quantity");
        const max_quantity = searchParams.get("max_quantity");
        const start_date = searchParams.get("start_date");
        const end_date = searchParams.get("end_date");
        const search = searchParams.get("search")?.trim();

        if (min_quantity !== null && min_quantity !== "") {
            const min = Number(min_quantity);
            if (!Number.isInteger(min) || min < 1) {
                return NextResponse.json({ success: false, message: "Invalid min_quantity" }, { status: 400 });
            }
            conditions.push("ci.quantity >= ?");
            values.push(min);
        }

        if (max_quantity !== null && max_quantity !== "") {
            const max = Number(max_quantity);
            if (!Number.isInteger(max) || max < 1) {
                return NextResponse.json({ success: false, message: "Invalid max_quantity" }, { status: 400 });
            }
            conditions.push("ci.quantity <= ?");
            values.push(max);
        }

        if (min_quantity && max_quantity && Number(min_quantity) > Number(max_quantity)) {
            return NextResponse.json(
                { success: false, message: "min_quantity cannot exceed max_quantity" },
                { status: 400 }
            );
        }

        if (start_date) {
            conditions.push("ci.created_at >= ?");
            values.push(`${start_date} 00:00:00`);
        }

        if (end_date) {
            conditions.push("ci.created_at <= ?");
            values.push(`${end_date} 23:59:59`);
        }

        if (search) {
            conditions.push(`(
                p.product_name LIKE ?
                OR p.product_code LIKE ?
                OR CAST(ci.product_id AS CHAR) LIKE ?
                OR CAST(ci.cart_id AS CHAR) LIKE ?
            )`);
            const term = `%${search}%`;
            values.push(term, term, term, term);
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        const [rows] = await db.execute(
            `SELECT
                ci.*,
                p.product_name,
                p.product_code,
                p.slug AS product_slug,
                p.price,
                p.sale_price,
                p.tax_percent,
                p.available_sizes,
                p.available_colors,
                GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) AS total_stock,
                (SELECT pi.image_path FROM cst_product_images pi WHERE pi.product_id = p.id AND pi.status = 1 AND pi.is_primary = 1 LIMIT 1) AS image_path
             FROM cst_cart_items ci
             JOIN cst_cart c ON c.id = ci.cart_id
             LEFT JOIN cst_products p
                ON p.id = ci.product_id
             ${where}
             ORDER BY ci.id DESC`,
            values
        );

        return NextResponse.json({
            success: true,
            count: rows.length,
            data: rows,
        });
    } catch (error) {
        console.error("Get cart items error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch cart items",
            },
            { status: 500 }
        );
    }
}

// POST: Add product to cart (auto-resolves actor cart if omitted, increments quantity if matching item/variant exists)
export async function POST(request) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        const body = await request.json();

        let cart_id = body.cart_id ? Number(body.cart_id) : null;
        if (!cart_id && actor) {
            cart_id = await resolveActorCartId(actor);
        }

        const product_id = Number(body.product_id);
        const quantity = body.quantity === undefined ? 1 : Number(body.quantity);
        const selected_size = body.selected_size ? String(body.selected_size).trim() : null;
        const selected_variant = body.selected_variant ? String(body.selected_variant).trim() : null;

        if (!Number.isInteger(cart_id) || cart_id <= 0) {
            return NextResponse.json(
                { success: false, message: "Valid cart_id or authenticated session is required" },
                { status: 400 }
            );
        }

        if (actor && !actor.isSuperAdmin) {
            const [userCart] = await db.execute(
                "SELECT customer_user_id, public_user_id FROM cst_cart WHERE id = ? LIMIT 1",
                [cart_id]
            );
            const owns =
                userCart.length > 0 &&
                (actor.isPublic
                    ? Number(userCart[0].public_user_id) === Number(actor.userId)
                    : Number(userCart[0].customer_user_id) === Number(actor.userId));
            if (!owns) {
                return NextResponse.json(
                    { success: false, message: "Forbidden: You cannot modify another user's cart." },
                    { status: 403 }
                );
            }
        }

        if (!Number.isInteger(product_id) || product_id <= 0) {
            return NextResponse.json(
                { success: false, message: "Valid product_id is required" },
                { status: 400 }
            );
        }

        if (!Number.isInteger(quantity) || quantity <= 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Quantity must be a positive integer",
                },
                { status: 400 }
            );
        }

        const [prodRows] = await db.execute(
            `SELECT
                id,
                product_name,
                GREATEST(0, COALESCE(stock_quantity, 0) - COALESCE(reserved_quantity, 0)) AS available_stock
             FROM cst_products
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [product_id]
        );
        if (prodRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Product not found." },
                { status: 404 }
            );
        }
        const availableStock = Math.max(0, Number(prodRows[0].available_stock || 0));
        if (availableStock <= 0) {
            return NextResponse.json(
                {
                    success: false,
                    available_stock: 0,
                    message: `"${prodRows[0].product_name}" is currently out of stock.`,
                },
                { status: 400 }
            );
        }

        const [existingItems] = await db.execute(
            `SELECT id, quantity
             FROM cst_cart_items
             WHERE cart_id = ?
               AND product_id = ?
               AND COALESCE(selected_size, '') = ?
               AND COALESCE(selected_variant, '') = ?
             LIMIT 1`,
            [cart_id, product_id, selected_size || "", selected_variant || ""]
        );

        const [cartSumRows] = await db.execute(
            `SELECT COALESCE(SUM(quantity), 0) AS total_in_cart
             FROM cst_cart_items
             WHERE cart_id = ? AND product_id = ?`,
            [cart_id, product_id]
        );
        const currentTotalInCart = Number(cartSumRows[0]?.total_in_cart || 0);

        let targetItemId = null;

        if (existingItems.length > 0) {
            if (body.mode === "strict") {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Product already exists in this cart. Update its quantity instead.",
                        data: existingItems[0],
                    },
                    { status: 409 }
                );
            }
            if (currentTotalInCart + quantity > availableStock) {
                const remaining = Math.max(0, availableStock - currentTotalInCart);
                return NextResponse.json(
                    {
                        success: false,
                        available_stock: availableStock,
                        in_cart_quantity: currentTotalInCart,
                        message:
                            remaining > 0
                                ? `Only ${availableStock} unit(s) available in stock for "${prodRows[0].product_name}" (${currentTotalInCart} already in cart). You can add up to ${remaining} more.`
                                : `Maximum available stock (${availableStock} unit(s)) for "${prodRows[0].product_name}" is already in your cart.`,
                    },
                    { status: 400 }
                );
            }
            const nextQty = Number(existingItems[0].quantity) + quantity;
            await db.execute(
                "UPDATE cst_cart_items SET quantity = ? WHERE id = ?",
                [nextQty, existingItems[0].id]
            );
            targetItemId = existingItems[0].id;
        } else {
            if (currentTotalInCart + quantity > availableStock) {
                const remaining = Math.max(0, availableStock - currentTotalInCart);
                return NextResponse.json(
                    {
                        success: false,
                        available_stock: availableStock,
                        in_cart_quantity: currentTotalInCart,
                        message:
                            remaining > 0
                                ? `Only ${availableStock} unit(s) available in stock for "${prodRows[0].product_name}" (${currentTotalInCart} already in cart). You can add up to ${remaining} more.`
                                : `Only ${availableStock} unit(s) available in stock for "${prodRows[0].product_name}".`,
                    },
                    { status: 400 }
                );
            }
            const [result] = await db.execute(
                `INSERT INTO cst_cart_items
                    (cart_id, product_id, selected_size, selected_variant, quantity)
                 VALUES (?, ?, ?, ?, ?)`,
                [cart_id, product_id, selected_size, selected_variant, quantity]
            );
            targetItemId = result.insertId;
        }

        const [rows] = await db.execute(
            `SELECT
                ci.*,
                p.product_name,
                p.product_code,
                p.slug AS product_slug,
                p.price,
                p.sale_price,
                p.tax_percent,
                p.available_sizes,
                p.available_colors,
                GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) AS total_stock,
                (SELECT pi.image_path FROM cst_product_images pi WHERE pi.product_id = p.id AND pi.status = 1 AND pi.is_primary = 1 LIMIT 1) AS image_path
             FROM cst_cart_items ci
             LEFT JOIN cst_products p ON p.id = ci.product_id
             WHERE ci.id = ?`,
            [targetItemId]
        );

        return NextResponse.json(
            {
                success: true,
                message: existingItems.length > 0
                    ? "Cart item quantity updated successfully"
                    : "Product added to cart successfully",
                data: rows[0],
            },
            { status: existingItems.length > 0 ? 200 : 201 }
        );
    } catch (error) {
        console.error("Add cart item error:", error);

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return NextResponse.json(
                {
                    success: false,
                    message: "Cart or product does not exist.",
                },
                { status: 400 }
            );
        }

        return NextResponse.json(
            {
                success: false,
                message: "Failed to add product to cart",
            },
            { status: 500 }
        );
    }
}

// PUT: Update cart item quantity or variant by id or (product_id + cart)
export async function PUT(request) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        const body = await request.json();

        const itemId = body.id ? Number(body.id) : null;
        const product_id = body.product_id ? Number(body.product_id) : null;
        let cart_id = body.cart_id ? Number(body.cart_id) : null;
        if (!cart_id && actor) {
            cart_id = await resolveActorCartId(actor);
        }

        let targetRow = null;
        if (itemId) {
            const [rows] = await db.execute(
                `SELECT ci.*, c.customer_user_id, c.public_user_id
                 FROM cst_cart_items ci
                 JOIN cst_cart c ON c.id = ci.cart_id
                 WHERE ci.id = ? LIMIT 1`,
                [itemId]
            );
            targetRow = rows[0] || null;
        } else if (cart_id && product_id) {
            const [rows] = await db.execute(
                `SELECT ci.*, c.customer_user_id, c.public_user_id
                 FROM cst_cart_items ci
                 JOIN cst_cart c ON c.id = ci.cart_id
                 WHERE ci.cart_id = ? AND ci.product_id = ?
                 LIMIT 1`,
                [cart_id, product_id]
            );
            targetRow = rows[0] || null;
        }

        if (!targetRow) {
            return NextResponse.json(
                { success: false, message: "Cart item not found." },
                { status: 404 }
            );
        }

        if (actor && !actor.isSuperAdmin) {
            const owns = actor.isPublic
                ? Number(targetRow.public_user_id) === Number(actor.userId)
                : Number(targetRow.customer_user_id) === Number(actor.userId);
            if (!owns) {
                return NextResponse.json(
                    { success: false, message: "Forbidden: You cannot modify another user's cart." },
                    { status: 403 }
                );
            }
        }

        const quantity = body.quantity === undefined ? targetRow.quantity : Number(body.quantity);
        if (!Number.isInteger(quantity) || quantity <= 0) {
            return NextResponse.json(
                { success: false, message: "Quantity must be a positive integer." },
                { status: 400 }
            );
        }

        const [prodRows] = await db.execute(
            `SELECT
                id,
                product_name,
                GREATEST(0, COALESCE(stock_quantity, 0) - COALESCE(reserved_quantity, 0)) AS available_stock
             FROM cst_products
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [targetRow.product_id]
        );
        if (prodRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Product not found." },
                { status: 404 }
            );
        }
        const availableStock = Math.max(0, Number(prodRows[0].available_stock || 0));
        const [otherSumRows] = await db.execute(
            `SELECT COALESCE(SUM(quantity), 0) AS other_qty
             FROM cst_cart_items
             WHERE cart_id = ? AND product_id = ? AND id <> ?`,
            [targetRow.cart_id, targetRow.product_id, targetRow.id]
        );
        const otherQty = Number(otherSumRows[0]?.other_qty || 0);
        if (otherQty + quantity > availableStock) {
            const maxForRow = Math.max(0, availableStock - otherQty);
            return NextResponse.json(
                {
                    success: false,
                    available_stock: availableStock,
                    message:
                        availableStock <= 0
                            ? `"${prodRows[0].product_name}" is currently out of stock.`
                            : `Only ${availableStock} unit(s) available in stock for "${prodRows[0].product_name}"${otherQty > 0 ? ` (${otherQty} in other cart variant)` : ""}. Maximum allowed quantity is ${maxForRow}.`,
                },
                { status: 400 }
            );
        }

        const selected_size =
            body.selected_size !== undefined
                ? (body.selected_size ? String(body.selected_size).trim() : null)
                : targetRow.selected_size;
        const selected_variant =
            body.selected_variant !== undefined
                ? (body.selected_variant ? String(body.selected_variant).trim() : null)
                : targetRow.selected_variant;

        await db.execute(
            `UPDATE cst_cart_items
             SET quantity = ?, selected_size = ?, selected_variant = ?
             WHERE id = ?`,
            [quantity, selected_size, selected_variant, targetRow.id]
        );

        const [updated] = await db.execute(
            `SELECT
                ci.*,
                p.product_name,
                p.product_code,
                p.slug AS product_slug,
                p.price,
                p.sale_price,
                p.tax_percent,
                p.available_sizes,
                p.available_colors,
                GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) AS total_stock,
                (SELECT pi.image_path FROM cst_product_images pi WHERE pi.product_id = p.id AND pi.status = 1 AND pi.is_primary = 1 LIMIT 1) AS image_path
             FROM cst_cart_items ci
             LEFT JOIN cst_products p ON p.id = ci.product_id
             WHERE ci.id = ?`,
            [targetRow.id]
        );

        return NextResponse.json({
            success: true,
            message: "Cart item updated successfully",
            data: updated[0],
        });
    } catch (error) {
        console.error("PUT cart item error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update cart item" },
            { status: 500 }
        );
    }
}

// DELETE: Remove item(s) from cart by id, cart_id, product_id, or user
export async function DELETE(request) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        const { searchParams } = new URL(request.url);
        const item_id = searchParams.get("id");
        const cart_id = searchParams.get("cart_id");
        const product_id = searchParams.get("product_id");
        const customer_user_id = searchParams.get("customer_user_id");
        const public_user_id = searchParams.get("public_user_id");
        const clear_all = searchParams.get("clear_all") === "true";

        if (item_id) {
            const [itemRows] = await db.execute(
                `SELECT ci.id, c.customer_user_id, c.public_user_id
                 FROM cst_cart_items ci
                 JOIN cst_cart c ON c.id = ci.cart_id
                 WHERE ci.id = ? LIMIT 1`,
                [Number(item_id)]
            );
            if (itemRows.length === 0) {
                return NextResponse.json({ success: true, message: "Cart item already removed." });
            }
            if (actor && !actor.isSuperAdmin) {
                const owns = actor.isPublic
                    ? Number(itemRows[0].public_user_id) === Number(actor.userId)
                    : Number(itemRows[0].customer_user_id) === Number(actor.userId);
                if (!owns) {
                    return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
                }
            }
            await db.execute("DELETE FROM cst_cart_items WHERE id = ?", [Number(item_id)]);
            return NextResponse.json({ success: true, message: "Cart item removed successfully." });
        }

        let targetCartId = cart_id ? Number(cart_id) : null;

        if (!targetCartId && actor) {
            targetCartId = await resolveActorCartId(actor);
        } else if (!targetCartId && (customer_user_id || public_user_id)) {
            let sql = "SELECT id FROM cst_cart WHERE ";
            const vals = [];
            if (customer_user_id) {
                sql += "customer_user_id = ? LIMIT 1";
                vals.push(Number(customer_user_id));
            } else {
                sql += "public_user_id = ? LIMIT 1";
                vals.push(Number(public_user_id));
            }
            const [carts] = await db.execute(sql, vals);
            if (carts.length > 0) {
                targetCartId = carts[0].id;
            }
        }

        if (!targetCartId) {
            return NextResponse.json({ success: true, message: "No active cart found to clean." });
        }

        if (clear_all || !product_id) {
            await db.execute("DELETE FROM cst_cart_items WHERE cart_id = ?", [targetCartId]);
            return NextResponse.json({ success: true, message: "All cart items removed successfully." });
        } else {
            await db.execute("DELETE FROM cst_cart_items WHERE cart_id = ? AND product_id = ?", [
                targetCartId,
                Number(product_id),
            ]);
            return NextResponse.json({ success: true, message: "Product removed from cart successfully." });
        }
    } catch (error) {
        console.error("Delete cart item error:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Failed to remove cart items",
            },
            { status: 500 }
        );
    }
}
