"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import {
    EXTERNAL_BOOKING_STATUS_OPTIONS,
    formatDateShort,
    formatTime12h,
    getExternalBookingBadgeClass,
} from "../external-grounds/statusBadge";

export default function ExternalGroundReportsPage() {
    const [bookings, setBookings] = useState([]);
    const [academies, setAcademies] = useState([]);
    const [grounds, setGrounds] = useState([]);
    const [academyId, setAcademyId] = useState("");
    const [groundId, setGroundId] = useState("");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        Promise.allSettled([
            fetch("/api/academies").then((r) => r.json()),
            fetch("/api/external-grounds?status=all").then((r) => r.json()),
        ]).then(([aRes, gRes]) => {
            if (aRes.status === "fulfilled") setAcademies(aRes.value?.data || aRes.value?.academies || []);
            if (gRes.status === "fulfilled") setGrounds(gRes.value?.grounds || gRes.value?.data || []);
        });
    }, []);

    const loadReport = useCallback(async () => {
        try {
            setLoading(true);
            setError("");
            const params = new URLSearchParams();
            if (academyId) params.set("academy_id", academyId);
            if (groundId) params.set("external_ground_id", groundId);
            if (fromDate) params.set("from_date", fromDate);
            if (toDate) params.set("to_date", toDate);

            const res = await fetch(`/api/external-ground-bookings?${params.toString()}`, { cache: "no-store" });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Failed to load report");
            setBookings(Array.isArray(json.bookings) ? json.bookings : []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [academyId, groundId, fromDate, toDate]);

    useEffect(() => {
        loadReport();
    }, [loadReport]);

    const statusCounts = useMemo(() => {
        const counts = Object.fromEntries(EXTERNAL_BOOKING_STATUS_OPTIONS.map((s) => [s, 0]));
        for (const b of bookings) {
            const k = b.booking_status || "Pending";
            counts[k] = (counts[k] || 0) + 1;
        }
        return counts;
    }, [bookings]);

    const groundBreakdown = useMemo(() => {
        const map = new Map();
        for (const b of bookings) {
            const key = b.external_ground_id || b.ground_name || "Unknown";
            if (!map.has(key)) {
                map.set(key, {
                    ground_name: b.ground_name || `Ground #${key}`,
                    total: 0,
                    confirmed: 0,
                    pending: 0,
                    rejected: 0,
                    est_match_value: 0,
                });
            }
            const item = map.get(key);
            item.total += 1;
            if (b.booking_status === "Confirmed") {
                item.confirmed += 1;
                item.est_match_value += Number(b.match_charges || b.ground_charges || 0);
            } else if (b.booking_status === "Rejected") {
                item.rejected += 1;
            } else if (b.booking_status !== "Cancelled") {
                item.pending += 1;
            }
        }
        return Array.from(map.values()).sort((a, b) => b.total - a.total);
    }, [bookings]);

    const exportCsv = () => {
        const headers = [
            "Booking Ref",
            "Academy",
            "Branch",
            "Ground",
            "Match No",
            "Booking Date",
            "Start Time",
            "End Time",
            "Status",
            "Match Charges",
            "Remarks",
        ];
        const lines = [
            headers.join(","),
            ...bookings.map((b) =>
                [
                    b.booking_reference,
                    b.academy_name || "",
                    b.branch_name || "",
                    b.ground_name || "",
                    b.match_no || "",
                    b.booking_date || "",
                    b.start_time || "",
                    b.end_time || "",
                    b.booking_status || "",
                    b.match_charges || b.ground_charges || 0,
                    String(b.rejection_reason || b.management_remarks || "").replace(/"/g, '""'),
                ]
                    .map((val) => `"${val}"`)
                    .join(",")
            ),
        ];
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `external-ground-bookings-report-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="container-fluid py-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <div>
                    <h4 className="fw-bold mb-1">External Ground Booking Reports</h4>
                    <p className="text-muted small mb-0">
                        Cross-academy utilization, status distribution, and estimated external venue charges.
                    </p>
                </div>
                <div className="d-flex gap-2">
                    <button type="button" className="btn btn-success btn-sm d-flex align-items-center gap-1" onClick={exportCsv} disabled={bookings.length === 0}>
                        <Download size={14} /> Export CSV
                    </button>
                    <button type="button" className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1" onClick={loadReport}>
                        <RefreshCw size={14} /> Refresh
                    </button>
                </div>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}

            <div className="card border-0 shadow-sm mb-3">
                <div className="card-body">
                    <div className="row g-2 align-items-end">
                        <div className="col-md-3">
                            <label className="form-label small fw-semibold mb-1">Academy</label>
                            <select className="form-select form-select-sm" value={academyId} onChange={(e) => setAcademyId(e.target.value)}>
                                <option value="">All Academies</option>
                                {academies.map((a) => (
                                    <option key={a.id} value={a.id}>{a.academy_name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-md-3">
                            <label className="form-label small fw-semibold mb-1">External Ground</label>
                            <select className="form-select form-select-sm" value={groundId} onChange={(e) => setGroundId(e.target.value)}>
                                <option value="">All Grounds</option>
                                {grounds.map((g) => (
                                    <option key={g.id} value={g.id}>{g.ground_name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-md-2">
                            <label className="form-label small fw-semibold mb-1">From Date</label>
                            <input type="date" className="form-control form-control-sm" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                        </div>
                        <div className="col-md-2">
                            <label className="form-label small fw-semibold mb-1">To Date</label>
                            <input type="date" className="form-control form-control-sm" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                        </div>
                        <div className="col-md-2">
                            <button
                                type="button"
                                className="btn btn-outline-secondary btn-sm w-100"
                                onClick={() => {
                                    setAcademyId("");
                                    setGroundId("");
                                    setFromDate("");
                                    setToDate("");
                                }}
                            >
                                Reset
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="row g-2 mb-3">
                {EXTERNAL_BOOKING_STATUS_OPTIONS.map((st) => (
                    <div key={st} className="col-6 col-md">
                        <div className="card border-0 shadow-sm h-100">
                            <div className="card-body py-2 px-3">
                                <span className={`badge ${getExternalBookingBadgeClass(st)} mb-1`}>{st}</span>
                                <div className="fs-4 fw-bold">{statusCounts[st] || 0}</div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            <div className="row g-3">
                <div className="col-lg-5">
                    <div className="card border-0 shadow-sm h-100">
                        <div className="card-header bg-white fw-bold">Ground Utilization Breakdown</div>
                        <div className="card-body p-0">
                            {loading ? (
                                <div className="text-center py-4 text-muted">Loading...</div>
                            ) : groundBreakdown.length === 0 ? (
                                <div className="text-center py-4 text-muted">No data for selected filters.</div>
                            ) : (
                                <div className="table-responsive">
                                    <table className="table table-sm align-middle mb-0">
                                        <thead className="table-light">
                                            <tr>
                                                <th>Ground</th>
                                                <th className="text-center">Total</th>
                                                <th className="text-center">Confirmed</th>
                                                <th className="text-end">Confirmed Value</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {groundBreakdown.map((item) => (
                                                <tr key={item.ground_name}>
                                                    <td className="fw-medium">{item.ground_name}</td>
                                                    <td className="text-center">{item.total}</td>
                                                    <td className="text-center text-success fw-bold">{item.confirmed}</td>
                                                    <td className="text-end">₹{item.est_match_value.toLocaleString("en-IN")}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="col-lg-7">
                    <div className="card border-0 shadow-sm h-100">
                        <div className="card-header bg-white fw-bold">Detailed Bookings ({bookings.length})</div>
                        <div className="card-body p-0">
                            <div className="table-responsive" style={{ maxHeight: 420 }}>
                                <table className="table table-sm table-hover align-middle mb-0">
                                    <thead className="table-light">
                                        <tr>
                                            <th>Ref</th>
                                            <th>Academy</th>
                                            <th>Ground</th>
                                            <th>Date & Slot</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {bookings.map((b) => (
                                            <tr key={b.id}>
                                                <td className="small fw-semibold">{b.booking_reference}</td>
                                                <td className="small">{b.academy_name}{b.branch_name ? ` (${b.branch_name})` : ""}</td>
                                                <td className="small">{b.ground_name}</td>
                                                <td className="small">
                                                    {formatDateShort(b.booking_date)} · {formatTime12h(b.start_time)}–{formatTime12h(b.end_time)}
                                                </td>
                                                <td>
                                                    <span className={`badge ${getExternalBookingBadgeClass(b.booking_status)}`}>
                                                        {b.booking_status}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
