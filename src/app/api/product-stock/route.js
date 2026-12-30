import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

export const runtime = "nodejs";

function normalizeStockMonth(rawMonth) {
    const clean = typeof rawMonth === "string" ? rawMonth.trim() : "";
    if (/^\d{4}-\d{2}$/.test(clean)) return clean;
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
}

// GET: Unified shared global stock per product + Academy-Wise Sales breakdown
export async function GET(request) {
    try {
        await ensureEcommerceTables();
        const { searchParams } = new URL(request.url);
        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        const authResult = isPublicScope ? null : await getAuthenticatedUser(request);
        if (!isPublicScope && authResult?.errorResponse) {
            return authResult.errorResponse;
        }
        const authUser = isPublicScope
            ? null
            : (authResult?.user?.id ? authResult.user : (authResult?.id ? authResult : null));

        if (!isPublicScope && !authUser?.isSuperAdmin && !authUser?.academy_id) {
            return NextResponse.json(
                { success: false, message: "Forbidden." },
                { status: 403 }
            );
        }

        const productId = searchParams.get("product_id");
        const branchId = searchParams.get("branch_id");
        const academyId = searchParams.get("academy_id");
        const month = searchParams.get("month")?.trim() || "";
        const search = searchParams.get("search")?.trim();
        const stockStatus = searchParams.get("stock_status");
        const lowStockAlert = searchParams.get("low_stock");

        // 1. Shared Global Product Inventory (1 row per product — single shared pool across all academies)
        let sql = `
            SELECT
                p.id,
                p.id AS product_id,
                p.product_name,
                p.product_code,
                p.slug,
                p.price,
                p.sale_price,
                COALESCE(c.category_name, 'Uncategorized') AS category_name,
                COALESCE(p.stock_quantity, 0) AS quantity,
                COALESCE(p.reserved_quantity, 0) AS reserved_quantity,
                GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) AS available_quantity,
                COALESCE(p.low_stock_alert, 5) AS low_stock_alert,
                CASE
                    WHEN GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) = 0 THEN 'Out of Stock'
                    WHEN GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) <= COALESCE(p.low_stock_alert, 5) THEN 'Low Stock'
                    ELSE 'In Stock'
                END AS stock_status,
                COALESCE((
                    SELECT SUM(CASE WHEN l.entry_type IN ('INITIAL', 'ADD_STOCK', 'ADJUSTMENT') AND l.quantity_change > 0 THEN l.quantity_change ELSE 0 END)
                    FROM cst_product_stock_ledger l
                    WHERE l.product_id = p.id
                ), 0) AS total_added,
                COALESCE((
                    SELECT SUM(oi.quantity)
                    FROM cst_order_items oi
                    INNER JOIN cst_orders o ON o.id = oi.order_id
                    WHERE oi.product_id = p.id
                      AND LOWER(COALESCE(o.order_status, '')) NOT IN ('cancelled', 'returned')
                ), 0) AS total_sold,
                (SELECT COUNT(*) FROM cst_branch b WHERE b.status = 1 AND b.is_deleted = 0) AS branch_count,
                'All Academies & Branches' AS academy_name,
                'Shared Global Pool' AS branch_name,
                p.updated_at
            FROM cst_products p
            LEFT JOIN cst_product_categories c ON c.id = p.category_id
            WHERE p.is_deleted = 0
        `;
        const params = [];

        if (productId !== null && productId !== "") {
            const value = Number(productId);
            if (!Number.isInteger(value) || value <= 0) {
                return NextResponse.json(
                    { success: false, message: "Invalid product_id." },
                    { status: 400 }
                );
            }
            sql += " AND p.id = ?";
            params.push(value);
        }

        if (search) {
            sql += " AND (p.product_name LIKE ? OR p.product_code LIKE ? OR COALESCE(c.category_name, '') LIKE ?)";
            const v = `%${search}%`;
            params.push(v, v, v);
        }

        if (stockStatus) {
            if (!["In Stock", "Low Stock", "Out of Stock"].includes(stockStatus)) {
                return NextResponse.json(
                    { success: false, message: "Invalid stock_status." },
                    { status: 400 }
                );
            }
            if (stockStatus === "Out of Stock") {
                sql += " AND GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) = 0";
            } else if (stockStatus === "Low Stock") {
                sql += " AND GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) > 0 AND GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) <= COALESCE(p.low_stock_alert, 5)";
            } else {
                sql += " AND GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) > COALESCE(p.low_stock_alert, 5)";
            }
        }

        if (lowStockAlert !== null && lowStockAlert !== "") {
            if (!["0", "1"].includes(lowStockAlert)) {
                return NextResponse.json(
                    { success: false, message: "low_stock must be 0 or 1." },
                    { status: 400 }
                );
            }
            if (lowStockAlert === "1") {
                sql += " AND GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) <= COALESCE(p.low_stock_alert, 5)";
            } else {
                sql += " AND GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) > COALESCE(p.low_stock_alert, 5)";
            }
        }

        sql += " ORDER BY p.id DESC";

        const [stocks] = await db.execute(sql, params);

        // 2. Academy-Wise & Branch-Wise Product Sales Record
        let salesSql = `
            SELECT
                COALESCE(o.academy_id, b.academy_id, 0) AS academy_id,
                COALESCE(ac.academy_name, bac.academy_name, 'Public / Direct Order') AS academy_name,
                o.fulfillment_branch_id AS branch_id,
                COALESCE(b.branch_name, 'Main Branch') AS branch_name,
                b.city AS branch_city,
                oi.product_id,
                p.product_name,
                p.product_code,
                COALESCE(c.category_name, 'Uncategorized') AS category_name,
                SUM(oi.quantity) AS units_sold,
                COUNT(DISTINCT o.id) AS orders_count,
                SUM(oi.line_total) AS sales_amount,
                MAX(o.created_at) AS last_sold_at
            FROM cst_order_items oi
            INNER JOIN cst_orders o ON o.id = oi.order_id
            INNER JOIN cst_products p ON p.id = oi.product_id
            LEFT JOIN cst_product_categories c ON c.id = p.category_id
            LEFT JOIN cst_branch b ON b.id = o.fulfillment_branch_id
            LEFT JOIN cst_academy ac ON ac.id = o.academy_id
            LEFT JOIN cst_academy bac ON bac.id = b.academy_id
            WHERE p.is_deleted = 0
              AND LOWER(COALESCE(o.order_status, '')) NOT IN ('cancelled', 'returned')
        `;
        const salesParams = [];

        if (!isPublicScope && authUser && !authUser.isSuperAdmin && authUser.academy_id) {
            salesSql += " AND COALESCE(o.academy_id, b.academy_id) = ?";
            salesParams.push(Number(authUser.academy_id));
        } else if (academyId !== null && academyId !== "") {
            salesSql += " AND COALESCE(o.academy_id, b.academy_id) = ?";
            salesParams.push(Number(academyId));
        }

        if (branchId !== null && branchId !== "") {
            salesSql += " AND o.fulfillment_branch_id = ?";
            salesParams.push(Number(branchId));
        }

        if (productId !== null && productId !== "") {
            salesSql += " AND oi.product_id = ?";
            salesParams.push(Number(productId));
        }

        if (/^\d{4}-\d{2}$/.test(month)) {
            salesSql += " AND DATE_FORMAT(o.created_at, '%Y-%m') = ?";
            salesParams.push(month);
        }

        if (search) {
            salesSql += " AND (p.product_name LIKE ? OR p.product_code LIKE ? OR COALESCE(ac.academy_name, bac.academy_name, '') LIKE ? OR COALESCE(b.branch_name, '') LIKE ?)";
            const v = `%${search}%`;
            salesParams.push(v, v, v, v);
        }

        salesSql += `
            GROUP BY
                COALESCE(o.academy_id, b.academy_id, 0),
                COALESCE(ac.academy_name, bac.academy_name, 'Public / Direct Order'),
                o.fulfillment_branch_id,
                COALESCE(b.branch_name, 'Main Branch'),
                b.city,
                oi.product_id,
                p.product_name,
                p.product_code,
                COALESCE(c.category_name, 'Uncategorized')
            ORDER BY units_sold DESC, last_sold_at DESC
        `;

        const [academySales] = await db.execute(salesSql, salesParams);

        return NextResponse.json({
            success: true,
            total: stocks.length,
            data: stocks,
            academySales,
        });
    } catch (error) {
        console.error("Get product stock error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch product stock." },
            { status: 500 }
        );
    }
}

