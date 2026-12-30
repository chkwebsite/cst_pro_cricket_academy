import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";

export const runtime = "nodejs";

// GET: Product list with filters
export async function GET(request) {
    try {
        await ensureEcommerceTables();
        const { searchParams } = new URL(request.url);
        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        const authResult = isPublicScope ? null : await getAuthenticatedUser(request);
        const authUser = isPublicScope
            ? null
            : (authResult?.errorResponse ? null : (authResult?.user?.id ? authResult.user : (authResult?.id ? authResult : null)));

        const categoryId = searchParams.get("category_id");
        const slug = searchParams.get("slug")?.trim();
        const search = searchParams.get("search")?.trim();
        const status = searchParams.get("status");
        const minPrice = searchParams.get("min_price");
        const maxPrice = searchParams.get("max_price");
        const minTax = searchParams.get("min_tax");
        const maxTax = searchParams.get("max_tax");

        let sql = `
SELECT
    p.id,
    p.academy_id,
    p.is_global,
    'Global Catalog (Super Admin)' AS academy_name,
    p.category_id,
    p.product_name,
    p.slug,
    p.product_code,
    p.description,
    p.price,
    p.sale_price,
    p.tax_percent,
    p.available_sizes,
    p.available_colors,
    p.status,
    p.is_deleted,
    p.created_at,
    p.updated_at,
    c.category_name,
    c.category_image,
    COALESCE(
        (SELECT pi.image_path FROM cst_product_images pi WHERE pi.product_id = p.id AND pi.status = 1 AND pi.is_primary = 1 LIMIT 1),
        (SELECT pi.image_path FROM cst_product_images pi WHERE pi.product_id = p.id AND pi.status = 1 ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1),
        c.category_image
    ) AS primary_image,
    COALESCE(p.stock_quantity, 0) AS stock_quantity,
    COALESCE(p.reserved_quantity, 0) AS reserved_quantity,
    COALESCE(p.low_stock_alert, 5) AS low_stock_alert,
    GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) AS total_stock,
    CASE
        WHEN GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) > 0 THEN
            CONCAT('Shared Global Pool (', (SELECT COUNT(*) FROM cst_branch b WHERE b.status = 1 AND b.is_deleted = 0), ' branches)')
        ELSE NULL
    END AS available_branches
FROM cst_products p
LEFT JOIN cst_product_categories c
    ON c.id = p.category_id
WHERE p.is_deleted = 0
    `;

        const params = [];

        // All products belong to the global Super Admin catalog:
        // Public storefronts, Flutter app & non-super-admins receive all active products globally.
        if (!authUser || !authUser.isSuperAdmin) {
            sql += " AND p.status = 1";
        }

        // Exact slug filter
        if (slug) {
            sql += " AND p.slug = ?";
            params.push(slug);
        }

        // Category filter: category_id=null means uncategorized products
        if (categoryId !== null && categoryId !== "") {
            if (categoryId === "null") {
                sql += " AND p.category_id IS NULL";
            } else {
                const value = Number(categoryId);

                if (!Number.isInteger(value) || value <= 0) {
                    return NextResponse.json(
                        { success: false, message: "Invalid category_id." },
                        { status: 400 }
                    );
                }

                sql += " AND p.category_id = ?";
                params.push(value);
            }
        }

        // Search product name, slug, code or description
        if (search) {
            sql += `
AND (
    p.product_name LIKE ?
    OR p.slug LIKE ?
    OR p.product_code LIKE ?
    OR p.description LIKE ?
)
    `;

            const value = `%${search}%`;
            params.push(value, value, value, value);
        }

        // Status: 1 active, 0 inactive
        if (status !== null && status !== "") {
            if (!["0", "1"].includes(status)) {
                return NextResponse.json(
                    { success: false, message: "Status must be 0 or 1." },
                    { status: 400 }
                );
            }

            sql += " AND p.status = ?";
            params.push(Number(status));
        }

        // Minimum and maximum product price
        if (minPrice !== null && minPrice !== "") {
            const value = Number(minPrice);

            if (!Number.isFinite(value) || value < 0) {
                return NextResponse.json(
                    { success: false, message: "Invalid min_price." },
                    { status: 400 }
                );
            }

            sql += " AND COALESCE(p.sale_price, p.price) >= ?";
            params.push(value);
        }

        if (maxPrice !== null && maxPrice !== "") {
            const value = Number(maxPrice);

            if (!Number.isFinite(value) || value < 0) {
                return NextResponse.json(
                    { success: false, message: "Invalid max_price." },
                    { status: 400 }
                );
            }

            sql += " AND COALESCE(p.sale_price, p.price) <= ?";
            params.push(value);
        }

        // Tax percentage range
        if (minTax !== null && minTax !== "") {
            const value = Number(minTax);

            if (!Number.isFinite(value) || value < 0 || value > 100) {
                return NextResponse.json(
                    { success: false, message: "min_tax must be between 0 and 100." },
                    { status: 400 }
                );
            }

            sql += " AND p.tax_percent >= ?";
            params.push(value);
        }

        if (maxTax !== null && maxTax !== "") {
            const value = Number(maxTax);

            if (!Number.isFinite(value) || value < 0 || value > 100) {
                return NextResponse.json(
                    { success: false, message: "max_tax must be between 0 and 100." },
                    { status: 400 }
                );
            }

            sql += " AND p.tax_percent <= ?";
            params.push(value);
        }

        sql += " ORDER BY p.id DESC";

        const [products] = await db.execute(sql, params);

        return NextResponse.json({
            success: true,
            total: products.length,
            data: products,
        });
    } catch (error) {
        console.error("Get products error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to fetch products." },
            { status: 500 }
        );
    }
}

