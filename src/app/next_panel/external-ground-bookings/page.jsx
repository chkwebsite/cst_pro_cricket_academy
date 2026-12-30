"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    Calendar,
    Clock,
    Eye,
    MapPin,
    Phone,
    RefreshCw,
    Search,
    X,
} from "lucide-react";
import {
    EXTERNAL_BOOKING_STATUS_OPTIONS,
    formatDateShort,
    formatTime12h,
    getExternalBookingBadgeClass,
} from "../external-grounds/statusBadge";

export default function ExternalGroundBookingsPage() {
    const [bookings, setBookings] = useState([]);
    const [summary, setSummary] = useState({ total: 0, pending: 0, in_progress: 0, confirmed: 0, rejected: 0, cancelled: 0 });
    const [academies, setAcademies] = useState([]);
    const [branches, setBranches] = useState([]);
    const [grounds, setGrounds] = useState([]);

    const [academyId, setAcademyId] = useState("");
    const [branchId, setBranchId] = useState("");
    const [groundId, setGroundId] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [bookingDate, setBookingDate] = useState("");
    const [search, setSearch] = useState("");

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [toast, setToast] = useState("");

    // Modal state
    const [activeBooking, setActiveBooking] = useState(null);
    const [activeLogs, setActiveLogs] = useState([]);
    const [competingConflicts, setCompetingConflicts] = useState([]);
    const [modalLoading, setModalLoading] = useState(false);
    const [nextStatus, setNextStatus] = useState("");
    const [remarksInput, setRemarksInput] = useState("");
    const [rejectionInput, setRejectionInput] = useState("");
    const [updating, setUpdating] = useState(false);
    const [modalError, setModalError] = useState("");

    useEffect(() => {
        Promise.allSettled([
            fetch("/api/academies").then((r) => r.json()),
            fetch("/api/branch").then((r) => r.json()),
            fetch("/api/external-grounds?status=all").then((r) => r.json()),
        ]).then(([aRes, bRes, gRes]) => {
            if (aRes.status === "fulfilled") {
                setAcademies(aRes.value?.data || aRes.value?.academies || []);
            }
            if (bRes.status === "fulfilled") {
                setBranches(bRes.value?.data || bRes.value?.branches || []);
            }
            if (gRes.status === "fulfilled") {
                setGrounds(gRes.value?.grounds || gRes.value?.data || []);
            }
        });
    }, []);

    const loadBookings = useCallback(async () => {
        try {
            setLoading(true);
            setError("");
            const params = new URLSearchParams();
            if (academyId) params.set("academy_id", academyId);
            if (branchId) params.set("branch_id", branchId);
            if (groundId) params.set("external_ground_id", groundId);
            if (statusFilter && statusFilter !== "all") params.set("booking_status", statusFilter);
            if (bookingDate) params.set("booking_date", bookingDate);
            if (search.trim()) params.set("search", search.trim());

            const res = await fetch(`/api/external-ground-bookings?${params.toString()}`, { cache: "no-store" });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Failed to load booking requests");
            setBookings(Array.isArray(json.bookings) ? json.bookings : []);
            if (json.summary) setSummary(json.summary);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [academyId, branchId, groundId, statusFilter, bookingDate, search]);

    useEffect(() => {
        loadBookings();
    }, [loadBookings]);

    const openBookingModal = useCallback(async (bookingId) => {
        try {
            setModalLoading(true);
            setModalError("");
            const res = await fetch(`/api/external-ground-bookings/${bookingId}`, { cache: "no-store" });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Failed to load booking details");
            const b = json.booking;
            setActiveBooking(b);
            setActiveLogs(Array.isArray(json.logs) ? json.logs : []);
            setCompetingConflicts(Array.isArray(json.competing_conflicts) ? json.competing_conflicts : []);
            setNextStatus(b.booking_status || "Pending");
            setRemarksInput(b.management_remarks || "");
            setRejectionInput(b.rejection_reason || "");
        } catch (err) {
            setError(err.message);
        } finally {
            setModalLoading(false);
        }
    }, []);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const urlId = new URLSearchParams(window.location.search).get("bookingId");
        if (urlId) openBookingModal(urlId);
    }, [openBookingModal]);

    const handleStatusSave = async (e) => {
        e.preventDefault();
        if (!activeBooking) return;
        setModalError("");

        if (nextStatus === "Rejected" && !rejectionInput.trim() && !remarksInput.trim()) {
            setModalError("Rejection reason is required when rejecting a booking request.");
            return;
        }

        try {
            setUpdating(true);
            const res = await fetch(`/api/external-ground-bookings/${activeBooking.id}/status`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    booking_status: nextStatus,
                    management_remarks: remarksInput.trim() || null,
                    rejection_reason: rejectionInput.trim() || null,
                }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Failed to update booking status");

            setActiveBooking(json.booking);
            setActiveLogs(Array.isArray(json.logs) ? json.logs : []);
            setToast(`Booking ${json.booking.booking_reference} updated to ${json.booking.booking_status} (match status synchronized).`);
            window.dispatchEvent(new CustomEvent("player-notifications-updated"));
            await loadBookings();
        } catch (err) {
            setModalError(err.message);
        } finally {
            setUpdating(false);
        }
    };

    const filteredBranches = branches.filter((b) => !academyId || Number(b.academy_id) === Number(academyId));

    return (
        <div className="container-fluid py-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <div>
                    <h4 className="fw-bold mb-1">External Ground Booking Requests</h4>
                    <p className="text-muted small mb-0">
                        Review academy ground requests, verify owner availability, and synchronize status with matches.
                    </p>
                </div>
                <div className="d-flex gap-2">
                    <Link href="/next_panel/external-grounds" className="btn btn-outline-primary btn-sm">
                        External Ground Master
                    </Link>
                    <button type="button" className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1" onClick={loadBookings}>
                        <RefreshCw size={14} /> Refresh
                    </button>
                </div>
            </div>

            {toast && (
                <div className="alert alert-success alert-dismissible fade show">
                    {toast}
                    <button type="button" className="btn-close" onClick={() => setToast("")} />
                </div>
            )}
            {error && <div className="alert alert-danger">{error}</div>}

            {/* Summary KPI Cards */}
            <div className="row g-3 mb-3">
                {[
                    { label: "Total Requests", value: summary.total, cls: "border-primary text-primary" },
                    { label: "Pending Review", value: summary.pending, cls: "border-warning text-warning" },
                    { label: "In Verification", value: summary.in_progress, cls: "border-info text-info" },
                    { label: "Confirmed", value: summary.confirmed, cls: "border-success text-success" },
                    { label: "Rejected / Cancelled", value: Number(summary.rejected || 0) + Number(summary.cancelled || 0), cls: "border-danger text-danger" },
                ].map((card) => (
                    <div key={card.label} className="col-6 col-md">
                        <div className={`card border-0 border-start border-4 shadow-sm ${card.cls}`}>
                            <div className="card-body py-2 px-3">
                                <div className="small text-muted">{card.label}</div>
                                <div className="fs-4 fw-bold text-dark">{Number(card.value || 0)}</div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Filters */}
            <div className="card border-0 shadow-sm mb-3">
                <div className="card-body">
                    <div className="row g-2 align-items-end">
                        <div className="col-12 col-sm-6 col-md-4 col-xl-2">
                            <label className="form-label small fw-semibold mb-1">Search Ref / Ground / Match</label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-white"><Search size={14} /></span>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="EGB-..., ground, match..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="col-6 col-sm-6 col-md-4 col-xl-2">
                            <label className="form-label small fw-semibold mb-1">Academy</label>
                            <select
                                className="form-select form-select-sm"
                                value={academyId}
                                onChange={(e) => {
                                    setAcademyId(e.target.value);
                                    setBranchId("");
                                }}
                            >
                                <option value="">All Academies</option>
                                {academies.map((a) => (
                                    <option key={a.id} value={a.id}>{a.academy_name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-6 col-sm-6 col-md-4 col-xl-2">
                            <label className="form-label small fw-semibold mb-1">Branch</label>
                            <select className="form-select form-select-sm" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                                <option value="">All Branches</option>
                                {filteredBranches.map((b) => (
                                    <option key={b.id} value={b.id}>{b.branch_name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-6 col-sm-6 col-md-4 col-xl-2">
                            <label className="form-label small fw-semibold mb-1">External Ground</label>
                            <select className="form-select form-select-sm" value={groundId} onChange={(e) => setGroundId(e.target.value)}>
                                <option value="">All Grounds</option>
                                {grounds.map((g) => (
                                    <option key={g.id} value={g.id}>{g.ground_name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-6 col-sm-6 col-md-4 col-xl-2">
                            <label className="form-label small fw-semibold mb-1">Status</label>
                            <select className="form-select form-select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="all">All Statuses</option>
                                {EXTERNAL_BOOKING_STATUS_OPTIONS.map((st) => (
                                    <option key={st} value={st}>{st}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-6 col-sm-6 col-md-4 col-xl-2">
                            <label className="form-label small fw-semibold mb-1">Booking Date</label>
                            <input type="date" className="form-control form-control-sm" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Bookings Table */}
            <div className="card border-0 shadow-sm">
                <div className="card-body p-0">
                    {loading ? (
                        <div className="text-center py-5 text-muted">Loading booking requests...</div>
                    ) : bookings.length === 0 ? (
                        <div className="text-center py-5 text-muted">No external ground booking requests match the current filters.</div>
                    ) : (
                        <div className="table-responsive">
                            <table className="table table-hover align-middle mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th>Booking Ref</th>
                                        <th>Academy & Branch</th>
                                        <th>Match</th>
                                        <th>External Ground</th>
                                        <th>Date & Time Slot</th>
                                        <th>Requested By</th>
                                        <th>Status</th>
                                        <th className="text-end">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {bookings.map((b) => (
                                        <tr key={b.id}>
                                            <td>
                                                <div className="fw-bold text-primary">{b.booking_reference}</div>
                                                <small className="text-muted">{formatDateShort(b.created_at)}</small>
                                            </td>
                                            <td>
                                                <div className="fw-semibold">{b.academy_name || "—"}</div>
                                                <small className="text-muted">{b.branch_name || "All / Main"}</small>
                                            </td>
                                            <td>
                                                <div>{b.match_no || (b.match_id ? `Match #${b.match_id}` : "—")}</div>
                                                {b.tournament_name && <small className="text-muted">{b.tournament_name}</small>}
                                            </td>
                                            <td>
                                                <div className="fw-medium">{b.ground_name}</div>
                                                <small className="text-muted">{b.ground_city || b.ground_address}</small>
                                            </td>
                                            <td>
                                                <div className="small fw-semibold">
                                                    <Calendar size={12} className="me-1" />{formatDateShort(b.booking_date)}
                                                </div>
                                                <div className="small text-muted">
                                                    <Clock size={12} className="me-1" />
                                                    {formatTime12h(b.start_time)} – {formatTime12h(b.end_time)}
                                                </div>
                                            </td>
                                            <td>
                                                <div className="small">{b.requested_by_name || "Admin"}</div>
                                                {b.requested_by_email && <div className="small text-muted">{b.requested_by_email}</div>}
                                            </td>
                                            <td>
                                                <span className={`badge ${getExternalBookingBadgeClass(b.booking_status)}`}>
                                                    {b.booking_status}
                                                </span>
                                            </td>
                                            <td className="text-end">
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
                                                    onClick={() => openBookingModal(b.id)}
                                                >
                                                    <Eye size={14} /> Manage
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Detail + Status Management Modal */}
            {(activeBooking || modalLoading) && (
                <div className="modal show d-block" style={{ backgroundColor: "rgba(0,0,0,0.5)" }} role="dialog">
                    <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title fw-bold">
                                    {activeBooking ? `Booking Request ${activeBooking.booking_reference}` : "Loading..."}
                                </h5>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-light"
                                    onClick={() => {
                                        setActiveBooking(null);
                                        setModalError("");
                                    }}
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <div className="modal-body">
                                {modalLoading && !activeBooking ? (
                                    <div className="text-center py-4">Loading booking details...</div>
                                ) : activeBooking && (
                                    <>
                                        {competingConflicts.length > 0 && (
                                            <div className="alert alert-warning d-flex gap-2 align-items-start">
                                                <AlertTriangle size={18} className="mt-1 flex-shrink-0" />
                                                <div>
                                                    <div className="fw-bold">Overlapping Reservation Alert</div>
                                                    <div className="small">
                                                        {competingConflicts.map((c) => (
                                                            <div key={c.id}>
                                                                {c.booking_reference} · {c.academy_name}{c.branch_name ? ` (${c.branch_name})` : ""} · {formatTime12h(c.start_time)} – {formatTime12h(c.end_time)} · <strong>{c.booking_status}</strong>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        <div className="row g-3 mb-4">
                                            <div className="col-md-4">
                                                <div className="border rounded p-3 h-100 bg-light">
                                                    <h6 className="fw-bold text-primary mb-2">Academy & Match</h6>
                                                    <p className="small mb-1"><strong>Academy:</strong> {activeBooking.academy_name || "—"}</p>
                                                    <p className="small mb-1"><strong>Branch:</strong> {activeBooking.branch_name || "Main Branch"}</p>
                                                    <p className="small mb-1"><strong>Match:</strong> {activeBooking.match_no || `#${activeBooking.match_id || "—"}`} ({activeBooking.match_type || "Match"})</p>
                                                    {activeBooking.tournament_name && (
                                                        <p className="small mb-1"><strong>Tournament:</strong> {activeBooking.tournament_name}</p>
                                                    )}
                                                    <p className="small mb-1"><strong>Slot:</strong> {formatDateShort(activeBooking.booking_date)} · {formatTime12h(activeBooking.start_time)} – {formatTime12h(activeBooking.end_time)}</p>
                                                    <p className="small mb-0"><strong>Requested By:</strong> {activeBooking.requested_by_name || "Admin"}</p>
                                                </div>
                                            </div>

                                            <div className="col-md-4">
                                                <div className="border rounded p-3 h-100 bg-light">
                                                    <h6 className="fw-bold text-primary mb-2">Ground & Owner Contact</h6>
                                                    <p className="small mb-1"><strong>Ground:</strong> {activeBooking.ground_name} ({activeBooking.ground_code})</p>
                                                    <p className="small mb-1"><strong>Owner:</strong> {activeBooking.owner_name}</p>
                                                    <p className="small mb-1">
                                                        <Phone size={12} className="me-1" />
                                                        <a href={`tel:${activeBooking.owner_mobile}`}>{activeBooking.owner_mobile}</a>
                                                        {activeBooking.alternate_mobile ? ` / ${activeBooking.alternate_mobile}` : ""}
                                                    </p>
                                                    {activeBooking.owner_email && (
                                                        <p className="small mb-1"><strong>Email:</strong> {activeBooking.owner_email}</p>
                                                    )}
                                                    <p className="small mb-1">
                                                        <MapPin size={12} className="me-1" />
                                                        {activeBooking.ground_address}
                                                    </p>
                                                    <p className="small mb-0">
                                                        <strong>Charges:</strong> Match ₹{Number(activeBooking.match_charges || activeBooking.ground_charges || 0).toLocaleString("en-IN")} · Hourly ₹{Number(activeBooking.hourly_charges || 0).toLocaleString("en-IN")}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="col-md-4">
                                                <form onSubmit={handleStatusSave} className="border rounded p-3 h-100">
                                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                                        <h6 className="fw-bold text-primary mb-0">Update Booking Status</h6>
                                                        <span className={`badge ${getExternalBookingBadgeClass(activeBooking.booking_status)}`}>
                                                            {activeBooking.booking_status}
                                                        </span>
                                                    </div>

                                                    {modalError && <div className="alert alert-danger py-2 small">{modalError}</div>}

                                                    <div className="mb-2">
                                                        <label className="form-label small fw-semibold mb-1">New Booking Status</label>
                                                        <select
                                                            className="form-select form-select-sm"
                                                            value={nextStatus}
                                                            onChange={(e) => setNextStatus(e.target.value)}
                                                        >
                                                            {EXTERNAL_BOOKING_STATUS_OPTIONS.map((st) => (
                                                                <option key={st} value={st}>{st}</option>
                                                            ))}
                                                        </select>
                                                    </div>

                                                    <div className="mb-2">
                                                        <label className="form-label small fw-semibold mb-1">Management Remarks</label>
                                                        <textarea
                                                            rows={2}
                                                            className="form-control form-control-sm"
                                                            value={remarksInput}
                                                            onChange={(e) => setRemarksInput(e.target.value)}
                                                            placeholder="Notes from call with ground owner..."
                                                        />
                                                    </div>

                                                    {nextStatus === "Rejected" && (
                                                        <div className="mb-2">
                                                            <label className="form-label small fw-semibold mb-1 text-danger">
                                                                Rejection Reason <span className="text-danger">*</span>
                                                            </label>
                                                            <textarea
                                                                rows={2}
                                                                className="form-control form-control-sm border-danger"
                                                                value={rejectionInput}
                                                                onChange={(e) => setRejectionInput(e.target.value)}
                                                                placeholder="Explain why booking was rejected (shown on match details)..."
                                                                required
                                                            />
                                                        </div>
                                                    )}

                                                    <button type="submit" className="btn btn-primary btn-sm w-100 mt-2" disabled={updating}>
                                                        {updating ? "Updating & Syncing Match..." : "Save Status Update"}
                                                    </button>
                                                </form>
                                            </div>
                                        </div>

                                        <h6 className="fw-bold mb-2">Booking Activity Timeline</h6>
                                        {activeLogs.length === 0 ? (
                                            <p className="text-muted small mb-0">No status transitions logged yet.</p>
                                        ) : (
                                            <div className="table-responsive">
                                                <table className="table table-sm table-bordered mb-0">
                                                    <thead className="table-light">
                                                        <tr>
                                                            <th>Timestamp</th>
                                                            <th>Transition</th>
                                                            <th>Updated By</th>
                                                            <th>Remarks</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {activeLogs.map((log) => (
                                                            <tr key={log.id}>
                                                                <td className="small">{String(log.created_at || "").replace("T", " ").slice(0, 19)}</td>
                                                                <td className="small">
                                                                    {log.old_status ? <span className="text-muted">{log.old_status} → </span> : null}
                                                                    <span className={`badge ${getExternalBookingBadgeClass(log.new_status)}`}>
                                                                        {log.new_status}
                                                                    </span>
                                                                </td>
                                                                <td className="small">{log.updated_by_name || "System"}</td>
                                                                <td className="small">{log.remarks || "—"}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