// POST: Add or Set shared global stock for a product (Super Admin Only) + write Stock Ledger
export async function POST(request) {
    let connection;

    try {
        await ensureEcommerceTables();
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser?.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can manage Product Master stock." },
                { status: 403 }
            );
        }

        const body = await request.json();
        const {
            product_id,
            quantity = 0,
            low_stock_alert = 5,
            mode = "set", // "add" (+qty) | "set" (=qty)
            notes = null,
            stock_month = null,
        } = body;

        const productId = Number(product_id);
        const stockQuantityInput = Number(quantity);
        const alertQuantity = Number(low_stock_alert);
        const updateMode = String(mode).toLowerCase() === "add" ? "add" : "set";
        const effectiveMonth = normalizeStockMonth(stock_month);

        if (!Number.isInteger(productId) || productId <= 0) {
            return NextResponse.json(
                { success: false, message: "Valid product_id is required." },
                { status: 400 }
            );
        }

        const isValidUnsignedInt = (value) =>
            Number.isInteger(value) && value >= 0 && value <= 4294967295;

        if (!isValidUnsignedInt(stockQuantityInput) || !isValidUnsignedInt(alertQuantity)) {
            return NextResponse.json(
                { success: false, message: "Stock quantities must be valid unsigned integers." },
                { status: 400 }
            );
        }
        if (updateMode === "add" && stockQuantityInput <= 0) {
            return NextResponse.json(
                { success: false, message: "Added stock quantity must be greater than 0." },
                { status: 400 }
            );
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [products] = await connection.execute(
            `SELECT id, product_name, stock_quantity, reserved_quantity, low_stock_alert
             FROM cst_products
             WHERE id = ? AND is_deleted = 0
             LIMIT 1
             FOR UPDATE`,
            [productId]
        );

        if (products.length === 0) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: "Product not found." },
                { status: 404 }
            );
        }

        const prod = products[0];
        const previousQty = Number(prod.stock_quantity || 0);
        const reservedQty = Number(prod.reserved_quantity || 0);
        const newQty = updateMode === "add" ? previousQty + stockQuantityInput : stockQuantityInput;
        const delta = newQty - previousQty;

        if (newQty < reservedQty) {
            await connection.rollback();
            return NextResponse.json(
                { success: false, message: `Quantity cannot be less than reserved stock (${reservedQty}).` },
                { status: 400 }
            );
        }

        await connection.execute(
            `UPDATE cst_products
             SET stock_quantity = ?, low_stock_alert = ?, updated_by = ?
             WHERE id = ?`,
            [newQty, alertQuantity, authUser.id, productId]
        );

        // Keep branch pickup rows synchronized with shared global pool
        const [activeBranches] = await connection.execute(
            `SELECT id FROM cst_branch WHERE is_deleted = 0 AND status = 1 ORDER BY id ASC`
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
                [productId, b.id, newQty, reservedQty, alertQuantity]
            );
        }

        // Write stock ledger record if quantity changed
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
                typeof notes === "string" && notes.trim()
                    ? notes.trim().slice(0, 255)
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
                    productId,
                    entryType,
                    delta,
                    previousQty,
                    newQty,
                    alertQuantity,
                    effectiveMonth,
                    cleanNotes,
                    authUser.id,
                ]
            );
        }

        await connection.commit();

        return NextResponse.json(
            {
                success: true,
                message:
                    updateMode === "add"
                        ? `Added +${stockQuantityInput} units. Total global stock for "${prod.product_name}" is now ${newQty}.`
                        : `Global stock for "${prod.product_name}" updated to ${newQty}.`,
                branches_updated: activeBranches.length,
                data: {
                    id: productId,
                    product_id: productId,
                    quantity: newQty,
                    previous_quantity: previousQty,
                    quantity_change: delta,
                    reserved_quantity: reservedQty,
                    available_quantity: Math.max(0, newQty - reservedQty),
                    low_stock_alert: alertQuantity,
                    stock_month: effectiveMonth,
                },
            },
            { status: 200 }
        );
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("Update product stock error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to save product stock." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
