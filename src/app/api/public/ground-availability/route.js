import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";

/**
 * Public Ground Availability & Request Tracker API (No login required)
 *
 * GET /api/public/ground-availability
 * Optional filters: academy_id, branch_id, ground_id, from_date, to_date
 *
 * GET /api/public/ground-availability?track=<request_number_or_10_digit_mobile>
 * Allows public visitors to track their own ground booking request status without login.
 */
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const track = searchParams.get("track")?.trim() || "";

        // -----------------------------------------------------
        // MODE 1: Public Request Status Lookup (Exact match)
        // -----------------------------------------------------
        if (track) {
            const digitsOnly = track.replace(/[^0-9]/g, "");
            const isExactMobile = digitsOnly.length >= 10 && digitsOnly.length <= 15 && !track.toUpperCase().startsWith("GBR");

            let trackSql = `
                SELECT
                    r.id,
                    r.request_number,
                    r.customer_name,
                    r.ground_id,
                    g.ground_name,
                    g.ground_code,
                    g.academy_id,
                    a.academy_name,
                    g.branch_id,
                    b.branch_name,
                    r.booking_date,
                    r.start_time,
                    r.end_time,
                    r.booking_purpose,
                    r.request_status,
                    r.admin_remarks,
                    r.created_at
                FROM cst_ground_booking_requests r
                INNER JOIN cst_ground g ON g.id = r.ground_id
                LEFT JOIN cst_academy a ON a.id = g.academy_id
                LEFT JOIN cst_branch b ON b.id = g.branch_id
                WHERE r.is_deleted = 0
                  AND g.is_deleted = 0
            `;
            const trackParams = [];

            if (isExactMobile) {
                trackSql += ` AND (r.mobile = ? OR RIGHT(REPLACE(r.mobile, ' ', ''), 10) = ?)`;
                trackParams.push(digitsOnly, digitsOnly.slice(-10));
            } else {
                trackSql += ` AND UPPER(r.request_number) = UPPER(?)`;
                trackParams.push(track);
            }

            trackSql += ` ORDER BY r.created_at DESC LIMIT 10`;

            const [trackRows] = await pool.query(trackSql, trackParams);

            return NextResponse.json({
                success: true,
                data: trackRows,
            });
        }

        // -----------------------------------------------------
        // MODE 2: Public Ground Availability (Zero PII)
        // -----------------------------------------------------
        const academyId = searchParams.get("academy_id")?.trim() || "";
        const branchId = searchParams.get("branch_id")?.trim() || "";
        const groundId = searchParams.get("ground_id")?.trim() || "";
        const fromDate = searchParams.get("from_date")?.trim() || "";
        const toDate = searchParams.get("to_date")?.trim() || "";

        let bookingWhere = `
            WHERE g.is_deleted = 0
              AND g.status = 1
              AND (a.id IS NULL OR (a.is_deleted = 0 AND a.status = 1))
              AND (b.id IS NULL OR (b.is_deleted = 0 AND b.status = 1))
              AND gb.booking_status != 'Cancelled'
        `;
        const bookingParams = [];

        let requestWhere = `
            WHERE r.is_deleted = 0
              AND g.is_deleted = 0
              AND g.status = 1
              AND (a.id IS NULL OR (a.is_deleted = 0 AND a.status = 1))
              AND (b.id IS NULL OR (b.is_deleted = 0 AND b.status = 1))
              AND r.request_status NOT IN ('Rejected', 'Cancelled')
        `;
        const requestParams = [];

        if (academyId && academyId !== "all" && Number.isInteger(Number(academyId))) {
            bookingWhere += ` AND g.academy_id = ?`;
            bookingParams.push(Number(academyId));
            requestWhere += ` AND g.academy_id = ?`;
            requestParams.push(Number(academyId));
        }

        if (branchId && branchId !== "all" && Number.isInteger(Number(branchId))) {
            bookingWhere += ` AND g.branch_id = ?`;
            bookingParams.push(Number(branchId));
            requestWhere += ` AND g.branch_id = ?`;
            requestParams.push(Number(branchId));
        }

        if (groundId && groundId !== "all" && Number.isInteger(Number(groundId))) {
            bookingWhere += ` AND gb.ground_id = ?`;
            bookingParams.push(Number(groundId));
            requestWhere += ` AND r.ground_id = ?`;
            requestParams.push(Number(groundId));
        }

        if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
            bookingWhere += ` AND gb.booking_date >= ?`;
            bookingParams.push(fromDate);
            requestWhere += ` AND r.booking_date >= ?`;
            requestParams.push(fromDate);
        }

        if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
            bookingWhere += ` AND gb.booking_date <= ?`;
            bookingParams.push(toDate);
            requestWhere += ` AND r.booking_date <= ?`;
            requestParams.push(toDate);
        }

        const [confirmedBookings] = await pool.query(
            `
            SELECT
                gb.id,
                gb.ground_id,
                g.ground_name,
                g.ground_code,
                g.academy_id,
                a.academy_name,
                g.branch_id,
                b.branch_name,
                gb.slot_id,
                gs.slot_name,
                gs.start_time,
                gs.end_time,
                gb.booking_date,
                gb.booking_status,
                gb.purpose
            FROM cst_ground_bookings gb
            INNER JOIN cst_ground g ON g.id = gb.ground_id
            LEFT JOIN cst_ground_slots gs ON gs.id = gb.slot_id
            LEFT JOIN cst_academy a ON a.id = g.academy_id
            LEFT JOIN cst_branch b ON b.id = g.branch_id
            ${bookingWhere}
            ORDER BY gb.booking_date ASC, gs.start_time ASC
            `,
            bookingParams
        );

        const [bookingRequests] = await pool.query(
            `
            SELECT
                r.id,
                r.ground_id,
                g.ground_name,
                g.ground_code,
                g.academy_id,
                a.academy_name,
                g.branch_id,
                b.branch_name,
                r.booking_date,
                r.start_time,
                r.end_time,
                r.booking_purpose,
                r.request_status
            FROM cst_ground_booking_requests r
            INNER JOIN cst_ground g ON g.id = r.ground_id
            LEFT JOIN cst_academy a ON a.id = g.academy_id
            LEFT JOIN cst_branch b ON b.id = g.branch_id
            ${requestWhere}
            ORDER BY r.booking_date ASC, r.start_time ASC
            `,
            requestParams
        );

        return NextResponse.json({
            success: true,
            confirmedBookings,
            bookingRequests,
        });
    } catch (error) {
        console.error("PUBLIC GROUND AVAILABILITY ERROR:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Failed to load ground availability",
            },
            { status: 500 }
        );
    }
}
