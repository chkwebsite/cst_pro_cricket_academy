import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { getNextGroundCode } from "@/app/components/lib/grounds";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";


// ======================================================
// GET ALL GROUNDS / FILTER
// GET /api/ground
// GET /api/ground?name=Gurgaon
// GET /api/ground?code=GRD001
// GET /api/ground?phone=9876
// GET /api/ground?address=Sohna
// GET /api/ground?name=Cricket&code=GRD&phone=9876&address=Gurgaon
// GET /api/ground?status=1
// GET /api/ground?academy_id=1
// ======================================================
export async function GET(request) {
    let connection;

    try {
        connection = await pool.getConnection();

        const { searchParams } = new URL(request.url);

        if (searchParams.get("next_code") === "true" || searchParams.get("next_no") === "true") {
            const { user: authUser } = await getAuthenticatedUser(request);
            const academyIdParam = searchParams.get("academy_id");
            const academyId =
                academyIdParam ||
                (authUser && !authUser.isSuperAdmin ? authUser.academy_id : null);
            const nextInfo = await getNextGroundCode({ academyId, connection });
            return NextResponse.json(nextInfo);
        }

        const name = searchParams.get("name")?.trim() || "";
        const code = searchParams.get("code")?.trim() || "";
        const phone = searchParams.get("phone")?.trim() || "";
        const address = searchParams.get("address")?.trim() || "";
        const status = searchParams.get("status");
        const academyId = searchParams.get("academy_id")?.trim() || "";
        const branchId = searchParams.get("branch_id")?.trim() || "";
        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        let sql = `
            SELECT
                g.id,
                g.academy_id,
                g.branch_id,
                a.academy_name,
                a.academy_code,
                b.branch_name,
                b.branch_code,
                b.city AS branch_city,
                g.ground_name,
                g.ground_code,
                g.contact_person,
                g.phone,
                g.email,
                g.address,
                g.description,
                g.ground_facility,
                g.status,
                g.is_deleted,
                g.created_at,
                g.updated_at
            FROM cst_ground g
            LEFT JOIN cst_academy a ON a.id = g.academy_id
            LEFT JOIN cst_branch b ON b.id = g.branch_id
            WHERE g.is_deleted = 0
        `;

        const values = [];

        // Ground Name
        if (name) {
            sql += ` AND g.ground_name LIKE ?`;
            values.push(`%${name}%`);
        }

        // Ground Code
        if (code) {
            sql += ` AND g.ground_code LIKE ?`;
            values.push(`%${code}%`);
        }

        // Phone
        if (phone) {
            sql += ` AND g.phone LIKE ?`;
            values.push(`%${phone}%`);
        }

        // Address
        if (address) {
            sql += ` AND g.address LIKE ?`;
            values.push(`%${address}%`);
        }

        // Status
        if (status !== null && status !== "") {
            sql += ` AND g.status = ?`;
            values.push(status);
        }

        // Academy & Branch role-based scoping
        const authUser = isPublicScope ? null : (await getAuthenticatedUser(request)).user;
        if (authUser && !isPublicScope) {
            if (authUser.isUmpire || String(authUser.user_type || "").toLowerCase().includes("umpire")) {
                let umpireId = authUser.umpire_id;
                if (!umpireId) {
                    const [uRows] = await connection.query(
                        "SELECT id FROM cst_umpires WHERE user_id = ? AND is_deleted = 0 LIMIT 1",
                        [authUser.id]
                    );
                    if (uRows.length > 0) umpireId = uRows[0].id;
                }
                if (umpireId) {
                    sql += ` AND (
                        g.id IN (SELECT ground_id FROM cst_ground_bookings WHERE umpire_id = ?)
                        OR g.id IN (SELECT ground_id FROM cst_matches WHERE id IN (SELECT match_id FROM cst_match_umpires WHERE umpire_id = ?))
                    )`;
                    values.push(umpireId, umpireId);
                } else {
                    sql += " AND 1 = 0";
                }
            } else if (authUser.isBranchAdmin && authUser.branch_id) {
                sql += " AND g.branch_id = ? AND g.academy_id = ?";
                values.push(authUser.branch_id, authUser.academy_id);
            } else if (authUser.isAcademyAdmin && authUser.academy_id) {
                sql += " AND g.academy_id = ?";
                values.push(authUser.academy_id);
                if (branchId && Number.isInteger(Number(branchId))) {
                    sql += " AND g.branch_id = ?";
                    values.push(Number(branchId));
                }
            } else if (!authUser.isSuperAdmin && authUser.academy_id) {
                sql += " AND g.academy_id = ?";
                values.push(authUser.academy_id);
                const allowed = authUser.assignedBranchIds && authUser.assignedBranchIds.length > 0
                    ? authUser.assignedBranchIds
                    : (authUser.branch_id ? [authUser.branch_id] : [-1]);
                if (branchId && Number.isInteger(Number(branchId))) {
                    if (allowed.includes(Number(branchId))) {
                        sql += " AND g.branch_id = ?";
                        values.push(Number(branchId));
                    } else {
                        sql += " AND g.branch_id = -1";
                    }
                } else {
                    sql += ` AND g.branch_id IN (${allowed.map(() => "?").join(",")})`;
                    values.push(...allowed);
                }
            } else {
                if (academyId && !isNaN(academyId)) {
                    sql += ` AND g.academy_id = ?`;
                    values.push(academyId);
                }
                if (branchId && Number.isInteger(Number(branchId))) {
                    sql += ` AND g.branch_id = ?`;
                    values.push(Number(branchId));
                }
            }
        } else {
            // Public website browsing: show only active grounds of active academies/branches
            sql += " AND g.status = 1 AND (a.id IS NULL OR (a.is_deleted = 0 AND a.status = 1)) AND (b.id IS NULL OR (b.is_deleted = 0 AND b.status = 1))";
            if (academyId && academyId !== "all" && !isNaN(academyId)) {
                sql += ` AND g.academy_id = ?`;
                values.push(Number(academyId));
            }
            if (branchId && branchId !== "all" && Number.isInteger(Number(branchId))) {
                sql += ` AND g.branch_id = ?`;
                values.push(Number(branchId));
            }
        }

        sql += ` ORDER BY g.id DESC`;

        const [rows] = await connection.execute(sql, values);

        // Attach ground_image, image_count, and images list from cst_ground_images
        let enrichedRows = rows;
        if (rows.length > 0) {
            const groundIds = rows.map((r) => Number(r.id)).filter(Boolean);
            const placeholders = groundIds.map(() => "?").join(",");
            const [imageRows] = await connection.query(
                `
                SELECT id, ground_id, ground_image, is_primary
                FROM cst_ground_images
                WHERE ground_id IN (${placeholders})
                AND status = 1
                ORDER BY is_primary DESC, id DESC
                `,
                groundIds
            );

            const imagesByGround = new Map();
            for (const img of imageRows) {
                const gid = Number(img.ground_id);
                const normalized = {
                    ...img,
                    ground_image: normalizeUploadUrl(img.ground_image, "grounds"),
                };
                if (!imagesByGround.has(gid)) {
                    imagesByGround.set(gid, []);
                }
                imagesByGround.get(gid).push(normalized);
            }

            enrichedRows = rows.map((row) => {
                const imgs = imagesByGround.get(Number(row.id)) || [];
                return {
                    ...row,
                    ground_image: imgs[0]?.ground_image || null,
                    image_count: imgs.length,
                    images: imgs,
                };
            });
        }

        return NextResponse.json({
            success: true,
            message: "Grounds fetched successfully",
            data: enrichedRows,
            total: enrichedRows.length
        });

    } catch (error) {

        console.error("GET GROUNDS ERROR:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch grounds",
                error: error.message
            },
            { status: 500 }
        );

    } finally {

        if (connection) {
            connection.release();
        }
    }
}


