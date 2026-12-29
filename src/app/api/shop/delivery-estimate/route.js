import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { ensureEcommerceTables } from "@/app/components/lib/ecommerce-init";
import { getServerDeliveryEstimate } from "@/app/components/lib/delivery-estimate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
    try {
        await ensureEcommerceTables();
        const { searchParams } = new URL(request.url);
        const academyIdParam = searchParams.get("academy_id");
        const academyId = academyIdParam && Number(academyIdParam) > 0 ? Number(academyIdParam) : null;

        const estimate = await getServerDeliveryEstimate(pool, academyId);
        return NextResponse.json({
            success: true,
            data: estimate,
        });
    } catch (error) {
        console.error("GET /api/shop/delivery-estimate error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to calculate delivery estimate." },
            { status: 500 }
        );
    }
}
