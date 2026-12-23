import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";

export async function GET(request) {
    let connection;
    try {
        const { user, errorResponse } = await getAuthenticatedUser(request);
        if (errorResponse) return errorResponse;

        const params = new URL(request.url).searchParams;
        const umpireId = params.get("umpire_id");
        connection = await pool.getConnection();

        let sql = `
            SELECT COALESCE(mu.id, -gb.id) AS id,
                   m.id AS match_id,
                   COALESCE(mu.umpire_id, gb.umpire_id) AS umpire_id,
                   COALESCE(mu.umpire_role, 'Official Umpire') AS umpire_role,
                   COALESCE(mu.fee_amount, uf.fee_amount, 0) AS fee_amount,
                   COALESCE(mu.payment_status, 'Pending') AS payment_status,
                   m.match_no, m.match_date, m.match_time, m.status,
                   u.umpire_name, g.ground_name,
                   ta.team_name AS team_a_name, tb.team_name AS team_b_name
            FROM cst_matches m
            LEFT JOIN cst_match_umpires mu ON mu.match_id = m.id
            LEFT JOIN cst_ground_bookings gb
                   ON gb.id = m.booking_id
                  AND NOT EXISTS (
                      SELECT 1 FROM cst_match_umpires mx WHERE mx.match_id = m.id
                  )
            LEFT JOIN cst_umpire_fees uf ON uf.id = gb.umpire_fee_id
            INNER JOIN cst_umpires u
                    ON u.id = COALESCE(mu.umpire_id, gb.umpire_id)
                   AND u.is_deleted = 0
            LEFT JOIN cst_ground g ON g.id = m.ground_id
            LEFT JOIN cst_teams ta ON ta.id = m.team_a_id
            LEFT JOIN cst_teams tb ON tb.id = m.team_b_id
            WHERE (mu.umpire_id IS NOT NULL OR gb.umpire_id IS NOT NULL)`;
        const values = [];

        if (umpireId) {
            const id = Number(umpireId);
            if (!Number.isInteger(id) || id < 1) {
                return NextResponse.json({ success: false, message: "Invalid umpire_id" }, { status: 400 });
            }
            sql += " AND COALESCE(mu.umpire_id, gb.umpire_id) = ?";
            values.push(id);
        }

        if (!user.isSuperAdmin) {
            sql += " AND m.academy_id = ?";
            values.push(user.academy_id);
        }

        sql += " ORDER BY m.match_date DESC, m.match_time DESC, mu.id DESC";
        const [rows] = await connection.query(sql, values);
        return NextResponse.json({ success: true, data: rows });
    } catch (error) {
        console.error("GET Umpire Assignments Error:", error);
        return NextResponse.json({ success: false, message: "Failed to fetch umpire assignments" }, { status: 500 });
    } finally {
        connection?.release();
    }
}
