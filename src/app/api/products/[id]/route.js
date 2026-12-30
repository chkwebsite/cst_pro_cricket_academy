import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";

export const runtime = "nodejs";

async function getProductId(context) {
    const params = await context.params;
    const id = Number(params.id);

    return Number.isInteger(id) && id > 0 ? id : null;
}

function parseNullableId(value, fieldName) {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    const id = Number(value);

    if (!Number.isInteger(id) || id <= 0) {
        throw new Error(`Invalid ${fieldName}.`);
    }

    return id;
}

function isDuplicateError(error) {
    return error.code === "ER_DUP_ENTRY";
}

// GET: Single product (supports numeric ID or slug)
export async function GET(request, context) {
    try {
        await ensureEcommerceTables();
        const params = await context.params;
        const identifier = String(params.id || "").trim();

        if (!identifier) {
            return NextResponse.json(
                { success: false, message: "Invalid product identifier." },
                { status: 400 }
            );
        }

        const isNumeric = Number.isInteger(Number(identifier)) && Number(identifier) > 0;

        const [rows] = await db.execute(
            `SELECT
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
                GREATEST(0, COALESCE(p.stock_quantity, 0) - COALESCE(p.reserved_quantity, 0)) AS total_stock
             FROM cst_products p
             LEFT JOIN cst_product_categories c
                ON c.id = p.category_id
             WHERE (p.id = ? OR p.slug = ?) AND p.is_deleted = 0
             LIMIT 1`,
            [isNumeric ? Number(identifier) : 0, identifier]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Product not found." },
                { status: 404 }
            );
        }

        const product = rows[0];
        const { searchParams } = new URL(request.url);
        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        const authResult = isPublicScope ? null : await getAuthenticatedUser(request);
        const authUser = authResult?.errorResponse ? null : authResult?.user;
        if ((!authUser || !authUser.isSuperAdmin) && Number(product.status) !== 1) {
            return NextResponse.json(
                { success: false, message: "Product not found." },
                { status: 404 }
            );
        }

        // Fetch all active images for this product
        const [images] = await db.execute(
            `SELECT id, product_id, image_path, image_alt, is_primary, sort_order, status
             FROM cst_product_images
             WHERE product_id = ? AND status = 1
             ORDER BY is_primary DESC, sort_order ASC, id ASC`,
            [product.id]
        );

        // Fetch active pickup branches paired with the product's shared global stock pool
        const [stocks] = await db.execute(
            `SELECT 
                COALESCE(s.id, b.id) AS id, 
                b.id AS branch_id, 
                b.branch_name, 
                b.city,
                b.state,
                b.address,
                b.phone AS branch_phone,
                b.academy_id,
                COALESCE(a.academy_name, 'CST Pro Cricket Academy') AS academy_name,
                ? AS quantity, 
                ? AS reserved_quantity, 
                GREATEST(0, ? - ?) AS available_quantity
             FROM cst_branch b
             LEFT JOIN cst_product_stock s ON s.branch_id = b.id AND s.product_id = ?
             LEFT JOIN cst_academy a ON a.id = b.academy_id
             WHERE b.status = 1 AND b.is_deleted = 0
             ORDER BY b.branch_name ASC`,
            [
                Number(product.stock_quantity || 0),
                Number(product.reserved_quantity || 0),
                Number(product.stock_quantity || 0),
                Number(product.reserved_quantity || 0),
                product.id,
            ]
        );

        return NextResponse.json({
            success: true,
            data: {
                ...product,
                images: images || [],
                stocks: stocks || [],
            },
        });
    } catch (error) {
        console.error("Get single product error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to fetch product." },
            { status: 500 }
        );
    }
}

// PUT: Update product (Super Admin Only)
export async function PUT(request, context) {
    try {
        await ensureEcommerceTables();
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser?.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can update products." },
                { status: 403 }
            );
        }

        const id = await getProductId(context);

        if (!id) {
            return NextResponse.json(
                { success: false, message: "Invalid product ID." },
                { status: 400 }
            );
        }

        const [existingRows] = await db.execute(
            `SELECT id, academy_id
             FROM cst_products
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Product not found." },
                { status: 404 }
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
            available_sizes,
            available_colors,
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

        const availableSizes = available_sizes === undefined
            ? null
            : (typeof available_sizes === "string" ? (available_sizes.trim() || null) : (Array.isArray(available_sizes) ? available_sizes.join(",") : null));
        const availableColors = available_colors === undefined
            ? null
            : (typeof available_colors === "string" ? (available_colors.trim() || null) : (Array.isArray(available_colors) ? available_colors.join(",") : null));

        await db.execute(
            `UPDATE cst_products
SET
academy_id = ?,
    is_global = 1,
    category_id = ?,
    product_name = ?,
    slug = ?,
    product_code = ?,
    description = ?,
    price = ?,
    sale_price = ?,
    tax_percent = ?,
    available_sizes = COALESCE(?, available_sizes),
    available_colors = COALESCE(?, available_colors),
    status = ?,
    updated_by = ?
        WHERE id = ? AND is_deleted = 0`,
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
                id,
            ]
        );

        return NextResponse.json({
            success: true,
            message: "Product updated successfully.",
            data: {
                id,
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
        });
    } catch (error) {
        if (isDuplicateError(error)) {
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

        console.error("Update product error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to update product." },
            { status: 500 }
        );
    }
}

// DELETE: Soft delete product (Super Admin Only)
export async function DELETE(request, context) {
    try {
        await ensureEcommerceTables();
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser?.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can delete products." },
                { status: 403 }
            );
        }

        const id = await getProductId(context);

        if (!id) {
            return NextResponse.json(
                { success: false, message: "Invalid product ID." },
                { status: 400 }
            );
        }

        const [existingRows] = await db.execute(
            `SELECT id FROM cst_products WHERE id = ? AND is_deleted = 0 LIMIT 1`,
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Product not found." },
                { status: 404 }
            );
        }

        const [result] = await db.execute(
            `UPDATE cst_products
             SET is_deleted = 1, updated_by = ?
             WHERE id = ? AND is_deleted = 0`,
            [authUser.id, id]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json(
                { success: false, message: "Product not found." },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Product deleted successfully.",
        });
    } catch (error) {
        console.error("Delete product error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to delete product." },
            { status: 500 }
        );
    }
}