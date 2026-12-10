import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "@/app/components/lib/db";
import { getAuthUser } from "@/app/components/lib/rbac";
import { computeUpdatedFieldLabels, notifyUserRegistration } from "@/app/components/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBLIC_JWT_SECRET = process.env.JWT_SECRET || "cst_public_auth_secret_token_2026";

async function authorizePublicUserAccess(request, targetId, { allowSelf = true } = {}) {
    const adminUser = await getAuthUser(request);
    if (adminUser && !adminUser.isPlayer) {
        const canManagePublicUsers =
            adminUser.isSuperAdmin ||
            adminUser.isAcademyAdmin ||
            adminUser.isBranchAdmin ||
            adminUser.isManagement;
        if (canManagePublicUsers) {
            return { isAdmin: true, adminUser, errorResponse: null };
        }
    }

    if (allowSelf) {
        const publicToken =
            request.cookies?.get?.("public_auth_token")?.value ||
            (request.headers?.get?.("authorization")?.toLowerCase().startsWith("bearer ")
                ? request.headers.get("authorization").slice(7).trim()
                : null);

        if (publicToken) {
            try {
                const decoded = jwt.verify(publicToken, PUBLIC_JWT_SECRET);
                if (decoded?.public_user_id && Number(decoded.public_user_id) === Number(targetId)) {
                    return { isAdmin: false, publicUserId: Number(decoded.public_user_id), errorResponse: null };
                }
            } catch {
                // Invalid token falls through to 401/403
            }
        }
    }

    return {
        isAdmin: false,
        errorResponse: NextResponse.json(
            { success: false, message: adminUser ? "Forbidden. Insufficient permissions." : "Unauthorized. Authentication required." },
            { status: adminUser ? 403 : 401 }
        ),
    };
}

