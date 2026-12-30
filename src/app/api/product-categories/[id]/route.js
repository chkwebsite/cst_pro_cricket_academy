import { NextResponse } from "next/server";
import db from "@/app/components/lib/db";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { deleteUploadedFile, saveUploadedFile } from "@/app/components/lib/upload-fs";

export const runtime = "nodejs";

const UPLOAD_DIR = path.join(
    process.cwd(),
    "public",
    "images",
    "uploads",
    "product-categories"
);

const UPLOAD_URL = "/images/uploads/product-categories/";

async function saveCategoryImage(file) {
    if (!file || file.size === 0) return null;

    const validated = await validateUploadedFile(file, {
        maxBytes: 2 * 1024 * 1024,
        label: "category image",
    });
    if (!validated.ok) {
        throw new Error(validated.message);
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });

    const fileName =
        `${Date.now()}_${crypto.randomBytes(12).toString("hex")}${validated.extension}`;

    const publicUrl = `${UPLOAD_URL}${fileName}`;

    await saveUploadedFile({
        diskPath: path.join(UPLOAD_DIR, fileName),
        publicUrl,
        buffer: validated.buffer,
        mimeType: validated.mimeType,
    });

    return publicUrl;
}

async function removeCategoryImage(imagePath) {
    if (!imagePath || !imagePath.startsWith(UPLOAD_URL)) return;

    const fileName = imagePath.slice(UPLOAD_URL.length);

    if (!fileName || path.basename(fileName) !== fileName) return;

    try {
        await fs.unlink(path.join(UPLOAD_DIR, fileName));
    } catch (error) {
        if (error.code !== "ENOENT") {
            console.error("Image deletion failed:", error);
        }
    }
}

function isDuplicateError(error) {
    return error.code === "ER_DUP_ENTRY";
}

async function getId(context) {
    const params = await context.params;
    const id = Number(params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return null;
    }

    return id;
}

