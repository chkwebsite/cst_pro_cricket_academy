"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Calendar, Clock, RefreshCw, Search } from "lucide-react";
import {
    EXTERNAL_BOOKING_STATUS_OPTIONS,
    formatDateShort,
    formatTime12h,
    getExternalBookingBadgeClass,
} from "../external-grounds/statusBadge";

export default function ExternalGroundHistoryPage() {
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [expandedId, setExpandedId] = useState(null);
    const [logsByBooking, setLogsByBooking] = useState({});

    const loadHistory = useCallback(async () => {
        try {
            setLoading(true);
            setError("");
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (statusFilter !== "all") params.set("booking_status", statusFilter);
            if (fromDate) params.set("from_date", fromDate);
            if (toDate) params.set("to_date", toDate);

            const res = await fetch(`/api/external-ground-bookings?${params.toString()}`, { cache: "no-store" });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Failed to load booking history");
            setBookings(Array.isArray(json.bookings) ? json.bookings : []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [search, statusFilter, fromDate, toDate]);

    useEffect(() => {
        loadHistory();
    }, [loadHistory]);

    const toggleLogs = async (bookingId) => {
        if (expandedId === bookingId) {
            setExpandedId(null);
            return;
        }
        setExpandedId(bookingId);
        if (!logsByBooking[bookingId]) {
            try {
                const res = await fetch(`/api/external-ground-bookings/${bookingId}/logs`, { cache: "no-store" });
                const json = await res.json();
                if (res.ok) {
                    setLogsByBooking((prev) => ({ ...prev, [bookingId]: json.logs || [] }));
                }
            } catch {
                // ignore
            }
        }
    };

    return (
        <div className="container-fluid py-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <div>
                    <h4 className="fw-bold mb-1">External Ground Booking History</h4>
                    <p className="text-muted small mb-0">
                        Complete historical record of all external ground booking requests and status changes.
                    </p>
                </div>
                <div className="d-flex gap-2">
                    <Link href="/next_panel/external-ground-bookings" className="btn btn-outline-primary btn-sm">
                        Active Requests
                    </Link>
                    <button type="button" className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1" onClick={loadHistory}>
                        <RefreshCw size={14} /> Refresh
                    </button>
                </div>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}

            <div className="card border-0 shadow-sm mb-3">
                <div className="card-body">
                    <div className="row g-2 align-items-end">
                        <div className="col-md-4">
                            <label className="form-label small fw-semibold mb-1">Search</label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-white"><Search size={14} /></span>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Booking ref, academy, ground, match..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="col-md-3">
                            <label className="form-label small fw-semibold mb-1">Status</label>
                            <select className="form-select form-select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="all">All Statuses</option>
                                {EXTERNAL_BOOKING_STATUS_OPTIONS.map((st) => (
                                    <option key={st} value={st}>{st}</option>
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
                        <div className="col-md-1">
                            <button
                                type="button"
                                className="btn btn-outline-secondary btn-sm w-100"
                                onClick={() => {
                                    setSearch("");
                                    setStatusFilter("all");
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

            <div className="card border-0 shadow-sm">
                <div className="card-body p-0">
                    {loading ? (
                        <div className="text-center py-5 text-muted">Loading booking history...</div>
                    ) : bookings.length === 0 ? (
                        <div className="text-center py-5 text-muted">No historical bookings found.</div>
                    ) : (
                        <div className="table-responsive">
                            <table className="table table-hover align-middle mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th>Booking Ref</th>
                                        <th>Academy / Branch</th>
                                        <th>Ground</th>
                                        <th>Match</th>
                                        <th>Slot</th>
                                        <th>Status & Remarks</th>
                                        <th>Managed By</th>
                                        <th className="text-end">Timeline</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {bookings.map((b) => (
                                        <>
                                            <tr key={b.id}>
                                                <td className="fw-semibold">{b.booking_reference}</td>
                                                <td>
                                                    <div>{b.academy_name}</div>
                                                    <small className="text-muted">{b.branch_name || "Main Branch"}</small>
                                                </td>
                                                <td>{b.ground_name}</td>
                                                <td>{b.match_no || (b.match_id ? `Match #${b.match_id}` : "—")}</td>
                                                <td className="small">
                                                    <div><Calendar size={12} className="me-1" />{formatDateShort(b.booking_date)}</div>
                                                    <div className="text-muted"><Clock size={12} className="me-1" />{formatTime12h(b.start_time)} – {formatTime12h(b.end_time)}</div>
                                                </td>
                                                <td>
                                                    <span className={`badge ${getExternalBookingBadgeClass(b.booking_status)}`}>
                                                        {b.booking_status}
                                                    </span>
                                                    {(b.rejection_reason || b.management_remarks) && (
                                                        <div className="small text-muted mt-1" style={{ maxWidth: 220 }}>
                                                            {b.rejection_reason || b.management_remarks}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="small">{b.managed_by_name || "—"}</td>
                                                <td className="text-end">
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-secondary"
                                                        onClick={() => toggleLogs(b.id)}
                                                    >
                                                        {expandedId === b.id ? "Hide Logs" : "View Logs"}
                                                    </button>
                                                </td>
                                            </tr>
                                            {expandedId === b.id && (
                                                <tr key={`logs-${b.id}`} className="table-light">
                                                    <td colSpan={8} className="p-3">
                                                        <div className="small fw-bold mb-2">Status Transition History ({b.booking_reference})</div>
                                                        {(logsByBooking[b.id] || []).length === 0 ? (
                                                            <div className="small text-muted">Loading logs...</div>
                                                        ) : (
                                                            <ul className="list-group list-group-flush">
                                                                {logsByBooking[b.id].map((log) => (
                                                                    <li key={log.id} className="list-group-item bg-transparent px-0 py-1 small d-flex justify-content-between">
                                                                        <span>
                                                                            {log.old_status ? `${log.old_status} → ` : ""}
                                                                            <strong>{log.new_status}</strong>
                                                                            {log.remarks ? ` · ${log.remarks}` : ""}
                                                                        </span>
                                                                        <span className="text-muted">
                                                                            {log.updated_by_name || "System"} ({String(log.created_at || "").replace("T", " ").slice(0, 19)})
                                                                        </span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </td>
                                                </tr>
                                            )}
                                        </>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
