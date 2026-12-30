"use client";

import { useEffect, useState } from "react";
import {
    Building2,
    CheckCircle2,
    Clock,
    IndianRupee,
    QrCode,
    RefreshCw,
    Search,
    SearchSlash,
    ShoppingBag,
    ShieldCheck,
    XCircle,
} from "lucide-react";
import { useUser } from "../components/UserContext";
import Pagination from "../components/Pagination";

function formatDateTime(val) {
    if (!val) return "—";
    const d = new Date(typeof val === "string" ? val.replace(" ", "T") : val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export default function QrReceiveAmountPage() {
    const { user } = useUser();
    const isSuperAdmin = Boolean(
        user?.isSuperAdmin ||
        Number(user?.role_id) === 1 ||
        String(user?.user_type || "").toLowerCase().includes("super")
    );

    const [items, setItems] = useState([]);
    const [summary, setSummary] = useState({
        total_count: 0,
        pending_count: 0,
        pending_amount: 0,
        approved_count: 0,
        approved_amount: 0,
        rejected_count: 0,
        rejected_amount: 0,
    });
    const [qrCodes, setQrCodes] = useState([]);
    const [academies, setAcademies] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);

    // Filters
    const [search, setSearch] = useState("");
    const [sourceFilter, setSourceFilter] = useState("ALL");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [academyFilter, setAcademyFilter] = useState("");
    const [qrFilter, setQrFilter] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [reloadCount, setReloadCount] = useState(0);
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;

    // Action modals
    const [actionTarget, setActionTarget] = useState(null);
    const [actionMode, setActionMode] = useState("approve"); // "approve" | "reject"
    const [remarksInput, setRemarksInput] = useState("");
    const [rejectionReason, setRejectionReason] = useState("");
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!isSuperAdmin) {
            setLoading(false);
            return;
        }
        let cancelled = false;

        async function loadQrPayments() {
            setLoading(true);
            setError(null);
            try {
                const params = new URLSearchParams();
                if (sourceFilter !== "ALL") params.set("source", sourceFilter);
                if (statusFilter !== "ALL") params.set("status", statusFilter);
                if (academyFilter) params.set("academy_id", academyFilter);
                if (qrFilter) params.set("qr_code_id", qrFilter);
                if (startDate) params.set("start_date", startDate);
                if (endDate) params.set("end_date", endDate);
                if (search.trim()) params.set("search", search.trim());

                const res = await fetch(`/api/qr-receive-payments?${params.toString()}`);
                const json = await res.json();
                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Failed to load QR payment records.");
                }

                if (!cancelled) {
                    setItems(json.data || []);
                    setSummary(json.summary || {});
                    setQrCodes(json.qrCodes || []);
                    setAcademies(json.academies || []);
                }
            } catch (err) {
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadQrPayments();
        return () => { cancelled = true; };
    }, [isSuperAdmin, sourceFilter, statusFilter, academyFilter, qrFilter, startDate, endDate, search, reloadCount]);

    useEffect(() => {
        setPage(1);
    }, [sourceFilter, statusFilter, academyFilter, qrFilter, startDate, endDate, search]);

    const totalPages = Math.ceil(items.length / PAGE_SIZE) || 1;
    const pagedItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const openActionModal = (item, mode) => {
        setActionTarget(item);
        setActionMode(mode);
        setRemarksInput(
            mode === "approve"
                ? `QR payment verified for ${item.reference_no}${item.utr_number ? ` (UTR: ${item.utr_number})` : ""}`
                : ""
        );
        setRejectionReason("");
    };

    const handleSubmitVerify = async (e) => {
        e.preventDefault();
        if (!actionTarget) return;

        if (actionMode === "reject" && !rejectionReason.trim()) {
            alert("Please enter a rejection reason.");
            return;
        }

        setSubmitting(true);
        try {
            let res;
            if (actionTarget.source_type === "SHOP_ORDER") {
                res = await fetch(`/api/orders/${actionTarget.record_id}/verify-payment`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        action: actionMode === "approve" ? "confirm" : "reject",
                        rejection_reason: actionMode === "reject" ? rejectionReason.trim() : undefined,
                        remarks: remarksInput.trim() || undefined,
                    }),
                });
            } else {
                res = await fetch("/api/subscription-payments/verify", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        payment_id: actionTarget.record_id,
                        action: actionMode === "approve" ? "approve" : "reject",
                        rejection_reason: actionMode === "reject" ? rejectionReason.trim() : "",
                        remarks: remarksInput.trim() || "",
                    }),
                });
            }

            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Verification action failed.");
            }

            setNotice(
                json.message ||
                `QR payment ${actionTarget.reference_no} ${actionMode === "approve" ? "approved" : "rejected"} successfully.`
            );
            setTimeout(() => setNotice(null), 4000);
            setActionTarget(null);
            setReloadCount((c) => c + 1);
        } catch (err) {
            alert(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    if (user && !isSuperAdmin) {
        return (
            <div className="container-fluid py-4">
                <div className="bg-white rounded-4 shadow-sm border p-5 text-center">
                    <QrCode size={44} className="text-danger mb-3" />
                    <h4 className="fw-bold text-dark">Super Admin Access Only</h4>
                    <p className="text-muted small mb-0">
                        QR Receive Amount &amp; Payment Verification are managed solely by Super Admin.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="container-fluid">
            {/* Header Banner */}
            <div className="bg-white rounded-4 shadow-sm p-4 mb-4 border">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                    <div className="d-flex align-items-center gap-2">
                        <div
                            className="rounded-3 d-inline-flex align-items-center justify-content-center p-2"
                            style={{ background: "#e0f2f1", color: "#063D43" }}
                        >
                            <QrCode size={24} />
                        </div>
                        <div>
                            <h3 className="mb-0 fw-bold text-dark">QR Receive Amount</h3>
                            <p className="text-muted small mb-0">
                                Unified Super Admin desk to review, approve, or reject all UPI / QR Code payments from Pro Store orders and Academy subscriptions.
                            </p>
                        </div>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                        <button
                            type="button"
                            className={`btn btn-sm ${statusFilter === "PENDING" ? "btn-warning" : "btn-outline-warning"} d-flex align-items-center gap-1 fw-semibold`}
                            onClick={() => setStatusFilter(statusFilter === "PENDING" ? "ALL" : "PENDING")}
                        >
                            <Clock size={15} />
                            <span>Pending Only ({summary.pending_count || 0})</span>
                        </button>
                        <button
                            type="button"
                            className="btn btn-outline-secondary d-flex align-items-center gap-1"
                            onClick={() => setReloadCount((c) => c + 1)}
                        >
                            <RefreshCw size={16} />
                            <span>Refresh</span>
                        </button>
                    </div>
                </div>

                {/* KPI Metrics */}
                <div className="row g-3 mt-3 pt-3 border-top">
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Approved QR Amount</div>
                                <div className="fs-4 fw-bold text-success">
                                    ₹{Number(summary.approved_amount || 0).toLocaleString("en-IN")}
                                </div>
                                <div className="small text-muted">{summary.approved_count || 0} payments</div>
                            </div>
                            <IndianRupee className="text-success opacity-75" size={26} />
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Pending Verification</div>
                                <div className="fs-4 fw-bold text-warning">
                                    ₹{Number(summary.pending_amount || 0).toLocaleString("en-IN")}
                                </div>
                                <div className="small text-muted">{summary.pending_count || 0} waiting review</div>
                            </div>
                            <Clock className="text-warning opacity-75" size={26} />
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Rejected QR Amount</div>
                                <div className="fs-4 fw-bold text-danger">
                                    ₹{Number(summary.rejected_amount || 0).toLocaleString("en-IN")}
                                </div>
                                <div className="small text-muted">{summary.rejected_count || 0} rejected</div>
                            </div>
                            <XCircle className="text-danger opacity-75" size={26} />
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Total QR Transactions</div>
                                <div className="fs-4 fw-bold text-dark">{summary.total_count || 0}</div>
                                <div className="small text-muted">Across Store &amp; SaaS</div>
                            </div>
                            <QrCode className="text-primary opacity-75" size={26} />
                        </div>
                    </div>
                </div>
            </div>

            {notice && (
                <div className="alert alert-success alert-dismissible fade show d-flex align-items-center gap-2" role="alert">
                    <CheckCircle2 size={18} />
                    <span>{notice}</span>
                    <button type="button" className="btn-close" onClick={() => setNotice(null)} aria-label="Close" />
                </div>
            )}

            {error && (
                <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
                    <XCircle size={18} />
                    <span>{error}</span>
                </div>
            )}

            {/* Filters Bar */}
            <div className="bg-white rounded-4 shadow-sm p-3 mb-3 border">
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <div className="input-group" style={{ maxWidth: "250px" }}>
                        <span className="input-group-text bg-light border-end-0">
                            <Search size={16} className="text-muted" />
                        </span>
                        <input
                            type="text"
                            className="form-control border-start-0"
                            placeholder="Search UTR, Order/Inv, payer..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>

                    <select
                        className="form-select"
                        value={sourceFilter}
                        onChange={(e) => setSourceFilter(e.target.value)}
                        style={{ maxWidth: "185px" }}
                    >
                        <option value="ALL">All QR Sources</option>
                        <option value="SHOP_ORDER">Pro Store Orders</option>
                        <option value="SUBSCRIPTION">Academy Subscriptions</option>
                    </select>

                    <select
                        className="form-select"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        style={{ maxWidth: "180px" }}
                    >
                        <option value="ALL">All Statuses</option>
                        <option value="PENDING">Pending Verification</option>
                        <option value="APPROVED">Approved / Paid</option>
                        <option value="REJECTED">Rejected</option>
                    </select>

                    <select
                        className="form-select"
                        value={academyFilter}
                        onChange={(e) => setAcademyFilter(e.target.value)}
                        style={{ maxWidth: "200px" }}
                    >
                        <option value="">All Academies</option>
                        {academies.map((a) => (
                            <option key={a.id} value={a.id}>{a.academy_name}</option>
                        ))}
                    </select>

                    <select
                        className="form-select"
                        value={qrFilter}
                        onChange={(e) => setQrFilter(e.target.value)}
                        style={{ maxWidth: "190px" }}
                    >
                        <option value="">All QR Codes</option>
                        {qrCodes.map((qr) => (
                            <option key={qr.id} value={qr.id}>
                                {qr.title || `QR #${qr.id}`} ({qr.upi_id || "UPI"})
                            </option>
                        ))}
                    </select>

                    <input
                        type="date"
                        className="form-control"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        style={{ maxWidth: "155px" }}
                        aria-label="Start Date"
                    />
                    <input
                        type="date"
                        className="form-control"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        style={{ maxWidth: "155px" }}
                        aria-label="End Date"
                    />

                    {(search || sourceFilter !== "ALL" || statusFilter !== "ALL" || academyFilter || qrFilter || startDate || endDate) && (
                        <button
                            type="button"
                            className="btn btn-outline-secondary d-flex align-items-center gap-1"
                            onClick={() => {
                                setSearch("");
                                setSourceFilter("ALL");
                                setStatusFilter("ALL");
                                setAcademyFilter("");
                                setQrFilter("");
                                setStartDate("");
                                setEndDate("");
                            }}
                        >
                            <SearchSlash size={16} />
                            <span>Reset</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Unified QR Payments Table */}
            <div className="bg-white rounded-4 shadow-sm border overflow-hidden">
                {loading ? (
                    <div className="text-center py-5">
                        <div className="spinner-border text-success" role="status" />
                        <p className="text-muted small mt-2 mb-0">Loading QR code payment records...</p>
                    </div>
                ) : items.length === 0 ? (
                    <div className="text-center py-5">
                        <QrCode size={48} className="text-muted opacity-50 mb-2" />
                        <h5 className="fw-semibold text-secondary">No QR Payment Records Found</h5>
                        <p className="text-muted small mb-0">
                            QR payments submitted for Pro Store orders or Academy Subscriptions will appear here.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="table-responsive">
                            <table className="table align-middle table-hover mb-0">
                                <thead className="table-light text-secondary small text-uppercase">
                                    <tr>
                                        <th style={{ width: "45px" }} className="text-center">#</th>
                                        <th style={{ width: "170px" }}>Actions</th>
                                        <th>Source &amp; Reference</th>
                                        <th>Academy / Payer</th>
                                        <th>QR Account</th>
                                        <th>UTR / Ref No</th>
                                        <th className="text-end">Amount</th>
                                        <th className="text-center">Status</th>
                                        <th>Date</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagedItems.map((item, idx) => {
                                        const isApproved = item.normalized_status === "APPROVED";
                                        const isRejected = item.normalized_status === "REJECTED";
                                        return (
                                            <tr key={item.record_uid}>
                                                <td className="text-center text-muted small">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                                                <td>
                                                    {item.can_verify ? (
                                                        <div className="d-flex align-items-center gap-1">
                                                            <button
                                                                type="button"
                                                                className="btn btn-success btn-sm d-inline-flex align-items-center gap-1"
                                                                onClick={() => openActionModal(item, "approve")}
                                                            >
                                                                <CheckCircle2 size={14} />
                                                                <span>Approve</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn btn-outline-danger btn-sm d-inline-flex align-items-center gap-1"
                                                                onClick={() => openActionModal(item, "reject")}
                                                            >
                                                                <XCircle size={14} />
                                                                <span>Reject</span>
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="small text-muted">
                                                            {item.is_cancelled
                                                                ? "Order Cancelled"
                                                                : item.verified_by_name
                                                                ? `By ${item.verified_by_name}`
                                                                : "Processed"}
                                                        </span>
                                                    )}
                                                </td>
                                                <td>
                                                    <span
                                                        className={`badge mb-1 d-inline-flex align-items-center gap-1 ${
                                                            item.source_type === "SHOP_ORDER"
                                                                ? "bg-primary-subtle text-primary border border-primary-subtle"
                                                                : "bg-info-subtle text-dark border border-info-subtle"
                                                        }`}
                                                    >
                                                        {item.source_type === "SHOP_ORDER" ? <ShoppingBag size={11} /> : <ShieldCheck size={11} />}
                                                        <span>{item.source_label}</span>
                                                    </span>
                                                    <div className="fw-bold text-dark font-monospace">{item.reference_no}</div>
                                                    <div className="small text-muted">{item.subtitle}</div>
                                                </td>
                                                <td>
                                                    <div className="fw-semibold text-dark d-flex align-items-center gap-1">
                                                        <Building2 size={13} className="text-success flex-shrink-0" />
                                                        <span>{item.academy_name}</span>
                                                    </div>
                                                    {item.branch_name && (
                                                        <div className="small text-muted">Branch: {item.branch_name}</div>
                                                    )}
                                                    <div className="small text-dark mt-0.5">{item.payer_name}</div>
                                                    {item.payer_phone && (
                                                        <div className="small text-muted">{item.payer_phone}</div>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="fw-semibold text-dark small">{item.qr_title}</div>
                                                    {item.qr_upi_id && (
                                                        <code className="small text-primary">{item.qr_upi_id}</code>
                                                    )}
                                                </td>
                                                <td>
                                                    {item.utr_number ? (
                                                        <code className="fw-bold text-dark bg-light px-2 py-1 rounded border d-inline-block">
                                                            {item.utr_number}
                                                        </code>
                                                    ) : (
                                                        <span className="text-muted small">—</span>
                                                    )}
                                                    {item.rejection_reason && (
                                                        <div className="small text-danger mt-1">
                                                            Reason: {item.rejection_reason}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="text-end fw-bold fs-6 text-dark">
                                                    ₹{Number(item.amount || 0).toLocaleString("en-IN")}
                                                </td>
                                                <td className="text-center">
                                                    <span
                                                        className={`badge px-2.5 py-1.5 ${
                                                            isApproved
                                                                ? "bg-success"
                                                                : isRejected
                                                                ? "bg-danger"
                                                                : "bg-warning text-dark"
                                                        }`}
                                                    >
                                                        {isApproved ? "Approved" : isRejected ? "Rejected" : "Pending"}
                                                    </span>
                                                </td>
                                                <td className="small text-muted">{formatDateTime(item.created_at)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <Pagination
                            page={page}
                            totalPages={totalPages}
                            total={items.length}
                            onPageChange={setPage}
                            pageSize={PAGE_SIZE}
                        />
                    </>
                )}
            </div>

            {/* Approve / Reject Verification Modal */}
            {actionTarget && (
                <div
                    className="modal fade show d-block"
                    tabIndex="-1"
                    style={{ background: "rgba(0,0,0,0.5)" }}
                    onClick={() => !submitting && setActionTarget(null)}
                >
                    <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-content border-0 rounded-4 shadow-lg overflow-hidden">
                            <form onSubmit={handleSubmitVerify}>
                                <div className="modal-header bg-light border-bottom">
                                    <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                                        {actionMode === "approve" ? (
                                            <CheckCircle2 size={20} className="text-success" />
                                        ) : (
                                            <XCircle size={20} className="text-danger" />
                                        )}
                                        <span>
                                            {actionMode === "approve" ? "Approve QR Payment" : "Reject QR Payment"}
                                        </span>
                                    </h5>
                                    <button
                                        type="button"
                                        className="btn-close"
                                        onClick={() => setActionTarget(null)}
                                        disabled={submitting}
                                    />
                                </div>

                                <div className="modal-body p-4">
                                    <div className="p-3 rounded-3 bg-light border mb-3 small">
                                        <div className="d-flex justify-content-between mb-1">
                                            <span className="text-muted">Source:</span>
                                            <span className="fw-bold text-dark">{actionTarget.source_label}</span>
                                        </div>
                                        <div className="d-flex justify-content-between mb-1">
                                            <span className="text-muted">Reference No:</span>
                                            <span className="fw-bold font-monospace text-dark">{actionTarget.reference_no}</span>
                                        </div>
                                        <div className="d-flex justify-content-between mb-1">
                                            <span className="text-muted">Academy / Payer:</span>
                                            <span className="fw-semibold text-dark">{actionTarget.academy_name} — {actionTarget.payer_name}</span>
                                        </div>
                                        <div className="d-flex justify-content-between mb-1">
                                            <span className="text-muted">UTR / Ref No:</span>
                                            <code className="fw-bold text-primary">{actionTarget.utr_number || "N/A"}</code>
                                        </div>
                                        <div className="d-flex justify-content-between">
                                            <span className="text-muted">Amount:</span>
                                            <span className="fw-bold fs-6 text-success">
                                                ₹{Number(actionTarget.amount || 0).toLocaleString("en-IN")}
                                            </span>
                                        </div>
                                    </div>

                                    {actionMode === "reject" && (
                                        <div className="mb-3">
                                            <label className="form-label small fw-semibold text-secondary">
                                                Rejection Reason <span className="text-danger ms-1">*</span>
                                            </label>
                                            <textarea
                                                className="form-control"
                                                rows={3}
                                                required
                                                placeholder="e.g. UTR number not matched / Payment not credited to QR account"
                                                value={rejectionReason}
                                                onChange={(e) => setRejectionReason(e.target.value)}
                                                disabled={submitting}
                                            />
                                        </div>
                                    )}

                                    <div className="mb-1">
                                        <label className="form-label small fw-semibold text-secondary">Verification Remarks (Optional)</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            placeholder="Optional internal remarks..."
                                            value={remarksInput}
                                            onChange={(e) => setRemarksInput(e.target.value)}
                                            disabled={submitting}
                                        />
                                    </div>
                                </div>

                                <div className="modal-footer bg-light border-top">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary px-4"
                                        onClick={() => setActionTarget(null)}
                                        disabled={submitting}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className={`btn ${actionMode === "approve" ? "btn-success" : "btn-danger"} px-4`}
                                        disabled={submitting}
                                    >
                                        {submitting
                                            ? "Processing..."
                                            : actionMode === "approve"
                                            ? "Confirm & Approve"
                                            : "Reject Payment"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
