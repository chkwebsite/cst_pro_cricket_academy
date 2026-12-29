/**
 * Working-day delivery estimate calculation (3-5 working days).
 * Excludes Sundays and configured academy holidays.
 */

export function formatYmd(dateObj) {
    const d = new Date(dateObj);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

export function formatShortHumanDate(ymdOrDate) {
    if (!ymdOrDate) return "";
    const d =
        typeof ymdOrDate === "string"
            ? new Date(ymdOrDate.includes("T") ? ymdOrDate : `${ymdOrDate}T00:00:00`)
            : new Date(ymdOrDate);
    if (Number.isNaN(d.getTime())) return String(ymdOrDate);
    return d.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

/**
 * Computes 3-5 working days date range from `startDate`, excluding Sundays
 * and any YYYY-MM-DD strings present in `holidays`.
 */
export function computeWorkingDaysEstimate(
    startDate = new Date(),
    holidays = [],
    minWorkingDays = 3,
    maxWorkingDays = 5
) {
    const holidaySet = new Set(
        (Array.isArray(holidays) ? holidays : [])
            .map((h) => String(h || "").slice(0, 10))
            .filter(Boolean)
    );

    const cursor = new Date(startDate);
    cursor.setHours(0, 0, 0, 0);

    let count = 0;
    let minDate = null;
    let maxDate = null;
    let safety = 0;

    while (count < maxWorkingDays && safety < 60) {
        safety += 1;
        cursor.setDate(cursor.getDate() + 1);
        const dayOfWeek = cursor.getDay(); // 0 = Sunday
        const ymd = formatYmd(cursor);
        if (dayOfWeek === 0 || holidaySet.has(ymd)) {
            continue;
        }
        count += 1;
        if (count === minWorkingDays) {
            minDate = ymd;
        }
        if (count === maxWorkingDays) {
            maxDate = ymd;
        }
    }

    const fallbackMin = minDate || formatYmd(cursor);
    const fallbackMax = maxDate || fallbackMin;
    const minHuman = formatShortHumanDate(fallbackMin);
    const maxHuman = formatShortHumanDate(fallbackMax);

    return {
        min_working_days: minWorkingDays,
        max_working_days: maxWorkingDays,
        estimated_delivery_min_date: fallbackMin,
        estimated_delivery_max_date: fallbackMax,
        estimated_delivery_date: fallbackMax,
        estimated_delivery_label: `3–5 Working Days (${minHuman} – ${maxHuman})`,
        message: "Your order will be delivered or available for collection within 3–5 working days.",
        excluded_holidays: Array.from(holidaySet),
    };
}

/**
 * Fetches configured active academy holidays from `cst_academy_holidays`
 * and returns the computed 3-5 working-day delivery estimate.
 */
export async function getServerDeliveryEstimate(connectionOrPool, academyId = null, baseDate = new Date()) {
    const holidayDates = [];
    try {
        const startYmd = formatYmd(baseDate);
        const endCursor = new Date(baseDate);
        endCursor.setDate(endCursor.getDate() + 30);
        const endYmd = formatYmd(endCursor);

        let sql = `
            SELECT holiday_date
            FROM cst_academy_holidays
            WHERE is_deleted = 0
              AND status = 1
              AND holiday_date BETWEEN ? AND ?
        `;
        const params = [startYmd, endYmd];

        if (academyId) {
            sql += ` AND (academy_id = ? OR academy_id IS NULL)`;
            params.push(Number(academyId));
        } else {
            sql += ` AND academy_id IS NULL`;
        }

        const [rows] = await connectionOrPool.query(sql, params);
        if (Array.isArray(rows)) {
            for (const row of rows) {
                if (row?.holiday_date) {
                    holidayDates.push(String(row.holiday_date).slice(0, 10));
                }
            }
        }
    } catch (_) {
        // Fallback smoothly to Sunday exclusion if table not yet queried
    }

    return computeWorkingDaysEstimate(baseDate, holidayDates, 3, 5);
}
