import { NextRequest, NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { ensureDemoLeadsTable } from "@/app/components/lib/demo-leads-db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = [
  "New",
  "Contacted",
  "Demo Scheduled",
  "Converted",
  "Closed",
];

export async function GET(request: NextRequest) {
  try {
    const { user, errorResponse } = await getAuthenticatedUser(request, {
      skipSubscriptionCheck: true,
    });
    if (errorResponse) return errorResponse;

    const authUser = user as { isSuperAdmin?: boolean } | null;
    if (!authUser?.isSuperAdmin) {
      return NextResponse.json(
        {
          success: false,
          message: "Forbidden: Only Super Admin can view SaaS demo enquiries.",
        },
        { status: 403 }
      );
    }

    await ensureDemoLeadsTable();

    const { searchParams } = new URL(request.url);
    const statusFilter = (searchParams.get("status") || "").trim();
    const search = (searchParams.get("search") || "").trim();

    let sql = `
      SELECT id, contact_name, academy_name, owner_name, mobile, email,
             city, state, sport_type, player_count, message, lead_status,
             created_at, updated_at
      FROM cst_demo_leads
      WHERE 1 = 1
    `;
    const params: unknown[] = [];

    if (statusFilter && statusFilter !== "ALL") {
      sql += ` AND lead_status = ?`;
      params.push(statusFilter);
    }

    if (search) {
      sql += ` AND (
        contact_name LIKE ? OR academy_name LIKE ? OR owner_name LIKE ?
        OR mobile LIKE ? OR email LIKE ? OR city LIKE ? OR state LIKE ? OR sport_type LIKE ?
      )`;
      const like = `%${search}%`;
      params.push(like, like, like, like, like, like, like, like);
    }

    sql += ` ORDER BY created_at DESC, id DESC LIMIT 500`;

    const [rows] = (await pool.query(sql, params)) as [
      Array<Record<string, unknown>>,
      unknown
    ];

    const [countRows] = (await pool.query(
      `SELECT lead_status, COUNT(*) AS cnt FROM cst_demo_leads GROUP BY lead_status`
    )) as [Array<{ lead_status: string; cnt: number }>, unknown];

    const counts: Record<string, number> = {
      New: 0,
      Contacted: 0,
      "Demo Scheduled": 0,
      Converted: 0,
      Closed: 0,
    };
    let totalAll = 0;
    for (const r of Array.isArray(countRows) ? countRows : []) {
      const c = Number(r.cnt || 0);
      totalAll += c;
      if (r.lead_status in counts) {
        counts[r.lead_status] = c;
      }
    }

    const normalizedRows = (Array.isArray(rows) ? rows : []).map((row) => ({
      ...row,
      contact_name: String(row.contact_name ?? "").trim(),
    }));

    return NextResponse.json(
      {
        success: true,
        total: normalizedRows.length,
        totalAll,
        counts,
        data: normalizedRows,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("GET /api/demo-leads error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to load demo enquiries." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user, errorResponse } = await getAuthenticatedUser(request, {
      skipSubscriptionCheck: true,
    });
    if (errorResponse) return errorResponse;

    const authUser = user as { isSuperAdmin?: boolean } | null;
    if (!authUser?.isSuperAdmin) {
      return NextResponse.json(
        {
          success: false,
          message: "Forbidden: Only Super Admin can update demo lead status.",
        },
        { status: 403 }
      );
    }

    await ensureDemoLeadsTable();

    const body = (await request.json()) as {
      id?: number | string;
      lead_status?: string;
    };
    const leadId = Number(body.id);
    const nextStatus = String(body.lead_status || "").trim();

    if (!Number.isInteger(leadId) || leadId <= 0) {
      return NextResponse.json(
        { success: false, message: "Valid lead id is required." },
        { status: 400 }
      );
    }
    if (!ALLOWED_STATUSES.includes(nextStatus)) {
      return NextResponse.json(
        { success: false, message: "Invalid lead status value." },
        { status: 400 }
      );
    }

    await pool.query(
      `UPDATE cst_demo_leads SET lead_status = ? WHERE id = ?`,
      [nextStatus, leadId]
    );

    return NextResponse.json({
      success: true,
      message: `Lead #${leadId} status updated to ${nextStatus}.`,
    });
  } catch (error) {
    console.error("PATCH /api/demo-leads error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to update demo enquiry status." },
      { status: 500 }
    );
  }
}