// ======================================================
// POST - ADD GROUND
// ======================================================
export async function POST(request) {
    let connection;

    try {
        const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        if (!authUser.isSuperAdmin && !authUser.isAcademyAdmin && !authUser.isBranchAdmin) {
            return NextResponse.json(
                { success: false, message: "Forbidden: Insufficient permissions to create ground" },
                { status: 403 }
            );
        }

        connection = await pool.getConnection();

        const body = await request.json();

        let {
            academy_id,
            branch_id,
            ground_name,
            ground_code,
            contact_person,
            phone,
            email,
            address,
            description,
            ground_facility,
            status
        } = body;

        // Force/validate tenant ownership
        if (authUser.isBranchAdmin) {
            academy_id = authUser.academy_id;
            branch_id = authUser.branch_id;
        } else if (authUser.isAcademyAdmin) {
            academy_id = authUser.academy_id;
        }

        // ==========================================
        // VALIDATION
        // ==========================================

        const academyId = Number(academy_id);
        const branchId = Number(branch_id);

        const errors = {};
        if (!academy_id || !Number.isInteger(academyId) || academyId <= 0) {
            errors.academy_id = "Please select an academy.";
        }
        if (!branch_id || !Number.isInteger(branchId) || branchId <= 0) {
            errors.branch_id = "Please select a branch.";
        }
        if (!ground_name || !ground_name.trim()) {
            errors.ground_name = "Ground name is required.";
        }
        if (!ground_code || !ground_code.trim()) {
            errors.ground_code = "Ground code is required.";
        }
        if (!address || !address.trim()) {
            errors.address = "Address is required.";
        }
        if (email && email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
            errors.email = "Please enter a valid email address.";
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Validation failed",
                    errors,
                },
                { status: 400 }
            );
        }

        // ==========================================
        // CHECK ACADEMY EXISTS
        // ==========================================

        const [academyRows] = await connection.execute(
            `SELECT id FROM cst_academy WHERE id = ? LIMIT 1`,
            [academyId]
        );

        if (academyRows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Academy not found"
                },
                { status: 404 }
            );
        }

        const [branchRows] = await connection.execute(
            `SELECT id FROM cst_branch WHERE id = ? AND academy_id = ? AND is_deleted = 0 LIMIT 1`,
            [branchId, academyId]
        );

        if (branchRows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Branch not found for the selected academy"
                },
                { status: 404 }
            );
        }

        // ==========================================
        // CHECK DUPLICATE GROUND CODE (scoped to academy)
        // ==========================================

        const [existingCode] = await connection.execute(
            `
            SELECT id
            FROM cst_ground
            WHERE ground_code = ?
            AND academy_id = ?
            AND is_deleted = 0
            LIMIT 1
            `,
            [ground_code.trim(), Number(academy_id)]
        );

        if (existingCode.length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Ground code already exists",
                    errors: { ground_code: "Ground code already exists in this academy." }
                },
                { status: 409 }
            );
        }

        // ==========================================
        // CHECK DUPLICATE EMAIL
        // ==========================================

        if (email && email.trim()) {

            const [existingEmail] = await connection.execute(
                `
                SELECT id
                FROM cst_ground
                WHERE email = ?
                AND is_deleted = 0
                LIMIT 1
                `,
                [email.trim()]
            );

            if (existingEmail.length > 0) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Email already exists",
                        errors: { email: "Ground email already exists." }
                    },
                    { status: 409 }
                );
            }
        }

        // ==========================================
        // INSERT GROUND
        // ==========================================

        const [result] = await connection.execute(
            `
            INSERT INTO cst_ground (
                academy_id,
                branch_id,
                ground_name,
                ground_code,
                contact_person,
                phone,
                email,
                address,
                description,
                ground_facility,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                academyId,
                branchId,
                ground_name.trim(),
                ground_code.trim(),
                contact_person?.trim() || null,
                phone?.trim() || null,
                email?.trim() || null,
                address.trim(),
                description?.trim() || null,
                ground_facility?.trim() || null,
                status !== undefined ? status : 1
            ]
        );

        // ==========================================
        // GET INSERTED RECORD
        // ==========================================

        const [rows] = await connection.execute(
            `
            SELECT
                g.id,
                g.academy_id,
                g.branch_id,
                a.academy_name,
                g.ground_name,
                g.ground_code,
                g.contact_person,
                g.phone,
                g.email,
                g.address,
                g.description,
                g.ground_facility,
                g.status,
                g.is_deleted,
                g.created_at,
                g.updated_at
            FROM cst_ground g
            LEFT JOIN cst_academy a ON a.id = g.academy_id
            WHERE g.id = ?
            `,
            [result.insertId]
        );

        return NextResponse.json(
            {
                success: true,
                message: "Ground added successfully",
                data: rows[0]
            },
            { status: 201 }
        );

    } catch (error) {

        // DB-level guards (unique email key / academy foreign key)
        if (error.code === "ER_DUP_ENTRY") {
            return NextResponse.json(
                {
                    success: false,
                    message: "Email already exists (it may belong to a deleted ground)"
                },
                { status: 409 }
            );
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return NextResponse.json(
                {
                    success: false,
                    message: "Academy not found"
                },
                { status: 404 }
            );
        }

        console.error("POST GROUND ERROR:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to add ground",
                error: error.message
            },
            { status: 500 }
        );

    } finally {

        if (connection) {
            connection.release();
        }
    }
}