// GET - Single public user details
export async function GET(request, { params }) {
    let connection;

    try {
        const { id } = await params;
        const auth = await authorizePublicUserAccess(request, id, { allowSelf: true });
        if (auth.errorResponse) return auth.errorResponse;
        connection = await pool.getConnection();

        const [rows] = await connection.query(
            `SELECT id, name, email, phone, profile_image, user_type, status, created_at, updated_at
             FROM cst_public_users
             WHERE id = ? AND is_deleted = 0
             LIMIT 1`,
            [id]
        );

        if (!rows || rows.length === 0) {
            return NextResponse.json(
                { success: false, message: "Public user not found." },
                { status: 404 }
            );
        }

        const user = rows[0];

        // Check if user has ground bookings or enquiries
        let bookingCount = 0;
        try {
            const [bRows] = await connection.query(
                `SELECT COUNT(*) AS total FROM cst_ground_bookings WHERE (customer_phone = ? OR customer_email = ?) AND is_deleted = 0`,
                [user.phone, user.email]
            );
            bookingCount = Number(bRows[0]?.total || 0);
        } catch (_) {
            // Ignore if bookings table doesn't have these columns
        }

        return NextResponse.json({
            success: true,
            data: {
                ...user,
                total_bookings: bookingCount,
            },
        });
    } catch (error) {
        console.error("GET /api/public-users/[id] error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch public user." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// PUT / PATCH - Update public user
export async function PUT(request, { params }) {
    let connection;

    try {
        const { id } = await params;
        const auth = await authorizePublicUserAccess(request, id, { allowSelf: true });
        if (auth.errorResponse) return auth.errorResponse;
        const body = await request.json();

        connection = await pool.getConnection();

        // Check exists
        const [existing] = await connection.query(
            "SELECT id, name, email, phone, status FROM cst_public_users WHERE id = ? AND is_deleted = 0 LIMIT 1",
            [id]
        );

        if (!existing || existing.length === 0) {
            return NextResponse.json(
                { success: false, message: "Public user not found." },
                { status: 404 }
            );
        }

        const updates = [];
        const values = [];

        // 1. Name
        if (body.name !== undefined) {
            const name = String(body.name).trim();
            if (!name) return NextResponse.json({ success: false, message: "Name cannot be empty." }, { status: 400 });
            updates.push("name = ?");
            values.push(name);
        }

        // 2. Email
        if (body.email !== undefined) {
            const email = String(body.email).trim().toLowerCase();
            if (!email) return NextResponse.json({ success: false, message: "Email cannot be empty." }, { status: 400 });

            // check unique
            const [dup] = await connection.query(
                "SELECT id FROM cst_public_users WHERE email = ? AND id != ? AND is_deleted = 0 LIMIT 1",
                [email, id]
            );
            if (dup && dup.length > 0) {
                return NextResponse.json({ success: false, message: "Email is already taken by another user." }, { status: 409 });
            }
            updates.push("email = ?");
            values.push(email);
        }

        // 3. Phone
        if (body.phone !== undefined) {
            const phone = String(body.phone).trim().replace(/[^0-9]/g, "");
            if (!phone) return NextResponse.json({ success: false, message: "Phone cannot be empty." }, { status: 400 });

            // check unique
            const [dupPhone] = await connection.query(
                "SELECT id FROM cst_public_users WHERE phone = ? AND id != ? AND is_deleted = 0 LIMIT 1",
                [phone, id]
            );
            if (dupPhone && dupPhone.length > 0) {
                return NextResponse.json({ success: false, message: "Phone is already taken by another user." }, { status: 409 });
            }
            updates.push("phone = ?");
            values.push(phone);
        }

        // 4. Status (admin only)
        if (body.status !== undefined && auth.isAdmin) {
            updates.push("status = ?");
            values.push(Number(body.status) === 1 ? 1 : 0);
        }

        // 5. Password (optional reset)
        if (body.password && String(body.password).trim().length >= 6) {
            const hashedPassword = await bcrypt.hash(String(body.password).trim(), 10);
            updates.push("password = ?");
            values.push(hashedPassword);
        }

        if (updates.length === 0) {
            return NextResponse.json({ success: false, message: "No fields provided to update." }, { status: 400 });
        }

        values.push(id);
        await connection.query(
            `UPDATE cst_public_users SET ${updates.join(", ")}, updated_at = NOW() WHERE id = ?`,
            values
        );

        const passwordUpdated = Boolean(body.password && String(body.password).trim().length >= 6);
        const nextName = body.name !== undefined ? String(body.name).trim() : existing[0].name;
        const nextEmail = body.email !== undefined ? String(body.email).trim().toLowerCase() : existing[0].email;
        const nextPhone = body.phone !== undefined ? String(body.phone).trim().replace(/[^0-9]/g, "") : existing[0].phone;
        const nextStatus = body.status !== undefined && auth.isAdmin ? (Number(body.status) === 1 ? 1 : 0) : existing[0].status;

        const updatedFields = computeUpdatedFieldLabels(
            existing[0],
            { name: nextName, email: nextEmail, phone: nextPhone, status: nextStatus },
            { name: "Full Name", email: "Email", phone: "Phone", status: "Status" },
            passwordUpdated
        );

        const emailNotification = await notifyUserRegistration({
            email: nextEmail,
            previousEmail: existing[0].email,
            name: nextName,
            phone: nextPhone,
            roleName: "Public Member",
            status: nextStatus,
            userId: Number(id),
            loginPath: "/website-login",
            isUpdate: true,
            updatedFields,
        });

        return NextResponse.json({
            success: true,
            message: "Public user updated successfully.",
            email_notification: emailNotification,
        });
    } catch (error) {
        console.error("PUT /api/public-users/[id] error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update public user." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}

// DELETE - Soft delete public user
export async function DELETE(request, { params }) {
    let connection;

    try {
        const { id } = await params;
        const auth = await authorizePublicUserAccess(request, id, { allowSelf: false });
        if (auth.errorResponse) return auth.errorResponse;
        connection = await pool.getConnection();

        const [result] = await connection.query(
            "UPDATE cst_public_users SET is_deleted = 1, updated_at = NOW() WHERE id = ?",
            [id]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json(
                { success: false, message: "Public user not found." },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "Public user deleted successfully.",
        });
    } catch (error) {
        console.error("DELETE /api/public-users/[id] error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to delete public user." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