// POST: Create product (Super Admin Only - Global Catalog)
export async function POST(request) {
    try {
        await ensureEcommerceTables();
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser?.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can create products." },
                { status: 403 }
            );
        }

        const body = await request.json();

        const {
            category_id,
            product_name,
            slug,
            product_code,
            description,
            price,
            sale_price,
            tax_percent,
            available_sizes = null,
            available_colors = null,
            status,
        } = body;

        const name = typeof product_name === "string"
            ? product_name.trim()
            : "";

        const productSlug = typeof slug === "string"
            ? slug.trim().toLowerCase()
            : "";

        if (!name || !productSlug) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Product name and slug are required.",
                },
                { status: 400 }
            );
        }

        if (name.length > 200 || productSlug.length > 220) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Product name or slug is too long.",
                },
                { status: 400 }
            );
        }

        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(productSlug)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Slug must use lowercase letters, numbers and hyphens.",
                },
                { status: 400 }
            );
        }

        const parseNullableId = (value, fieldName) => {
            if (value === undefined || value === null || value === "") {
                return null;
            }

            const parsed = Number(value);

            if (!Number.isInteger(parsed) || parsed <= 0) {
                throw new Error(`Invalid ${ fieldName }.`);
            }

            return parsed;
        };

        const academyId = null;
        let categoryId;

        try {
            categoryId = parseNullableId(category_id, "category_id");
        } catch (error) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: 400 }
            );
        }

        const productPrice = price === undefined || price === ""
            ? 0
            : Number(price);

        const salePrice =
            sale_price === undefined || sale_price === null || sale_price === ""
                ? null
                : Number(sale_price);

        const taxPercent =
            tax_percent === undefined || tax_percent === ""
                ? 0
                : Number(tax_percent);

        const productStatus =
            status === undefined || status === ""
                ? 1
                : Number(status);

        if (!Number.isFinite(productPrice) || productPrice < 0) {
            return NextResponse.json(
                { success: false, message: "Price must be zero or greater." },
                { status: 400 }
            );
        }

        if (
            salePrice !== null &&
            (!Number.isFinite(salePrice) || salePrice < 0)
        ) {
            return NextResponse.json(
                { success: false, message: "Sale price must be zero or greater." },
                { status: 400 }
            );
        }

        if (
            !Number.isFinite(taxPercent) ||
            taxPercent < 0 ||
            taxPercent > 100
        ) {
            return NextResponse.json(
                { success: false, message: "Tax must be between 0 and 100." },
                { status: 400 }
            );
        }

        if (![0, 1].includes(productStatus)) {
            return NextResponse.json(
                { success: false, message: "Status must be 0 or 1." },
                { status: 400 }
            );
        }

        const productCode =
            typeof product_code === "string" && product_code.trim()
                ? product_code.trim()
                : null;

        if (productCode && productCode.length > 80) {
            return NextResponse.json(
                { success: false, message: "Product code is too long." },
                { status: 400 }
            );
        }

        const productDescription =
            typeof description === "string" && description.trim()
                ? description.trim()
                : null;

        const availableSizes = typeof available_sizes === "string" && available_sizes.trim()
            ? available_sizes.trim()
            : (Array.isArray(available_sizes) ? available_sizes.join(",") : null);
        const availableColors = typeof available_colors === "string" && available_colors.trim()
            ? available_colors.trim()
            : (Array.isArray(available_colors) ? available_colors.join(",") : null);

        const [result] = await db.execute(
            `INSERT INTO cst_products
    (
        academy_id,
        is_global,
        category_id,
        product_name,
        slug,
        product_code,
        description,
        price,
        sale_price,
        tax_percent,
        available_sizes,
        available_colors,
        status,
        created_by,
        updated_by
    )
VALUES(?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                academyId,
                categoryId,
                name,
                productSlug,
                productCode,
                productDescription,
                productPrice,
                salePrice,
                taxPercent,
                availableSizes,
                availableColors,
                productStatus,
                authUser.id,
                authUser.id,
            ]
        );

        // Auto-initialize stock records for active branches
        try {
            const [activeBranches] = await db.execute("SELECT id FROM cst_branch WHERE is_deleted = 0 AND status = 1");
            for (const b of activeBranches) {
                await db.execute(
                    "INSERT IGNORE INTO cst_product_stock (product_id, branch_id, quantity, reserved_quantity, low_stock_alert) VALUES (?, ?, 0, 0, 5)",
                    [result.insertId, b.id]
                );
            }
        } catch {
            /* non-fatal */
        }

        return NextResponse.json(
            {
                success: true,
                message: "Product created successfully.",
                data: {
                    id: result.insertId,
                    academy_id: academyId,
                    category_id: categoryId,
                    product_name: name,
                    slug: productSlug,
                    product_code: productCode,
                    description: productDescription,
                    price: productPrice,
                    sale_price: salePrice,
                    tax_percent: taxPercent,
                    status: productStatus,
                },
            },
            { status: 201 }
        );
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message: "Slug or product code already exists.",
                },
                { status: 409 }
            );
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return NextResponse.json(
                {
                    success: false,
                    message: "The selected academy or category does not exist.",
                },
                { status: 400 }
            );
        }

        console.error("Create product error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to create product." },
            { status: 500 }
        );
    }
}