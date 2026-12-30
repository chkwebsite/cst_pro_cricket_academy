import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getShopActor } from "@/app/components/lib/shop-auth";

async function getItemId(context) {
    const params = await context.params;
    const id = Number(params.id);

    return Number.isInteger(id) && id > 0 ? id : null;
}

// GET: Single cart item
export async function GET(request, context) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        const id = await getItemId(context);

        if (!id) {
            return NextResponse.json(
                { success: false, message: "Invalid cart item ID" },
                { status: 400 }
            );
        }

        const [rows] = await db.execute(
            `SELECT
                ci.*,
                c.customer_user_id,
                c.public_user_id,
                p.product_name,
                p.product_code,
                p.slug AS product_slug,
                GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) AS total_stock
             FROM cst_cart_items ci
             JOIN cst_cart c ON c.id = ci.cart_id
             LEFT JOIN cst_products p ON p.id = ci.product_id
             WHERE ci.id = ?
             LIMIT 1`,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Cart item not found" },
                { status: 404 }
            );
        }

        if (actor && !actor.isSuperAdmin) {
            const owns = actor.isPublic
                ? Number(rows[0].public_user_id) === Number(actor.userId)
                : Number(rows[0].customer_user_id) === Number(actor.userId);
            if (!owns) {
                return NextResponse.json(
                    { success: false, message: "Forbidden: You can only access your own cart items." },
                    { status: 403 }
                );
            }
        }

        return NextResponse.json({
            success: true,
            data: rows[0],
        });
    } catch (error) {
        console.error("Get cart item error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to fetch cart item" },
            { status: 500 }
        );
    }
}

// PUT: Update cart item quantity or product
export async function PUT(request, context) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        const id = await getItemId(context);

        if (!id) {
            return NextResponse.json(
                { success: false, message: "Invalid cart item ID" },
                { status: 400 }
            );
        }

        const body = await request.json();

        const [existingRows] = await db.execute(
            `SELECT ci.*, c.customer_user_id, c.public_user_id
             FROM cst_cart_items ci
             JOIN cst_cart c ON c.id = ci.cart_id
             WHERE ci.id = ? LIMIT 1`,
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Cart item not found" },
                { status: 404 }
            );
        }

        const existing = existingRows[0];

        if (actor && !actor.isSuperAdmin) {
            const owns = actor.isPublic
                ? Number(existing.public_user_id) === Number(actor.userId)
                : Number(existing.customer_user_id) === Number(actor.userId);
            if (!owns) {
                return NextResponse.json(
                    { success: false, message: "Forbidden: You can only update items in your own cart." },
                    { status: 403 }
                );
            }
        }

        const quantity = body.quantity === undefined
            ? existing.quantity
            : Number(body.quantity);

        const product_id = body.product_id === undefined
            ? existing.product_id
            : Number(body.product_id);

        const selected_size = body.selected_size === undefined
            ? existing.selected_size
            : (body.selected_size ? String(body.selected_size).trim() : null);

        const selected_variant = body.selected_variant === undefined
            ? existing.selected_variant
            : (body.selected_variant ? String(body.selected_variant).trim() : null);

        if (!Number.isInteger(quantity) || quantity <= 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Quantity must be a positive integer",
                },
                { status: 400 }
            );
        }

        if (!Number.isInteger(product_id) || product_id <= 0) {
            return NextResponse.json(
                { success: false, message: "Invalid product_id" },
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
                { success: false, message: "Product does not exist" },
                { status: 404 }
            );
        }
        const availableStock = Math.max(0, Number(prodRows[0].available_stock || 0));
        const [otherSumRows] = await db.execute(
            `SELECT COALESCE(SUM(quantity), 0) AS other_qty
             FROM cst_cart_items
             WHERE cart_id = ? AND product_id = ? AND id <> ?`,
            [existing.cart_id, product_id, id]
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
                            : `Only ${availableStock} unit(s) available in stock for "${prodRows[0].product_name}". Maximum allowed quantity is ${maxForRow}.`,
                },
                { status: 400 }
            );
        }

        // Check whether this product+variant already exists in the same cart.
        const [duplicateRows] = await db.execute(
            `SELECT id
             FROM cst_cart_items
             WHERE cart_id = ?
                AND product_id = ?
                AND COALESCE(selected_size, '') = ?
                AND COALESCE(selected_variant, '') = ?
                AND id <> ?
             LIMIT 1`,
            [existing.cart_id, product_id, selected_size || "", selected_variant || "", id]
        );

        if (duplicateRows.length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "This product variant already exists in the cart.",
                },
                { status: 409 }
            );
        }

        await db.execute(
            `UPDATE cst_cart_items
             SET product_id = ?, quantity = ?, selected_size = ?, selected_variant = ?
             WHERE id = ?`,
            [product_id, quantity, selected_size, selected_variant, id]
        );

        const [updatedRows] = await db.execute(
            `SELECT
                ci.*,
                p.product_name,
                p.product_code,
                p.slug AS product_slug,
                GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) AS total_stock
             FROM cst_cart_items ci
             LEFT JOIN cst_products p ON p.id = ci.product_id
             WHERE ci.id = ?`,
            [id]
        );

        return NextResponse.json({
            success: true,
            message: "Cart item updated successfully",
            data: updatedRows[0],
        });
    } catch (error) {
        console.error("Update cart item error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message: "This product already exists in the cart.",
                },
                { status: 409 }
            );
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return NextResponse.json(
                { success: false, message: "Product does not exist" },
                { status: 400 }
            );
        }

        return NextResponse.json(
            { success: false, message: "Failed to update cart item" },
            { status: 500 }
        );
    }
}

// DELETE: Remove product from cart
export async function DELETE(request, context) {
    try {
        await ensureEcommerceTables();
        const actor = await getShopActor(request);
        const id = await getItemId(context);

        if (!id) {
            return NextResponse.json(
                { success: false, message: "Invalid cart item ID" },
                { status: 400 }
            );
        }

        const [existingRows] = await db.execute(
            `SELECT ci.id, c.customer_user_id, c.public_user_id
             FROM cst_cart_items ci
             JOIN cst_cart c ON c.id = ci.cart_id
             WHERE ci.id = ? LIMIT 1`,
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Cart item not found" },
                { status: 404 }
            );
        }

        if (actor && !actor.isSuperAdmin) {
            const owns = actor.isPublic
                ? Number(existingRows[0].public_user_id) === Number(actor.userId)
                : Number(existingRows[0].customer_user_id) === Number(actor.userId);
            if (!owns) {
                return NextResponse.json(
                    { success: false, message: "Forbidden: You can only remove items from your own cart." },
                    { status: 403 }
                );
            }
        }

        const [result] = await db.execute(
            "DELETE FROM cst_cart_items WHERE id = ?",
            [id]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json(
                { success: false, message: "Cart item not found" },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Cart item removed successfully",
        });
    } catch (error) {
        console.error("Delete cart item error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to delete cart item" },
            { status: 500 }
        );
    }
}
