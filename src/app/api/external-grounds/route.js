import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import {
    ensureExternalGroundSchema,
    getNextExternalGroundCode,
} from "@/app/components/lib/external-grounds";
import {
    formatExternalGroundRow,
    parseExternalGroundPayload,
} from "@/app/components/lib/external-ground-api-helper";

/**
 * GET /api/external-grounds
 * Centralized External Ground list.
 * - Super Admin can list all active/inactive grounds and request ?next_code=true.
 * - Authorized Academy/Branch/Management/Coach/Staff users see active non-deleted grounds only.
 */
export async function GET(request) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }

        await ensureExternalGroundSchema(pool);

        const { searchParams } = new URL(request.url);
        if (searchParams.get("next_code") === "true") {
            if (!user.isSuperAdmin) {
                return NextResponse.json(
                    { message: "Forbidden: Super Admin access required" },
                    { status: 403 }
                );
            }
            const nextCode = await getNextExternalGroundCode(pool);
            return NextResponse.json({ next_code: nextCode });
        }

        const search = String(searchParams.get("search") || "").trim();
        const city = String(searchParams.get("city") || "").trim();
        const groundType = String(searchParams.get("ground_type") || "").trim();
        const statusParam = String(searchParams.get("status") || "").trim();

        const conditions = ["eg.is_deleted = 0"];
        const params = [];

        // Non-Super Admins ALWAYS only see active external grounds
        if (!user.isSuperAdmin) {
            conditions.push("eg.status = 1");
        } else if (statusParam === "1" || statusParam === "0") {
            conditions.push("eg.status = ?");
            params.push(Number(statusParam));
        } else if (statusParam !== "all") {
            // Default to all for Super Admin listing when status=all, or if omitted keep all so Super Admin sees inactive too
        }

        if (search) {
            conditions.push(
                `(eg.ground_name LIKE ? OR eg.ground_code LIKE ? OR eg.city LIKE ? OR eg.address LIKE ? OR eg.owner_name LIKE ?)`
            );
            const like = `%${search}%`;
            params.push(like, like, like, like, like);
        }

        if (city) {
            conditions.push("LOWER(COALESCE(eg.city, '')) = LOWER(?)");
            params.push(city);
        }

        if (groundType && groundType !== "all") {
            conditions.push("LOWER(COALESCE(eg.ground_type, '')) = LOWER(?)");
            params.push(groundType);
        }

        const [rows] = await pool.query(
            `SELECT
               eg.*,
               CONCAT_WS(' ', cu.first_name, cu.last_name) AS created_by_name,
               (
                 SELECT COUNT(*)
                 FROM cst_external_ground_bookings egb
                 WHERE egb.external_ground_id = eg.id
                   AND egb.booking_status IN ('Pending','Under Review','Contacting Ground Owner','Availability Confirmed','Confirmed')
               ) AS active_bookings_count
             FROM cst_external_grounds eg
             LEFT JOIN cst_users cu ON cu.id = eg.created_by
             WHERE ${conditions.join(" AND ")}
             ORDER BY eg.status DESC, eg.ground_name ASC, eg.id DESC`,
            params
        );

        const formatted = rows.map(formatExternalGroundRow);
        return NextResponse.json({
            grounds: formatted,
            data: formatted,
            total: formatted.length,
        });
    } catch (error) {
        console.error("GET /api/external-grounds error:", error);
        return NextResponse.json(
            { message: "Failed to load external grounds", error: error.message },
            { status: 500 }
        );
    }
}

/**
 * POST /api/external-grounds
 * Creates a centralized External Ground Master record (Super Admin ONLY).
 */
export async function POST(request) {
    try {
        const user = await getAuthUser(request);
        if (!user) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        if (!user.isSuperAdmin) {
            return NextResponse.json(
                { message: "Forbidden: Only Super Admin can create external grounds." },
                { status: 403 }
            );
        }

        await ensureExternalGroundSchema(pool);

        const parsed = await parseExternalGroundPayload(request, { isUpdate: false });
        if (!parsed.ok) {
            return NextResponse.json(
                { message: parsed.message, errors: parsed.errors },
                { status: 400 }
            );
        }

        const data = parsed.data;
        const groundCode = data.ground_code || (await getNextExternalGroundCode(pool));

        const [dup] = await pool.query(
            `SELECT id FROM cst_external_grounds WHERE ground_code = ? AND is_deleted = 0 LIMIT 1`,
            [groundCode]
        );
        if (dup.length > 0) {
            return NextResponse.json(
                { message: `Ground code "${groundCode}" already exists.`, errors: { ground_code: "Duplicate ground code" } },
                { status: 409 }
            );
        }

        const [ins] = await pool.query(
            `INSERT INTO cst_external_grounds (
               ground_code, ground_name, owner_name, owner_mobile, alternate_mobile, owner_email,
               address, city, state, pincode, ground_type, pitch_type, facilities,
               ground_charges, hourly_charges, match_charges, ground_image, ground_images_json,
               description, status, is_deleted, created_by
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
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
                data.ground_image,
                data.ground_images_json,
                data.description,
                data.status,
                user.id,
            ]
        );

        const [rows] = await pool.query(`SELECT * FROM cst_external_grounds WHERE id = ? LIMIT 1`, [
            ins.insertId,
        ]);

        const ground = formatExternalGroundRow(rows[0]);
        return NextResponse.json(
            {
                message: "External ground created successfully.",
                ground,
                data: ground,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("POST /api/external-grounds error:", error);
        return NextResponse.json(
            { message: "Failed to create external ground", error: error.message },
            { status: 500 }
        );
    }
}