// GET: Single category (Global Super Admin Catalog)
export async function GET(request, context) {
    try {
        await ensureEcommerceTables();
        const id = await getId(context);

        if (!id) {
            return NextResponse.json(
                { success: false, message: "Invalid category ID." },
                { status: 400 }
            );
        }

        const [rows] = await db.execute(
            `SELECT
    id,
    academy_id,
    is_global,
    category_name,
    slug,
    description,
    category_image,
    sort_order,
    status,
    is_deleted,
    created_at,
    updated_at
             FROM cst_product_categories
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Category not found." },
                { status: 404 }
            );
        }

        const category = rows[0];
        const authResult = await getAuthenticatedUser(request);
        const authUser = authResult?.errorResponse ? null : authResult?.user;
        if ((!authUser || !authUser.isSuperAdmin) && Number(category.status) !== 1) {
            return NextResponse.json(
                { success: false, message: "Category not found." },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            data: category,
        });
    } catch (error) {
        console.error("Get single category error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to fetch category." },
            { status: 500 }
        );
    }
}

// PUT: Update category (Super Admin Only)
export async function PUT(request, context) {
    let uploadedImage = null;

    try {
        await ensureEcommerceTables();
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser?.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can update product categories." },
                { status: 403 }
            );
        }

        const id = await getId(context);

        if (!id) {
            return NextResponse.json(
                { success: false, message: "Invalid category ID." },
                { status: 400 }
            );
        }

        const [existingRows] = await db.execute(
            `SELECT id, academy_id, category_image
             FROM cst_product_categories
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Category not found." },
                { status: 404 }
            );
        }

        const existing = existingRows[0];
        const contentType = request.headers.get("content-type") || "";
        let categoryName, slug, description, sortOrderValue, statusValue, image = null;

        if (contentType.includes("multipart/form-data")) {
            const formData = await request.formData();
            categoryName = formData.get("category_name")?.trim();
            slug = formData.get("slug")?.trim().toLowerCase();
            description = formData.get("description")?.trim() || null;
            sortOrderValue = formData.get("sort_order");
            statusValue = formData.get("status");
            image = formData.get("category_image");
        } else {
            const body = await request.json();
            categoryName = body.category_name?.trim();
            slug = (body.slug || body.category_name?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))?.trim();
            description = body.description?.trim() || null;
            sortOrderValue = body.sort_order;
            statusValue = body.status;
        }

        if (!categoryName || !slug) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Category name and slug are required.",
                },
                { status: 400 }
            );
        }

        if (categoryName.length > 150 || slug.length > 180) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Category name or slug is too long.",
                },
                { status: 400 }
            );
        }

        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Slug must contain lowercase letters, numbers and hyphens.",
                },
                { status: 400 }
            );
        }

        const academyId = null;

        const sortOrder =
            sortOrderValue === null || sortOrderValue === undefined || sortOrderValue === ""
                ? 0
                : Number(sortOrderValue);

        const status =
            statusValue === null || statusValue === undefined || statusValue === ""
                ? 1
                : Number(statusValue);

        if (!Number.isInteger(sortOrder)) {
            return NextResponse.json(
                { success: false, message: "Invalid sort_order." },
                { status: 400 }
            );
        }

        if (![0, 1].includes(status)) {
            return NextResponse.json(
                { success: false, message: "Status must be 0 or 1." },
                { status: 400 }
            );
        }

        let categoryImage = existing.category_image;

        if (image && typeof image.arrayBuffer === "function" && image.size > 0) {
            uploadedImage = await saveCategoryImage(image);
            categoryImage = uploadedImage;
        }

        await db.execute(
            `UPDATE cst_product_categories
SET
academy_id = ?,
    is_global = 1,
    category_name = ?,
    slug = ?,
    description = ?,
    category_image = ?,
    sort_order = ?,
    status = ?,
    updated_by = ?
        WHERE id = ? AND is_deleted = 0`,
            [
                academyId,
                categoryName,
                slug,
                description,
                categoryImage,
                sortOrder,
                status,
                authUser.id,
                id,
            ]
        );

        // Remove the old image only after the DB update succeeds.
        if (uploadedImage && existing.category_image) {
            await removeCategoryImage(existing.category_image);
        }

        return NextResponse.json({
            success: true,
            message: "Category updated successfully.",
            data: {
                id,
                academy_id: academyId,
                category_name: categoryName,
                slug,
                description,
                category_image: categoryImage,
                sort_order: sortOrder,
                status,
            },
        });
    } catch (error) {
        if (uploadedImage) {
            await removeCategoryImage(uploadedImage);
        }

        if (isDuplicateError(error)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "This slug already exists. Please use a unique slug.",
                },
                { status: 409 }
            );
        }

        if (
            error.message?.includes("Image size") ||
            error.message?.includes("Only JPG") ||
            error.message?.includes("Invalid image")
        ) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: 400 }
            );
        }

        console.error("Update product category error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to update category." },
            { status: 500 }
        );
    }
}

// DELETE: Soft delete category (Super Admin Only)
export async function DELETE(request, context) {
    try {
        await ensureEcommerceTables();
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser?.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can delete product categories." },
                { status: 403 }
            );
        }

        const id = await getId(context);

        if (!id) {
            return NextResponse.json(
                { success: false, message: "Invalid category ID." },
                { status: 400 }
            );
        }

        const [existingRows] = await db.execute(
            `SELECT id FROM cst_product_categories WHERE id = ? AND is_deleted = 0 LIMIT 1`,
            [id]
        );

        if (existingRows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Category not found." },
                { status: 404 }
            );
        }

        const [result] = await db.execute(
            `UPDATE cst_product_categories
             SET is_deleted = 1, updated_by = ?
             WHERE id = ? AND is_deleted = 0`,
            [authUser.id, id]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json(
                { success: false, message: "Category not found." },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Category deleted successfully.",
        });
    } catch (error) {
        console.error("Delete product category error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to delete category." },
            { status: 500 }
        );
    }
}