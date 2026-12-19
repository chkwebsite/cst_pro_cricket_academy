"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, ShieldAlert, ShieldCheck, Unlock, Lock, Users } from "lucide-react";

const REASON_LABELS = {
    INVALID_PASSWORD: { label: "Wrong Password", badge: "bg-warning-subtle text-warning-emphasis border-warning-subtle" },
    USER_NOT_FOUND: { label: "Unknown Identifier", badge: "bg-secondary-subtle text-secondary-emphasis border-secondary-subtle" },
    ACCOUNT_LOCKED: { label: "Account Locked", badge: "bg-danger-subtle text-danger border-danger-subtle" },
    IP_IDENTIFIER_LOCKED: { label: "Cooldown Lock", badge: "bg-danger-subtle text-danger border-danger-subtle" },
    IP_RATE_LIMITED: { label: "IP Rate Limit", badge: "bg-danger-subtle text-danger border-danger-subtle" },
    INACTIVE_ACCOUNT: { label: "Inactive Account", badge: "bg-info-subtle text-info-emphasis border-info-subtle" },
    DELETED_ACCOUNT: { label: "Deleted Account", badge: "bg-dark-subtle text-dark border-dark-subtle" },
};

export default function LoginAuditLogsPage() {
    const [logs, setLogs] = useState([]);
    const [lockedAccounts, setLockedAccounts] = useState([]);
    const [academyUsers, setAcademyUsers] = useState([]);
    const [viewerScope, setViewerScope] = useState({
        isSuperAdmin: false,
        isAcademyAdmin: false,
        academyId: null,
        academyName: null,
    });
    const [summary, setSummary] = useState({
        total_24h: 0,
        unique_ips_24h: 0,
        lock_events_24h: 0,
        locked_now: 0,
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [unlockingKey, setUnlockingKey] = useState("");

    const [activeView, setActiveView] = useState("logs");
    const [search, setSearch] = useState("");
    const [scope, setScope] = useState("");
    const [reason, setReason] = useState("");
    const [selectedUserId, setSelectedUserId] = useState("");
    const [userSearch, setUserSearch] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [page, setPage] = useState(1);
    const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

    const fetchLogs = useCallback(async (targetPage = page) => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (scope) params.set("scope", scope);
            if (reason) params.set("reason", reason);
            if (selectedUserId) params.set("userId", selectedUserId);
            if (dateFrom) params.set("dateFrom", dateFrom);
            if (dateTo) params.set("dateTo", dateTo);
            params.set("page", String(targetPage));
            params.set("limit", "30");

            const res = await fetch(`/api/auth/login-logs?${params.toString()}`, {
                cache: "no-store",
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Failed to fetch login audit logs.");
            }
            setLogs(data.logs || []);
            setLockedAccounts(data.lockedAccounts || []);
            setAcademyUsers(data.academyUsers || []);
            setViewerScope(
                data.viewerScope || {
                    isSuperAdmin: false,
                    isAcademyAdmin: false,
                    academyId: null,
                    academyName: null,
                }
            );
            setSummary(data.summary || { total_24h: 0, unique_ips_24h: 0, lock_events_24h: 0, locked_now: 0 });
            setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
        } catch (err) {
            setError(err.message || "Unable to load login audit logs.");
        } finally {
            setLoading(false);
        }
    }, [search, scope, reason, selectedUserId, dateFrom, dateTo, page]);

    useEffect(() => {
        fetchLogs(page);
    }, [fetchLogs, page]);

    async function handleUnlock(account) {
        const accountScope = account.scope || "academy";
        const key = `${accountScope}:${account.id}`;
        setUnlockingKey(key);
        setError("");
        try {
            const res = await fetch("/api/auth/login-logs", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "unlock",
                    scope: accountScope,
                    userId: account.id,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Failed to unlock account.");
            }
            await fetchLogs(page);
        } catch (err) {
            setError(err.message || "Failed to unlock account.");
        } finally {
            setUnlockingKey("");
        }
    }

    function handleFilterSubmit(e) {
        e.preventDefault();
        setPage(1);
        fetchLogs(1);
    }

    const filteredAcademyUsers = useMemo(() => {
        const q = userSearch.trim().toLowerCase();
        if (!q) return academyUsers;
        return academyUsers.filter((u) =>
            [u.name, u.appointment_no, u.email, u.phone, u.user_type, u.branch_name]
                .filter(Boolean)
                .some((val) => String(val).toLowerCase().includes(q))
        );
    }, [academyUsers, userSearch]);

    const isScopedAcademy = viewerScope.isAcademyAdmin && !viewerScope.isSuperAdmin;

    return (
        <div className="container-fluid py-3">
            {/* Page Header */}
            <div className="card border-0 shadow-sm rounded-4 mb-3">
                <div className="card-body d-flex flex-wrap align-items-center justify-content-between gap-3">
                    <div>
                        <h4 className="fw-bold mb-1 d-flex align-items-center gap-2 text-dark">
                            <ShieldAlert size={22} className="text-danger" />
                            Login Audit Logs &amp; Account Security
                        </h4>
                        <p className="text-muted small mb-0">
                            {isScopedAcademy
                                ? `Security monitor for ${viewerScope.academyName || "your academy"}: view academy user lock status and failed login events.`
                                : "Super Admin security monitor for failed authentication attempts, brute-force lockouts, and manual unlock control."}
                        </p>
                    </div>
                    <button
                        type="button"
                        className="btn btn-dark btn-sm d-inline-flex align-items-center gap-2 px-3 py-2 rounded-3"
                        onClick={() => fetchLogs(page)}
                        disabled={loading}
                    >
                        <RefreshCw size={15} className={loading ? "spin" : ""} />
                        Refresh Monitor
                    </button>
                </div>
            </div>

            {error && (
                <div className="alert alert-danger rounded-3 mb-3">{error}</div>
            )}

            {/* Summary KPI Cards */}
            <div className="row g-3 mb-3">
                <div className="col-6 col-lg-3">
                    <div className="card border-0 shadow-sm rounded-4 h-100">
                        <div className="card-body">
                            <div className="text-muted small fw-semibold">Failed Attempts (24h)</div>
                            <div className="fs-3 fw-bold text-dark mt-1">{summary.total_24h}</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-lg-3">
                    <div className="card border-0 shadow-sm rounded-4 h-100">
                        <div className="card-body">
                            <div className="text-muted small fw-semibold">Currently Locked Accounts</div>
                            <div className="fs-3 fw-bold text-danger mt-1">{summary.locked_now}</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-lg-3">
                    <div className="card border-0 shadow-sm rounded-4 h-100">
                        <div className="card-body">
                            <div className="text-muted small fw-semibold">Lockout Events (24h)</div>
                            <div className="fs-3 fw-bold text-warning-emphasis mt-1">{summary.lock_events_24h}</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-lg-3">
                    <div className="card border-0 shadow-sm rounded-4 h-100">
                        <div className="card-body">
                            <div className="text-muted small fw-semibold">
                                {isScopedAcademy ? "Academy Users" : "Unique Source IPs (24h)"}
                            </div>
                            <div className="fs-3 fw-bold text-primary mt-1">
                                {isScopedAcademy ? academyUsers.length : summary.unique_ips_24h}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Currently Locked Accounts Strip */}
            {lockedAccounts.length > 0 && (
                <div className="card border border-danger-subtle bg-danger-subtle bg-opacity-25 rounded-4 mb-3">
                    <div className="card-body">
                        <h6 className="fw-bold text-danger d-flex align-items-center gap-2 mb-3">
                            <Lock size={16} />
                            Active Account Lockouts ({lockedAccounts.length})
                        </h6>
                        <div className="table-responsive">
                            <table className="table table-sm align-middle mb-0 bg-white rounded-3 overflow-hidden">
                                <thead className="table-light">
                                    <tr>
                                        <th>Scope</th>
                                        <th>User / Identifier</th>
                                        <th>Role / Academy</th>
                                        <th>Failed Tries</th>
                                        <th>Remaining Wait</th>
                                        <th className="text-end">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {lockedAccounts.map((acc) => {
                                        const key = `${acc.scope}:${acc.id}`;
                                        const mins = Math.max(1, Math.ceil(Number(acc.remaining_seconds || 0) / 60));
                                        return (
                                            <tr key={key}>
                                                <td>
                                                    <span className="badge bg-dark-subtle text-dark text-uppercase">
                                                        {acc.scope}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="fw-semibold text-dark">{acc.name || "—"}</div>
                                                    <div className="small text-muted">{acc.identifier}</div>
                                                </td>
                                                <td>
                                                    <div className="small fw-semibold">{acc.user_type || "User"}</div>
                                                    <div className="small text-muted">{acc.academy_name || "Public Portal"}</div>
                                                </td>
                                                <td>{acc.failed_login_attempts}</td>
                                                <td className="text-danger fw-semibold">~{mins} min</td>
                                                <td className="text-end">
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1"
                                                        onClick={() => handleUnlock(acc)}
                                                        disabled={unlockingKey === key}
                                                    >
                                                        <Unlock size={14} />
                                                        {unlockingKey === key ? "Unlocking..." : "Unlock"}
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Tabs for Academy Admin (Audit Logs vs Academy Users List) */}
            {isScopedAcademy && (
                <ul className="nav nav-pills gap-2 mb-3">
                    <li className="nav-item">
                        <button
                            type="button"
                            className={`nav-link btn-sm rounded-pill px-3 ${activeView === "logs" ? "active bg-dark text-white" : "bg-white text-dark border"}`}
                            onClick={() => setActiveView("logs")}
                        >
                            <ShieldAlert size={14} className="me-1" />
                            Failed Login Logs ({pagination.total})
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            type="button"
                            className={`nav-link btn-sm rounded-pill px-3 ${activeView === "users" ? "active bg-dark text-white" : "bg-white text-dark border"}`}
                            onClick={() => setActiveView("users")}
                        >
                            <Users size={14} className="me-1" />
                            Academy Users ({academyUsers.length})
                        </button>
                    </li>
                </ul>
            )}

            {activeView === "users" && isScopedAcademy ? (
                <div className="card border-0 shadow-sm rounded-4">
                    <div className="card-header bg-white border-0 pt-3 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
                        <h6 className="fw-bold mb-0 text-dark">
                            {viewerScope.academyName || "Academy"} — Registered Users &amp; Security Status
                        </h6>
                        <div className="input-group input-group-sm" style={{ maxWidth: "300px" }}>
                            <span className="input-group-text bg-white">
                                <Search size={14} />
                            </span>
                            <input
                                type="text"
                                className="form-control"
                                placeholder="Filter users by name, ID, email..."
                                value={userSearch}
                                onChange={(e) => setUserSearch(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="card-body p-0">
                        <div className="table-responsive">
                            <table className="table table-hover align-middle mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th className="ps-3">User</th>
                                        <th>Appointment No</th>
                                        <th>Email / Phone</th>
                                        <th>Role / Branch</th>
                                        <th>Failed Attempts</th>
                                        <th>Lock Status</th>
                                        <th className="pe-3 text-end">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredAcademyUsers.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="text-center py-4 text-muted">
                                                No users found for this academy.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredAcademyUsers.map((u) => {
                                            const isLocked = Number(u.remaining_seconds || 0) > 0;
                                            const key = `academy:${u.id}`;
                                            return (
                                                <tr key={u.id}>
                                                    <td className="ps-3 fw-semibold text-dark small">
                                                        {u.name || "—"}
                                                    </td>
                                                    <td className="small font-monospace">
                                                        {u.appointment_no || "—"}
                                                    </td>
                                                    <td className="small">
                                                        <div>{u.email || "—"}</div>
                                                        <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                                                            {u.phone || ""}
                                                        </div>
                                                    </td>
                                                    <td className="small">
                                                        <div>{u.user_type || "User"}</div>
                                                        {u.branch_name && (
                                                            <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                                                                {u.branch_name}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="small fw-semibold">
                                                        {Number(u.failed_login_attempts || 0)}
                                                    </td>
                                                    <td className="small">
                                                        {isLocked ? (
                                                            <span className="badge bg-danger-subtle text-danger border border-danger-subtle">
                                                                Locked (~{Math.max(1, Math.ceil(Number(u.remaining_seconds) / 60))}m)
                                                            </span>
                                                        ) : Number(u.status) === 1 ? (
                                                            <span className="badge bg-success-subtle text-success border border-success-subtle">
                                                                Active
                                                            </span>
                                                        ) : (
                                                            <span className="badge bg-secondary-subtle text-secondary">
                                                                Inactive
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="pe-3 text-end">
                                                        <div className="d-inline-flex gap-1">
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-secondary"
                                                                onClick={() => {
                                                                    setSelectedUserId(String(u.id));
                                                                    setActiveView("logs");
                                                                    setPage(1);
                                                                }}
                                                            >
                                                                View Logs
                                                            </button>
                                                            {isLocked && (
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1"
                                                                    onClick={() => handleUnlock({ id: u.id, scope: "academy" })}
                                                                    disabled={unlockingKey === key}
                                                                >
                                                                    <Unlock size={13} />
                                                                    {unlockingKey === key ? "..." : "Unlock"}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            ) : (
                <>
                    {/* Filters */}
                    <div className="card border-0 shadow-sm rounded-4 mb-3">
                        <div className="card-body">
                            <form onSubmit={handleFilterSubmit} className="row g-2 align-items-end">
                                <div className="col-12 col-md-4">
                                    <label className="form-label small fw-semibold text-muted mb-1">
                                        Search Identifier or IP
                                    </label>
                                    <div className="input-group input-group-sm">
                                        <span className="input-group-text bg-white">
                                            <Search size={14} />
                                        </span>
                                        <input
                                            type="text"
                                            className="form-control"
                                            placeholder="Email, appointment no, phone, or IP..."
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                        />
                                    </div>
                                </div>

                                {isScopedAcademy ? (
                                    <div className="col-6 col-md-2">
                                        <label className="form-label small fw-semibold text-muted mb-1">User</label>
                                        <select
                                            className="form-select form-select-sm"
                                            value={selectedUserId}
                                            onChange={(e) => { setSelectedUserId(e.target.value); setPage(1); }}
                                        >
                                            <option value="">All Academy Users</option>
                                            {academyUsers.map((u) => (
                                                <option key={u.id} value={String(u.id)}>
                                                    {[u.name, u.appointment_no].filter(Boolean).join(" — ")}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                ) : (
                                    <div className="col-6 col-md-2">
                                        <label className="form-label small fw-semibold text-muted mb-1">Portal</label>
                                        <select
                                            className="form-select form-select-sm"
                                            value={scope}
                                            onChange={(e) => { setScope(e.target.value); setPage(1); }}
                                        >
                                            <option value="">All Portals</option>
                                            <option value="academy">Academy</option>
                                            <option value="public">Public</option>
                                        </select>
                                    </div>
                                )}

                                <div className="col-6 col-md-2">
                                    <label className="form-label small fw-semibold text-muted mb-1">Reason</label>
                                    <select
                                        className="form-select form-select-sm"
                                        value={reason}
                                        onChange={(e) => { setReason(e.target.value); setPage(1); }}
                                    >
                                        <option value="">All Reasons</option>
                                        <option value="INVALID_PASSWORD">Wrong Password</option>
                                        {!isScopedAcademy && <option value="USER_NOT_FOUND">Unknown User</option>}
                                        <option value="ACCOUNT_LOCKED">Account Locked</option>
                                        <option value="IP_IDENTIFIER_LOCKED">Cooldown Lock</option>
                                        <option value="IP_RATE_LIMITED">IP Rate Limit</option>
                                        <option value="INACTIVE_ACCOUNT">Inactive Account</option>
                                    </select>
                                </div>
                                <div className="col-6 col-md-2">
                                    <label className="form-label small fw-semibold text-muted mb-1">From</label>
                                    <input
                                        type="date"
                                        className="form-control form-control-sm"
                                        value={dateFrom}
                                        onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
                                    />
                                </div>
                                <div className="col-6 col-md-2">
                                    <label className="form-label small fw-semibold text-muted mb-1">To</label>
                                    <input
                                        type="date"
                                        className="form-control form-control-sm"
                                        value={dateTo}
                                        onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
                                    />
                                </div>
                            </form>
                        </div>
                    </div>

                    {/* Audit Logs Table */}
                    <div className="card border-0 shadow-sm rounded-4">
                        <div className="card-body p-0">
                            <div className="table-responsive">
                                <table className="table table-hover align-middle mb-0">
                                    <thead className="table-light">
                                        <tr>
                                            <th className="ps-3">Date &amp; Time</th>
                                            <th>Portal</th>
                                            <th>Identifier Tried</th>
                                            <th>Account / Role</th>
                                            <th>IP Address</th>
                                            <th>Platform</th>
                                            <th className="pe-3">Reason</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr>
                                                <td colSpan={7} className="text-center py-4 text-muted">
                                                    Loading failed login audit logs...
                                                </td>
                                            </tr>
                                        ) : logs.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="text-center py-4 text-muted">
                                                    <ShieldCheck size={20} className="me-2 text-success" />
                                                    No failed login events match the selected filters.
                                                </td>
                                            </tr>
                                        ) : (
                                            logs.map((row) => {
                                                const meta = REASON_LABELS[row.reason] || {
                                                    label: row.reason,
                                                    badge: "bg-secondary-subtle text-secondary-emphasis",
                                                };
                                                return (
                                                    <tr key={row.id}>
                                                        <td className="ps-3 small text-nowrap">
                                                            {row.created_at ? String(row.created_at).replace("T", " ").slice(0, 19) : "—"}
                                                        </td>
                                                        <td>
                                                            <span className="badge bg-light text-dark border text-uppercase">
                                                                {row.scope}
                                                            </span>
                                                        </td>
                                                        <td className="fw-semibold text-dark small">{row.identifier_tried}</td>
                                                        <td className="small">
                                                            <div>{row.account_name || "Unmatched"}</div>
                                                            {(row.user_type || row.academy_name) && (
                                                                <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                                                                    {[row.user_type, row.academy_name].filter(Boolean).join(" • ")}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="small font-monospace">{row.ip_address}</td>
                                                        <td className="small">
                                                            <span className="badge bg-light text-secondary border">
                                                                {row.platform === "flutter_app" ? "Flutter App" : "Web"}
                                                            </span>
                                                        </td>
                                                        <td className="pe-3">
                                                            <span className={`badge border ${meta.badge}`} title={row.user_agent || ""}>
                                                                {meta.label}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        {pagination.totalPages > 1 && (
                            <div className="card-footer bg-white d-flex justify-content-between align-items-center py-2 px-3">
                                <span className="small text-muted">
                                    Page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
                                </span>
                                <div className="btn-group btn-group-sm">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary"
                                        disabled={page <= 1}
                                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    >
                                        Previous
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary"
                                        disabled={page >= pagination.totalPages}
                                        onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
