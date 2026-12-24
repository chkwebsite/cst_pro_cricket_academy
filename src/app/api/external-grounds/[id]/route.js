import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import { ensureExternalGroundSchema } from "@/app/components/lib/external-grounds";
import {
    formatExternalGroundRow,
    parseExternalGroundPayload,
} from "@/app/components/lib/external-ground-api-helper";

/**
 * GET /api/external-grounds/[id]
 * Returns details for a single centralized external ground.
 */
export async function GET(request, { params }) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }

        await ensureExternalGroundSchema(pool);
        const { id } = await params;
        const groundId = Number(id);
        if (!groundId) {
            return NextResponse.json({ message: "Invalid external ground ID" }, { status: 400 });
        }

        const [rows] = await pool.query(
            `SELECT eg.*, CONCAT_WS(' ', cu.first_name, cu.last_name) AS created_by_name
             FROM cst_external_grounds eg
             LEFT JOIN cst_users cu ON cu.id = eg.created_by
             WHERE eg.id = ? AND eg.is_deleted = 0
             LIMIT 1`,
            [groundId]
        );

        if (rows.length === 0) {
            return NextResponse.json({ message: "External ground not found" }, { status: 404 });
        }

        const row = rows[0];
        if (!user.isSuperAdmin && Number(row.status) !== 1) {
            return NextResponse.json({ message: "External ground is currently inactive" }, { status: 404 });
        }

        const ground = formatExternalGroundRow(row);
        return NextResponse.json({ ground, data: ground });
    } catch (error) {
        console.error("GET /api/external-grounds/[id] error:", error);
        return NextResponse.json(
            { message: "Failed to load external ground", error: error.message },
            { status: 500 }
        );
    }
}

/**
 * PUT /api/external-grounds/[id]
 * Updates an external ground (Super Admin ONLY).
 */
export async function PUT(request, { params }) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { message: "Forbidden: Only Super Admin can update external grounds." },
                { status: 403 }
            );
        }

        await ensureExternalGroundSchema(pool);
        const { id } = await params;
        const groundId = Number(id);
        if (!groundId) {
            return NextResponse.json({ message: "Invalid external ground ID" }, { status: 400 });
        }

        const [existingRows] = await pool.query(
            `SELECT * FROM cst_external_grounds WHERE id = ? AND is_deleted = 0 LIMIT 1`,
            [groundId]
        );
        if (existingRows.length === 0) {
            return NextResponse.json({ message: "External ground not found" }, { status: 404 });
        }
        const existing = existingRows[0];

        const parsed = await parseExternalGroundPayload(request, { isUpdate: true });
        if (!parsed.ok) {
            return NextResponse.json(
                { message: parsed.message, errors: parsed.errors },
                { status: 400 }
            );
        }

        const data = parsed.data;
        const groundCode = data.ground_code || existing.ground_code;

        if (groundCode !== existing.ground_code) {
            const [dup] = await pool.query(
                `SELECT id FROM cst_external_grounds WHERE ground_code = ? AND is_deleted = 0 AND id <> ? LIMIT 1`,
                [groundCode, groundId]
            );
            if (dup.length > 0) {
                return NextResponse.json(
                    { message: `Ground code "${groundCode}" already exists.` },
                    { status: 409 }
                );
            }
        }

        const groundImage = parsed.hasImageUpdate ? data.ground_image : existing.ground_image;
        const groundImagesJson = parsed.hasImageUpdate ? data.ground_images_json : existing.ground_images_json;

        await pool.query(
            `UPDATE cst_external_grounds
             SET ground_code = ?,
                 ground_name = ?,
                 owner_name = ?,
                 owner_mobile = ?,
                 alternate_mobile = ?,
                 owner_email = ?,
                 address = ?,
                 city = ?,
                 state = ?,
                 pincode = ?,
                 ground_type = ?,
                 pitch_type = ?,
                 facilities = ?,
                 ground_charges = ?,
                 hourly_charges = ?,
                 match_charges = ?,
                 ground_image = ?,
                 ground_images_json = ?,
                 description = ?,
                 status = ?
             WHERE id = ?`,
            [
                groundCode,
                data.ground_name,
                data.owner_name,
                data.owner_mobile,
                data.alternate_mobile,
                data.owner_email,
                data.address,
                data.city,
                data.state,
                data.pincode,
                data.ground_type,
                data.pitch_type,
                data.facilities,
                data.ground_charges,
                data.hourly_charges,
                data.match_charges,
                groundImage,
                groundImagesJson,
                data.description,
                data.status,
                groundId,
            ]
        );

        const [updatedRows] = await pool.query(`SELECT * FROM cst_external_grounds WHERE id = ? LIMIT 1`, [
            groundId,
        ]);
        const ground = formatExternalGroundRow(updatedRows[0]);

        return NextResponse.json({
            message: "External ground updated successfully.",
            ground,
            data: ground,
        });
    } catch (error) {
        console.error("PUT /api/external-grounds/[id] error:", error);
        return NextResponse.json(
            { message: "Failed to update external ground", error: error.message },
            { status: 500 }
        );
    }
}

/**
 * DELETE /api/external-grounds/[id]
 * Soft-deletes an external ground (Super Admin ONLY).
 */
export async function DELETE(request, { params }) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { message: "Forbidden: Only Super Admin can delete external grounds." },
                { status: 403 }
            );
        }

        await ensureExternalGroundSchema(pool);
        const { id } = await params;
        const groundId = Number(id);
        if (!groundId) {
            return NextResponse.json({ message: "Invalid external ground ID" }, { status: 400 });
        }

        const [existing] = await pool.query(
            `SELECT id, ground_name FROM cst_external_grounds WHERE id = ? AND is_deleted = 0 LIMIT 1`,
            [groundId]
        );
        if (existing.length === 0) {
            return NextResponse.json({ message: "External ground not found" }, { status: 404 });
        }

        await pool.query(
            `UPDATE cst_external_grounds SET is_deleted = 1, status = 0 WHERE id = ?`,
            [groundId]
        );

        return NextResponse.json({
            message: `External ground "${existing[0].ground_name}" deleted successfully.`,
        });
    } catch (error) {
        console.error("DELETE /api/external-grounds/[id] error:", error);
        return NextResponse.json(
            { message: "Failed to delete external ground", error: error.message },
            { status: 500 }
        );
    }
}
