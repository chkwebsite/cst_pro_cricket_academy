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

    // Accept only a filename, never a path supplied by the client.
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

// GET: List categories (Global Super Admin Catalog visible across all portals & Flutter app)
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

        const search = searchParams.get("search")?.trim();
        const status = searchParams.get("status");

        let sql = `
SELECT
    c.id,
    c.academy_id,
    c.is_global,
    'Global Catalog (Super Admin)' AS academy_name,
    c.category_name,
    c.slug,
    c.description,
    c.category_image,
    c.sort_order,
    c.status,
    c.is_deleted,
    c.created_at,
    c.updated_at
FROM cst_product_categories c
WHERE c.is_deleted = 0
    `;

        const params = [];

        // Non-super-admins and public storefronts see active global categories only
        if (!authUser || !authUser.isSuperAdmin) {
            sql += " AND c.status = 1";
        }

        if (search) {
            sql += `
AND (
    c.category_name LIKE ?
    OR c.slug LIKE ?
    OR c.description LIKE ?
)
    `;

            const searchValue = `%${search}%`;
            params.push(searchValue, searchValue, searchValue);
        }

        if (status !== null && status !== "") {
            if (!["0", "1"].includes(status)) {
                return NextResponse.json(
                    { success: false, message: "Invalid status." },
                    { status: 400 }
                );
            }

            sql += " AND c.status = ?";
            params.push(Number(status));
        }

        sql += " ORDER BY c.sort_order ASC, c.id DESC";

        const [categories] = await db.query(sql, params);

        return NextResponse.json({
            success: true,
            data: categories,
        });
    } catch (error) {
        console.error("Get product categories error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to fetch categories." },
            { status: 500 }
        );
    }
}

// POST: Create category (Super Admin Only - Global Catalog)
export async function POST(request) {
    let uploadedImage = null;

    try {
        await ensureEcommerceTables();
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser?.isSuperAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden. Only Super Admin can create product categories." },
                { status: 403 }
            );
        }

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

        // Slugs are URL-friendly: cricket-kits, batting-gloves, etc.
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Slug must contain lowercase letters, numbers and hyphens.",
                },
                { status: 400 }
            );
        }

        // Global catalog managed solely by Super Admin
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

        if (image && typeof image.arrayBuffer === "function" && image.size > 0) {
            uploadedImage = await saveCategoryImage(image);
        }

        const [result] = await db.execute(
            `INSERT INTO cst_product_categories
    (
        academy_id,
        is_global,
        category_name,
        slug,
        description,
        category_image,
        sort_order,
        status,
        created_by,
        updated_by
    )
VALUES(?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                academyId,
                categoryName,
                slug,
                description,
                uploadedImage,
                sortOrder,
                status,
                authUser.id,
                authUser.id,
            ]
        );

        return NextResponse.json(
            {
                success: true,
                message: "Category created successfully.",
                data: {
                    id: result.insertId,
                    academy_id: academyId,
                    category_name: categoryName,
                    slug,
                    description,
                    category_image: uploadedImage,
                    sort_order: sortOrder,
                    status,
                },
            },
            { status: 201 }
        );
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

        console.error("Create product category error:", error);

        return NextResponse.json(
            { success: false, message: "Failed to create category." },
            { status: 500 }
        );
    }
}