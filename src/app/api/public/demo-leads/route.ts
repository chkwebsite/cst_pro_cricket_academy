import { NextRequest, NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { ensureDemoLeadsTable } from "@/app/components/lib/demo-leads-db";
import { validateDemoLeadPayload } from "@/app/components/lib/demo-lead-validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const { valid, errors, sanitized } = validateDemoLeadPayload(body);

    if (sanitized.cst_hp_check && sanitized.cst_hp_check.length > 0) {
      return NextResponse.json(
        { success: false, message: "Submission rejected." },
        { status: 400 }
      );
    }

    if (!valid) {
      const firstError =
        Object.values(errors)[0] || "Please check all required enquiry fields.";
      return NextResponse.json(
        { success: false, message: firstError, errors },
        { status: 400 }
      );
    }

    await ensureDemoLeadsTable();

    const [existingRows] = (await pool.query(
      `SELECT id
       FROM cst_demo_leads
       WHERE (mobile = ? OR LOWER(email) = LOWER(?))
         AND LOWER(academy_name) = LOWER(?)
         AND LOWER(contact_name) = LOWER(?)
         AND created_at >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
       LIMIT 1`,
      [
        sanitized.mobile,
        sanitized.email,
        sanitized.academy_name,
        sanitized.name,
      ]
    )) as [Array<{ id: number }>, unknown];

    if (Array.isArray(existingRows) && existingRows.length > 0) {
      return NextResponse.json(
        {
          success: false,
          duplicate: true,
          message:
            "Your demo enquiry for this academy was already received recently. Our team will reach out shortly.",
        },
        { status: 409 }
      );
    }

    const [insertResult] = (await pool.query(
      `INSERT INTO cst_demo_leads
        (contact_name, academy_name, owner_name, mobile, email, city, state, sport_type, player_count, message, lead_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New')`,
      [
        sanitized.name,
        sanitized.academy_name,
        sanitized.owner_name,
        sanitized.mobile,
        sanitized.email,
        sanitized.city,
        sanitized.state,
        sanitized.sport_type,
        sanitized.player_count,
        sanitized.message || null,
      ]
    )) as [{ insertId: number }, unknown];

    return NextResponse.json(
      {
        success: true,
        id: insertResult.insertId,
        message:
          "Thank you! Your demo enquiry has been saved. Our CST Sports onboarding specialist will contact you shortly.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/public/demo-leads error:", err);
    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to save your enquiry right now. Please try again or call our support team.",
      },
      { status: 500 }
    );
  }
}
