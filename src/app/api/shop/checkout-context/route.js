import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getServerDeliveryEstimate } from "@/app/components/lib/delivery-estimate";
import { getAuthoritativeCheckoutProfile, getShopActor } from "@/app/components/lib/shop-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
    let connection;
    try {
        await ensureEcommerceTables();

        const actor = await getShopActor(request);
        if (!actor || !actor.authenticated) {
            return NextResponse.json(
                { success: false, message: "Unauthorized. Please sign in to continue checkout." },
                { status: 401 }
            );
        }

        connection = await pool.getConnection();
        const profile = await getAuthoritativeCheckoutProfile(connection, actor);
        if (!profile) {
            return NextResponse.json(
                { success: false, message: "User profile not found." },
                { status: 404 }
            );
        }

        let branchSql = `
            SELECT
                b.id,
                b.academy_id,
                a.academy_name,
                b.branch_name,
                b.branch_code,
                b.email,
                b.phone AS branch_phone,
                b.address,
                b.city,
                b.state,
                b.pin_code
            FROM cst_branch b
            INNER JOIN cst_academy a ON a.id = b.academy_id
            WHERE b.is_deleted = 0
              AND b.status = 1
              AND a.is_deleted = 0
              AND a.status = 1
        `;
        const params = [];

        if (profile.is_branch_locked && profile.branch_id) {
            branchSql += ` AND b.id = ?`;
            params.push(profile.branch_id);
        } else if (!profile.is_super_admin && !profile.is_public && profile.academy_id) {
            branchSql += ` AND b.academy_id = ?`;
            params.push(profile.academy_id);
        }

        branchSql += ` ORDER BY b.id ASC`;
        const [branches] = await connection.query(branchSql, params);

        const targetAcademyId =
            profile.academy_id ||
            (branches.length > 0 ? Number(branches[0].academy_id) : null);

        const deliveryEstimate = await getServerDeliveryEstimate(connection, targetAcademyId);

        return NextResponse.json({
            success: true,
            data: {
                profile,
                branches: branches || [],
                selected_branch_id: profile.is_branch_locked && profile.branch_id
                    ? profile.branch_id
                    : (branches[0]?.id || null),
                delivery_estimate: deliveryEstimate,
            },
        });
    } catch (error) {
        console.error("GET /api/shop/checkout-context error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to load checkout details." },
            { status: 500 }
        );
    } finally {
        if (connection) connection.release();
    }
}
