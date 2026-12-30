import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

export const runtime = "nodejs";

async function getProductOrStockId(context) {
    const params = await context.params;
    const id = Number(params.id);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function isValidQuantity(value) {
    return Number.isInteger(value) && value >= 0 && value <= 4294967295;
}

function normalizeStockMonth(rawMonth) {
    const clean = typeof rawMonth === "string" ? rawMonth.trim() : "";
    if (/^\d{4}-\d{2}$/.test(clean)) return clean;
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
}

// GET: Single product shared stock record
export async function GET(request, context) {
    try {
        await ensureEcommerceTables();
        const id = await getProductOrStockId(context);
        if (!id) {
            return NextResponse.json({ success: false, message: "Invalid ID." }, { status: 400 });
        }

        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;
        if (!authUser?.isSuperAdmin && !authUser?.academy_id) {
            return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
        }

        const [rows] = await db.execute(
            `SELECT
                p.id,
                p.id AS product_id,
                p.product_name,
                p.product_code,
                p.category_id,
                COALESCE(p.stock_quantity, 0) AS quantity,
                COALESCE(p.reserved_quantity, 0) AS reserved_quantity,
                GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) AS available_quantity,
                COALESCE(p.low_stock_alert, 5) AS low_stock_alert,
                CASE
                    WHEN GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) = 0 THEN 'Out of Stock'
                    WHEN GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) <= COALESCE(p.low_stock_alert, 5) THEN 'Low Stock'
                    ELSE 'In Stock'
                END AS stock_status,
                p.updated_at
             FROM cst_products p
             WHERE p.id = ? AND p.is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json({ success: false, message: "Product stock not found." }, { status: 404 });
        }

        return NextResponse.json({ success: true, data: rows[0] });
    } catch (error) {
        console.error("Get single stock error:", error);
        return NextResponse.json({ success: false, message: "Failed to fetch stock record." }, { status: 500 });
    }
}

// PUT: Update or add to shared global stock (Super Admin Only) + log ledger
export async function PUT(request, context) {
    let connection;

    try {
        await ensureEcommerceTables();
        const routeId = await getProductOrStockId(context);
        if (!routeId) {
            return NextResponse.json({ success: false, message: "Invalid stock/product ID." }, { status: 400 });
        }

        const body = await request.json();

        connection = await db.getConnection();
        await connection.beginTransaction();

        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) {
            await connection.rollback();
            return errorResponse;
        }
        if (!authUser?.isSuperAdmin) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can manage Product Master stock." },
                { status: 403 }
            );
        }

        // Resolve product by explicit body.product_id, or routeId as product_id, or fallback legacy cst_product_stock.id
        let targetProductId = body.product_id ? Number(body.product_id) : routeId;
        let [products] = await connection.execute(
            `SELECT id, product_name, stock_quantity, reserved_quantity, low_stock_alert
             FROM cst_products
             WHERE id = ? AND is_deleted = 0
             LIMIT 1
             FOR UPDATE`,
            [targetProductId]
        );
        if (products.length === 0 && !body.product_id) {
            const [legacyStock] = await connection.execute(
                `SELECT product_id FROM cst_product_stock WHERE id = ? LIMIT 1`,
                [routeId]
            );
            if (legacyStock.length > 0) {
                targetProductId = legacyStock[0].product_id;
                [products] = await connection.execute(
                    `SELECT id, product_name, stock_quantity, reserved_quantity, low_stock_alert
                     FROM cst_products
                     WHERE id = ? AND is_deleted = 0
                     LIMIT 1
                     FOR UPDATE`,
                    [targetProductId]
                );
            }
        }

        if (products.length === 0) {
            await connection.rollback();
            return NextResponse.json({ success: false, message: "Product not found." }, { status: 404 });
        }

        const prod = products[0];
        const previousQty = Number(prod.stock_quantity || 0);
        const reservedQuantity =
            body.reserved_quantity === undefined ? Number(prod.reserved_quantity || 0) : Number(body.reserved_quantity);
        const lowStockAlert =
            body.low_stock_alert === undefined ? Number(prod.low_stock_alert ?? 5) : Number(body.low_stock_alert);

        const updateMode = String(body.mode || "set").toLowerCase() === "add" ? "add" : "set";
        const qtyInput = body.quantity === undefined ? previousQty : Number(body.quantity);

        if (!isValidQuantity(qtyInput) || !isValidQuantity(reservedQuantity) || !isValidQuantity(lowStockAlert)) {
            await connection.rollback();
            return NextResponse.json({ success: false, message: "Quantities must be valid unsigned integers." }, { status: 400 });
        }
        if (updateMode === "add" && qtyInput <= 0) {
            await connection.rollback();
            return NextResponse.json({ success: false, message: "Added stock quantity must be greater than 0." }, { status: 400 });
        }

        const newQty = updateMode === "add" ? previousQty + qtyInput : qtyInput;
        if (reservedQuantity > newQty) {
            await connection.rollback();
            return NextResponse.json({ success: false, message: "Reserved quantity cannot exceed total quantity." }, { status: 400 });
        }

        const delta = newQty - previousQty;
        const effectiveMonth = normalizeStockMonth(body.stock_month);

        await connection.execute(
            `UPDATE cst_products
             SET stock_quantity = ?, reserved_quantity = ?, low_stock_alert = ?, updated_by = ?
             WHERE id = ?`,
            [newQty, reservedQuantity, lowStockAlert, authUser.id, prod.id]
        );

        const [activeBranches] = await connection.execute(
            `SELECT id FROM cst_branch WHERE is_deleted = 0 AND status = 1`
        );
        for (const b of activeBranches) {
            await connection.execute(
                `INSERT INTO cst_product_stock
                    (product_id, branch_id, quantity, reserved_quantity, low_stock_alert)
                 VALUES (?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    quantity = VALUES(quantity),
                    reserved_quantity = VALUES(reserved_quantity),
                    low_stock_alert = VALUES(low_stock_alert)`,
                [prod.id, b.id, newQty, reservedQuantity, lowStockAlert]
            );
        }

        if (delta !== 0) {
            const entryType =
                updateMode === "add"
                    ? previousQty === 0
                        ? "INITIAL"
                        : "ADD_STOCK"
                    : previousQty === 0 && delta > 0
                    ? "INITIAL"
                    : "ADJUSTMENT";

            const cleanNotes =
                typeof body.notes === "string" && body.notes.trim()
                    ? body.notes.trim().slice(0, 255)
                    : entryType === "INITIAL"
                    ? "Initial global stock added"
                    : entryType === "ADD_STOCK"
                    ? `Added +${delta} units to global stock`
                    : `Stock adjusted (${delta >= 0 ? "+" : ""}${delta})`;

            await connection.execute(
                `INSERT INTO cst_product_stock_ledger
                    (product_id, entry_type, quantity_change, previous_quantity, balance_after, low_stock_alert, stock_month, notes, created_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    prod.id,
                    entryType,
                    delta,
                    previousQty,
                    newQty,
                    lowStockAlert,
                    effectiveMonth,
                    cleanNotes,
                    authUser.id,
                ]
            );
        }

        await connection.commit();

        return NextResponse.json({
            success: true,
            message:
                updateMode === "add"
                    ? `Added +${qtyInput} units. Total global stock for "${prod.product_name}" is now ${newQty}.`
                    : `Global stock for "${prod.product_name}" updated to ${newQty}.`,
            branches_updated: activeBranches.length,
            data: {
                id: prod.id,
                product_id: prod.id,
                quantity: newQty,
                previous_quantity: previousQty,
                quantity_change: delta,
                reserved_quantity: reservedQuantity,
                available_quantity: Math.max(0, newQty - reservedQuantity),
                low_stock_alert: lowStockAlert,
                stock_month: effectiveMonth,
            },
        });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("Update product stock error:", error);
        return NextResponse.json({ success: false, message: "Failed to update product stock." }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// DELETE: Reset stock to 0 for a product only if no quantity is reserved (Super Admin Only)
export async function DELETE(request, context) {
    let connection;

    try {
        await ensureEcommerceTables();
        const routeId = await getProductOrStockId(context);
        if (!routeId) {
            return NextResponse.json({ success: false, message: "Invalid stock ID." }, { status: 400 });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) {
            await connection.rollback();
            return errorResponse;
        }
        if (!authUser?.isSuperAdmin) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can manage Product Master stock." },
                { status: 403 }
            );
        }

        const [products] = await connection.execute(
            `SELECT id, stock_quantity, reserved_quantity FROM cst_products WHERE id = ? AND is_deleted = 0 LIMIT 1 FOR UPDATE`,
            [routeId]
        );
        if (products.length === 0) {
            await connection.rollback();
            return NextResponse.json({ success: false, message: "Product not found." }, { status: 404 });
        }

        if (Number(products[0].reserved_quantity || 0) > 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Cannot reset stock while units are reserved." },
                { status: 400 }
            );
        }

        const prevQty = Number(products[0].stock_quantity || 0);
        await connection.execute(`UPDATE cst_products SET stock_quantity = 0 WHERE id = ?`, [routeId]);
        await connection.execute(`UPDATE cst_product_stock SET quantity = 0 WHERE product_id = ?`, [routeId]);

        if (prevQty > 0) {
            await connection.execute(
                `INSERT INTO cst_product_stock_ledger
                    (product_id, entry_type, quantity_change, previous_quantity, balance_after, stock_month, notes, created_by)
                 VALUES (?, 'ADJUSTMENT', ?, ?, 0, ?, 'Stock cleared by Super Admin', ?)`,
                [routeId, -prevQty, prevQty, normalizeStockMonth(), authUser.id]
            );
        }

        await connection.commit();
        return NextResponse.json({ success: true, message: "Product stock reset to 0." });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("Delete product stock error:", error);
        return NextResponse.json({ success: false, message: "Failed to reset product stock." }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}
