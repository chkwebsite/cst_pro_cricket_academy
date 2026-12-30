import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

export const runtime = "nodejs";

// GET: Monthly Product Stock Additions & Academy-Wise Sales Ledger (Super Admin Only)
export async function GET(request) {
    try {
        await ensureEcommerceTables();
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser?.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can view Product Stock & Sales Ledger." },
                { status: 403 }
            );
        }

        const { searchParams } = new URL(request.url);
        const month = searchParams.get("month")?.trim() || "";
        const productIdParam = searchParams.get("product_id");
        const academyIdParam = searchParams.get("academy_id");
        const branchIdParam = searchParams.get("branch_id");
        const entryTypeParam = searchParams.get("entry_type")?.trim() || "";
        const search = searchParams.get("search")?.trim() || "";

        const productId = productIdParam && Number(productIdParam) > 0 ? Number(productIdParam) : null;
        const academyId = academyIdParam && Number(academyIdParam) > 0 ? Number(academyIdParam) : null;
        const branchId = branchIdParam && Number(branchIdParam) > 0 ? Number(branchIdParam) : null;
        const validMonth = /^\d{4}-\d{2}$/.test(month) ? month : null;

        // 1. Chronological Ledger Query
        let ledgerSql = `
            SELECT
                l.id,
                l.product_id,
                l.entry_type,
                l.quantity_change,
                l.previous_quantity,
                l.balance_after,
                l.low_stock_alert,
                l.stock_month,
                l.academy_id,
                l.branch_id,
                l.order_id,
                l.order_no,
                l.notes,
                l.created_by,
                l.created_at,
                p.product_name,
                p.product_code,
                p.slug AS product_slug,
                COALESCE(c.category_name, 'Uncategorized') AS category_name,
                COALESCE(ac.academy_name, CASE WHEN l.academy_id IS NOT NULL THEN 'Academy' ELSE 'Global Pool' END) AS academy_name,
                b.branch_name,
                CONCAT(COALESCE(u.first_name, ''), IF(u.last_name IS NOT NULL AND u.last_name != '', CONCAT(' ', u.last_name), '')) AS actor_name
            FROM cst_product_stock_ledger l
            INNER JOIN cst_products p ON p.id = l.product_id
            LEFT JOIN cst_product_categories c ON c.id = p.category_id
            LEFT JOIN cst_academy ac ON ac.id = l.academy_id
            LEFT JOIN cst_branch b ON b.id = l.branch_id
            LEFT JOIN cst_users u ON u.id = l.created_by
            WHERE p.is_deleted = 0
        `;
        const ledgerParams = [];

        if (validMonth) {
            ledgerSql += " AND l.stock_month = ?";
            ledgerParams.push(validMonth);
        }
        if (productId) {
            ledgerSql += " AND l.product_id = ?";
            ledgerParams.push(productId);
        }
        if (academyId) {
            ledgerSql += " AND l.academy_id = ?";
            ledgerParams.push(academyId);
        }
        if (branchId) {
            ledgerSql += " AND l.branch_id = ?";
            ledgerParams.push(branchId);
        }
        if (entryTypeParam && entryTypeParam !== "ALL") {
            if (entryTypeParam === "ADDED") {
                ledgerSql += " AND l.entry_type IN ('INITIAL', 'ADD_STOCK', 'ADJUSTMENT') AND l.quantity_change > 0";
            } else if (entryTypeParam === "SOLD") {
                ledgerSql += " AND l.entry_type = 'SALE'";
            } else {
                ledgerSql += " AND l.entry_type = ?";
                ledgerParams.push(entryTypeParam);
            }
        }
        if (search) {
            ledgerSql += " AND (p.product_name LIKE ? OR p.product_code LIKE ? OR l.order_no LIKE ? OR l.notes LIKE ? OR ac.academy_name LIKE ? OR b.branch_name LIKE ?)";
            const v = `%${search}%`;
            ledgerParams.push(v, v, v, v, v, v);
        }
        ledgerSql += " ORDER BY l.created_at DESC, l.id DESC LIMIT 300";

        const [ledgerRows] = await db.execute(ledgerSql, ledgerParams);

        // 2. Monthly Product Summary (how much added per month vs how much sold per month)
        let monthlyAddedSql = `
            SELECT
                l.stock_month,
                l.product_id,
                SUM(CASE WHEN l.entry_type IN ('INITIAL', 'ADD_STOCK') AND l.quantity_change > 0 THEN l.quantity_change
                         WHEN l.entry_type = 'ADJUSTMENT' AND l.quantity_change > 0 THEN l.quantity_change
                         ELSE 0 END) AS stock_added,
                SUM(CASE WHEN l.entry_type IN ('INITIAL', 'ADD_STOCK') AND l.quantity_change > 0 THEN 1 ELSE 0 END) AS restock_batches,
                MIN(l.created_at) AS first_entry_at,
                MAX(l.created_at) AS last_entry_at
            FROM cst_product_stock_ledger l
            INNER JOIN cst_products p ON p.id = l.product_id
            WHERE p.is_deleted = 0
              AND l.entry_type IN ('INITIAL', 'ADD_STOCK', 'ADJUSTMENT', 'CANCEL_RESTORE')
        `;
        const monthlyAddedParams = [];
        if (validMonth) {
            monthlyAddedSql += " AND l.stock_month = ?";
            monthlyAddedParams.push(validMonth);
        }
        if (productId) {
            monthlyAddedSql += " AND l.product_id = ?";
            monthlyAddedParams.push(productId);
        }
        monthlyAddedSql += " GROUP BY l.stock_month, l.product_id";

        let monthlySalesSql = `
            SELECT
                DATE_FORMAT(o.created_at, '%Y-%m') AS stock_month,
                oi.product_id,
                SUM(oi.quantity) AS units_sold,
                SUM(oi.line_total) AS sales_amount,
                COUNT(DISTINCT o.id) AS orders_count,
                MAX(o.created_at) AS last_sold_at
            FROM cst_order_items oi
            INNER JOIN cst_orders o ON o.id = oi.order_id
            INNER JOIN cst_products p ON p.id = oi.product_id
            LEFT JOIN cst_branch b ON b.id = o.fulfillment_branch_id
            WHERE p.is_deleted = 0
              AND LOWER(COALESCE(o.order_status, '')) NOT IN ('cancelled', 'returned')
        `;
        const monthlySalesParams = [];
        if (validMonth) {
            monthlySalesSql += " AND DATE_FORMAT(o.created_at, '%Y-%m') = ?";
            monthlySalesParams.push(validMonth);
        }
        if (productId) {
            monthlySalesSql += " AND oi.product_id = ?";
            monthlySalesParams.push(productId);
        }
        if (academyId) {
            monthlySalesSql += " AND COALESCE(o.academy_id, b.academy_id) = ?";
            monthlySalesParams.push(academyId);
        }
        if (branchId) {
            monthlySalesSql += " AND o.fulfillment_branch_id = ?";
            monthlySalesParams.push(branchId);
        }
        monthlySalesSql += " GROUP BY DATE_FORMAT(o.created_at, '%Y-%m'), oi.product_id";

        const [[addedGroups], [salesGroups], [allProducts]] = await Promise.all([
            db.execute(monthlyAddedSql, monthlyAddedParams),
            db.execute(monthlySalesSql, monthlySalesParams),
            db.execute(`
                SELECT
                    p.id, p.product_name, p.product_code, p.price, p.sale_price,
                    p.stock_quantity, p.reserved_quantity, p.low_stock_alert,
                    COALESCE(c.category_name, 'Uncategorized') AS category_name
                FROM cst_products p
                LEFT JOIN cst_product_categories c ON c.id = p.category_id
                WHERE p.is_deleted = 0
                ORDER BY p.id DESC
            `),
        ]);

        const productMap = new Map();
        for (const p of allProducts) {
            productMap.set(Number(p.id), p);
        }

        const mergedMonthlyMap = new Map();
        const ensureBucket = (mKey, pid) => {
            const key = `${mKey}__${pid}`;
            if (!mergedMonthlyMap.has(key)) {
                const p = productMap.get(Number(pid));
                const avail = Math.max(0, Number(p?.stock_quantity || 0) - Number(p?.reserved_quantity || 0));
                const alert = Number(p?.low_stock_alert ?? 5);
                mergedMonthlyMap.set(key, {
                    stock_month: mKey,
                    product_id: Number(pid),
                    product_name: p?.product_name || `Product #${pid}`,
                    product_code: p?.product_code || "",
                    category_name: p?.category_name || "Uncategorized",
                    stock_added: 0,
                    restock_batches: 0,
                    units_sold: 0,
                    sales_amount: 0,
                    orders_count: 0,
                    current_stock: avail,
                    low_stock_alert: alert,
                    stock_status: avail <= 0 ? "Out of Stock" : avail <= alert ? "Low Stock" : "In Stock",
                    last_activity_at: null,
                });
            }
            return mergedMonthlyMap.get(key);
        };

        for (const row of addedGroups) {
            const b = ensureBucket(row.stock_month, row.product_id);
            b.stock_added += Number(row.stock_added || 0);
            b.restock_batches += Number(row.restock_batches || 0);
            if (!b.last_activity_at || String(row.last_entry_at) > String(b.last_activity_at)) {
                b.last_activity_at = row.last_entry_at;
            }
        }
        for (const row of salesGroups) {
            const b = ensureBucket(row.stock_month, row.product_id);
            b.units_sold += Number(row.units_sold || 0);
            b.sales_amount += Number(row.sales_amount || 0);
            b.orders_count += Number(row.orders_count || 0);
            if (!b.last_activity_at || String(row.last_sold_at) > String(b.last_activity_at)) {
                b.last_activity_at = row.last_sold_at;
            }
        }

        let monthlyProducts = Array.from(mergedMonthlyMap.values()).sort((a, b) => {
            if (b.stock_month !== a.stock_month) return b.stock_month.localeCompare(a.stock_month);
            return b.product_id - a.product_id;
        });

        if (search) {
            const q = search.toLowerCase();
            monthlyProducts = monthlyProducts.filter(
                (m) =>
                    m.product_name.toLowerCase().includes(q) ||
                    m.product_code.toLowerCase().includes(q) ||
                    m.category_name.toLowerCase().includes(q) ||
                    m.stock_month.toLowerCase().includes(q)
            );
        }

        // 3. Academy-Wise Sales Breakdown
        let academySalesSql = `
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
        const academySalesParams = [];
        if (validMonth) {
            academySalesSql += " AND DATE_FORMAT(o.created_at, '%Y-%m') = ?";
            academySalesParams.push(validMonth);
        }
        if (productId) {
            academySalesSql += " AND oi.product_id = ?";
            academySalesParams.push(productId);
        }
        if (academyId) {
            academySalesSql += " AND COALESCE(o.academy_id, b.academy_id) = ?";
            academySalesParams.push(academyId);
        }
        if (branchId) {
            academySalesSql += " AND o.fulfillment_branch_id = ?";
            academySalesParams.push(branchId);
        }
        if (search) {
            academySalesSql += " AND (p.product_name LIKE ? OR p.product_code LIKE ? OR ac.academy_name LIKE ? OR bac.academy_name LIKE ? OR b.branch_name LIKE ?)";
            const v = `%${search}%`;
            academySalesParams.push(v, v, v, v, v);
        }
        academySalesSql += `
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
        const [academySalesRows] = await db.execute(academySalesSql, academySalesParams);

        const currentGlobalStock = allProducts.reduce(
            (sum, p) => sum + Math.max(0, Number(p.stock_quantity || 0) - Number(p.reserved_quantity || 0)),
            0
        );
        const totalAdded = monthlyProducts.reduce((sum, r) => sum + Number(r.stock_added || 0), 0);
        const totalSold = monthlyProducts.reduce((sum, r) => sum + Number(r.units_sold || 0), 0);
        const totalSalesAmount = monthlyProducts.reduce((sum, r) => sum + Number(r.sales_amount || 0), 0);

        return NextResponse.json({
            success: true,
            summary: {
                total_added: totalAdded,
                total_sold: totalSold,
                current_global_stock: currentGlobalStock,
                total_sales_amount: Number(totalSalesAmount.toFixed(2)),
            },
            monthlyProducts,
            academySales: academySalesRows,
            ledger: ledgerRows,
        });
    } catch (error) {
        console.error("Get product stock ledger error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to load stock & sales ledger." },
            { status: 500 }
        );
    }
}
