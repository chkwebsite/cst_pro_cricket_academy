export const EXTERNAL_BOOKING_STATUS_OPTIONS = [
    "Pending",
    "Under Review",
    "Contacting Ground Owner",
    "Availability Confirmed",
    "Confirmed",
    "Rejected",
    "Cancelled",
];

export function getExternalBookingBadgeClass(status) {
    switch (String(status || "").trim()) {
        case "Pending":
            return "bg-warning text-dark";
        case "Under Review":
            return "bg-primary text-white";
        case "Contacting Ground Owner":
            return "bg-primary-subtle text-primary border border-primary-subtle";
        case "Availability Confirmed":
            return "bg-info text-dark";
        case "Confirmed":
            return "bg-success text-white";
        case "Rejected":
            return "bg-danger text-white";
        case "Cancelled":
            return "bg-secondary text-white";
        default:
            return "bg-secondary text-white";
    }
}

export function formatTime12h(value) {
    const s = String(value || "").trim();
    if (!s) return "";
    const parts = s.split(":");
    if (parts.length < 2) return s;
    const h = Number(parts[0]);
    const m = parts[1].padStart(2, "0");
    if (!Number.isFinite(h)) return s;
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 || 12;
    return `${String(h12).padStart(2, "0")}:${m} ${ampm}`;
}

export function formatDateShort(value) {
    if (!value) return "—";
    const s = String(value).slice(0, 10);
    const parsed = new Date(`${s}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return s;
    return parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}
