"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
    Users,
    Plus,
    Search,
    RefreshCw,
    Edit,
    Trash2,
    Clock,
    Phone,
    Mail,
    CheckCircle2,
    AlertCircle,
    Layers,
    UserCheck,
} from "lucide-react";
import { useUser } from "../components/UserContext";
import BatchNavigationTabs from "../components/BatchNavigationTabs";
import Pagination from "../components/Pagination";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import useOrgOptions from "../teams/useOrgOptions";
import OrganizationScopeFilters from "../components/OrganizationScopeFilters";

const STATUS_BADGE = {
    Active: "bg-success-subtle text-success border border-success",
    Transferred: "bg-warning-subtle text-warning-emphasis border border-warning",
    Completed: "bg-info-subtle text-info border border-info",
    Left: "bg-secondary-subtle text-secondary border",
};

export default function BatchPlayersPage() {
    const { user } = useUser();
    const me = useCurrentUser();
    const { academies, branches } = useOrgOptions(me);
    const isCoach = String(user?.user_type || "").toLowerCase().includes("coach") || String(user?.user_type || "") === "3" || Boolean(user?.isCoach);
    const hasSessionUser = Boolean(user);
    const isSuperAdmin = me.isSuper;
    const isBranchAdmin = me.role === ROLES.BRANCH;

    // Filters
    const [search, setSearch] = useState("");
    const [academyId, setAcademyId] = useState("");
    const [batchId, setBatchId] = useState("");
    const [branchId, setBranchId] = useState("");
    const [programId, setProgramId] = useState("");
    const [status, setStatus] = useState("");

    const effectiveAcademyId = isSuperAdmin ? academyId : (me.academyId ? String(me.academyId) : "");
    const effectiveBranchId = isBranchAdmin ? (me.branchId ? String(me.branchId) : "") : branchId;

    // Data lists
    const [assignments, setAssignments] = useState([]);
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;
    const [batches, setBatches] = useState([]);
    const [programs, setPrograms] = useState([]);
    const [batchesCount, setBatchesCount] = useState(0);
    const [coachesCount, setCoachesCount] = useState(0);

    // UI state
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);

    // Load filter dropdowns
    useEffect(() => {
        if (!hasSessionUser) return;

        let cancelled = false;
        (async () => {
            try {
                const scopeParams = new URLSearchParams();
                if (effectiveAcademyId) scopeParams.set("academy_id", effectiveAcademyId);
                if (effectiveBranchId) scopeParams.set("branch_id", effectiveBranchId);
                const scopeQuery = scopeParams.toString();

                const [batchRes, prRes, coachRes] = await Promise.all([
                    fetch(`/api/batches?status=1${scopeQuery ? `&${scopeQuery}` : ""}`),
                    fetch(`/api/programs${scopeQuery ? `?${scopeQuery}` : ""}`),
                    fetch(`/api/batch-coaches?status=1${scopeQuery ? `&${scopeQuery}` : ""}`),
                ]);

                const [batchJson, prJson, coachJson] = await Promise.all([
                    batchRes.json(),
                    prRes.json(),
                    coachRes.json(),
                ]);

                if (!cancelled) {
                    if (batchRes.ok && batchJson.success) {
                        setBatches(batchJson.data || []);
                        setBatchesCount(batchJson.total || 0);
                    }
                    if (prRes.ok && prJson.success) setPrograms(prJson.data || []);
                    if (coachRes.ok && coachJson.success) setCoachesCount(coachJson.total || 0);
                }
            } catch (err) {
                console.error("Filter lookups error:", err);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [hasSessionUser, effectiveAcademyId, effectiveBranchId]);

    // Load assignments
    const loadAssignments = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
            if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
            if (batchId) params.set("batch_id", batchId);
            if (programId) params.set("program_id", programId);
            if (status) params.set("status", status);
            if (search.trim()) params.set("search", search.trim());

            const res = await fetch(`/api/batch-players?${params.toString()}`);
            const json = await res.json();

            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to load batch players.");
            }

            setAssignments(json.data || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!hasSessionUser) return;
        loadAssignments();
    }, [hasSessionUser, effectiveAcademyId, effectiveBranchId, batchId, programId, status]);

    useEffect(() => {
        setPage(1);
    }, [search, effectiveAcademyId, effectiveBranchId, batchId, programId, status]);

    const totalPages = Math.ceil(assignments.length / PAGE_SIZE) || 1;
    const pagedAssignments = assignments.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        loadAssignments();
    };

    const handleReset = () => {
        setSearch("");
        setAcademyId("");
        setBatchId("");
        setBranchId("");
        setProgramId("");
        setStatus("");
    };

    const handleDelete = async (item) => {
        if (!confirm(`Mark player "${item.first_name} ${item.last_name}" as Left from batch "${item.batch_name}"?`)) {
            return;
        }

        try {
            const res = await fetch(`/api/batch-players?id=${item.id}`, {
                method: "DELETE",
            });
            const json = await res.json();

            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to update player status.");
            }

            setNotice(`Player marked as Left successfully.`);
            loadAssignments();
        } catch (err) {
            setError(err.message);
        }
    };

    // Summary KPIs
    const stats = useMemo(() => {
        const total = assignments.length;
        const active = assignments.filter((a) => a.status === "Active").length;
        const transferred = assignments.filter((a) => a.status === "Transferred").length;
        const completed = assignments.filter((a) => a.status === "Completed").length;
        const left = assignments.filter((a) => a.status === "Left").length;
        return { total, active, transferred, completed, left };
    }, [assignments]);

    // Format 24hr time
    const formatTime = (timeStr) => {
        if (!timeStr) return "";
        const parts = timeStr.split(":");
        let hour = parseInt(parts[0], 10);
        const minute = parts[1] || "00";
        const ampm = hour >= 12 ? "PM" : "AM";
        hour = hour % 12 || 12;
        return `${hour}:${minute} ${ampm}`;
    };

    return (
        <div className="container-fluid">
            {/* Unified Navigation Tabs */}
            <BatchNavigationTabs
                activeCount={batchesCount}
                coachesCount={coachesCount}
                playersCount={stats.active}
                actionButton={
                    !isCoach ? (
                        <Link
                            href="/next_panel/batch-players/new"
                            className="btn btn-primary d-flex align-items-center gap-1 fw-semibold shadow-sm"
                        >
                            <Plus size={16} /> Assign Player
                        </Link>
                    ) : null
                }
            />

            {/* Notifications */}
            {notice && (
                <div className="alert alert-success alert-dismissible fade show d-flex align-items-center gap-2" role="alert">
                    <CheckCircle2 size={18} />
                    <div>{notice}</div>
                    <button type="button" className="btn-close ms-auto" onClick={() => setNotice(null)} />
                </div>
            )}
            {error && (
                <div className="alert alert-danger alert-dismissible fade show d-flex align-items-center gap-2" role="alert">
                    <AlertCircle size={18} />
                    <div>{error}</div>
                    <button type="button" className="btn-close ms-auto" onClick={() => setError(null)} />
                </div>
            )}

            {/* KPI Cards */}
            <div className="row g-3 mb-4">
                <div className="col-sm-6 col-xl-3">
                    <div className="card shadow-sm border-0 border-start border-primary border-4 h-100">
                        <div className="card-body">
                            <div className="text-muted small fw-semibold text-uppercase">Total Player Records</div>
                            <div className="fs-4 fw-bold text-dark mt-1">{stats.total}</div>
                            <div className="small text-muted mt-1">{stats.active} Currently active in batches</div>
                        </div>
                    </div>
                </div>

                <div className="col-sm-6 col-xl-3">
                    <div className="card shadow-sm border-0 border-start border-success border-4 h-100">
                        <div className="card-body">
                            <div className="text-muted small fw-semibold text-uppercase">Active Enrolled</div>
                            <div className="fs-4 fw-bold text-success mt-1">{stats.active}</div>
                            <div className="small text-muted mt-1">Attending regular training sessions</div>
                        </div>
                    </div>
                </div>

                <div className="col-sm-6 col-xl-3">
                    <div className="card shadow-sm border-0 border-start border-warning border-4 h-100">
                        <div className="card-body">
                            <div className="text-muted small fw-semibold text-uppercase">Transferred / Completed</div>
                            <div className="fs-4 fw-bold text-warning-emphasis mt-1">
                                {stats.transferred + stats.completed}
                            </div>
                            <div className="small text-muted mt-1">
                                {stats.transferred} Transferred • {stats.completed} Graduated
                            </div>
                        </div>
                    </div>
                </div>

                <div className="col-sm-6 col-xl-3">
                    <div className="card shadow-sm border-0 border-start border-danger border-4 h-100">
                        <div className="card-body">
                            <div className="text-muted small fw-semibold text-uppercase">Withdrawn / Left</div>
                            <div className="fs-4 fw-bold text-danger mt-1">{stats.left}</div>
                            <div className="small text-muted mt-1">Vacated seats returned to batch</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Filter Toolbar */}
            <div className="card shadow-sm border-0 mb-4">
                <div className="card-body p-3">
                    <div className="row g-2 align-items-center">
                        <div className="col-12 col-sm-6 col-lg-4 col-xl-3">
                            <form onSubmit={handleSearchSubmit} className="input-group input-group-sm">
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Search player, admission no, batch..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                                <button type="submit" className="btn btn-primary">
                                    <Search size={14} />
                                </button>
                            </form>
                        </div>

                        <OrganizationScopeFilters
                            me={me}
                            academies={academies}
                            branches={branches}
                            academyId={academyId}
                            branchId={branchId}
                            compact
                            hideLabels
                            colClass="col-6 col-sm-6 col-lg-4 col-xl-2"
                            idPrefix="batch-players"
                            onAcademyChange={(val) => {
                                setAcademyId(val);
                                setBranchId("");
                                setBatchId("");
                                setProgramId("");
                            }}
                            onBranchChange={(val) => {
                                setBranchId(val);
                                setBatchId("");
                            }}
                        />

                        <div className="col-6 col-sm-6 col-lg-4 col-xl-2">
                            <select
                                className="form-select form-select-sm"
                                value={batchId}
                                onChange={(e) => setBatchId(e.target.value)}
                            >
                                <option value="">All Batches</option>
                                {batches.map((b) => (
                                    <option key={b.id} value={b.id}>
                                        {b.batch_name} ({b.batch_code})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-6 col-sm-6 col-lg-4 col-xl-2">
                            <select
                                className="form-select form-select-sm"
                                value={status}
                                onChange={(e) => setStatus(e.target.value)}
                            >
                                <option value="">All Statuses</option>
                                <option value="Active">Active</option>
                                <option value="Transferred">Transferred</option>
                                <option value="Completed">Completed</option>
                                <option value="Left">Left</option>
                            </select>
                        </div>

                        <div className="col-12 col-sm-auto ms-xl-auto">
                            <button
                                type="button"
                                onClick={handleReset}
                                className="btn btn-sm btn-outline-secondary d-flex align-items-center justify-content-center gap-1 w-100"
                                title="Reset filters"
                            >
                                <RefreshCw size={13} /> Reset
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Assignments Table */}
            <div className="card shadow-sm border-0">
                <div className="card-body p-0">
                    {loading ? (
                        <div className="text-center py-5">
                            <div className="spinner-border text-primary" role="status" />
                            <div className="text-muted mt-2 small">Loading player batch assignments...</div>
                        </div>
                    ) : assignments.length === 0 ? (
                        <div className="text-center py-5">
                            <Users size={48} className="text-muted mb-2 opacity-50" />
                            <h6 className="fw-bold text-dark">No Batch Players Found</h6>
                            <p className="text-muted small mb-3">
                                No player assignments matched your filter criteria.
                            </p>
                            <Link href="/next_panel/batch-players/new" className="btn btn-sm btn-primary">
                                Assign Player to Batch
                            </Link>
                        </div>
                    ) : (
                        <>
                        <div className="table-responsive">
                            <table className="table table-hover align-middle mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th style={{ width: "40px" }} className="text-center">#</th>
                                        {!isCoach && <th style={{ width: "100px" }} className="text-end">Actions</th>}
                                        <th>Player Details</th>
                                        <th>Training Batch</th>
                                        <th>Program & Branch</th>
                                        <th>Period</th>
                                        <th style={{ width: "100px" }} className="text-center">Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagedAssignments.map((item, index) => (
                                        <tr key={item.id}>
                                            <td className="text-center text-muted small">{(page - 1) * PAGE_SIZE + index + 1}</td>

                                            {!isCoach && (
                                                <td className="text-end">
                                                    <div className="d-inline-flex gap-1">
                                                        <Link
                                                            href={`/next_panel/batch-players/${item.id}/edit`}
                                                            className="btn btn-sm btn-outline-primary p-1"
                                                            title="Edit Assignment / Transfer"
                                                        >
                                                            <Edit size={14} />
                                                        </Link>
                                                        {item.status === "Active" && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDelete(item)}
                                                                className="btn btn-sm btn-outline-danger p-1"
                                                                title="Mark as Left"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            )}
                                            <td>
                                                <div className="fw-bold text-dark">
                                                    {item.first_name} {item.last_name}
                                                </div>
                                                <div className="d-flex align-items-center gap-2 mt-1 small">
                                                    <span className="badge bg-secondary-subtle text-secondary font-monospace" style={{ fontSize: "var(--fs-xs)" }}>
                                                        {item.admission_no}
                                                    </span>
                                                    {item.phone && (
                                                        <span className="text-muted" style={{ fontSize: "var(--fs-xs)" }}>
                                                            • {item.phone}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td>
                                                <div className="fw-semibold text-dark">
                                                    <Link
                                                        href={`/next_panel/batches/${item.batch_id}`}
                                                        className="text-dark text-decoration-none hover-primary"
                                                    >
                                                        {item.batch_name}
                                                    </Link>
                                                </div>
                                                <div className="small text-muted font-monospace" style={{ fontSize: "var(--fs-xs)" }}>
                                                    {item.batch_code} • {formatTime(item.start_time)} – {formatTime(item.end_time)}
                                                </div>
                                            </td>

                                            <td>
                                                <span className="badge bg-primary-subtle text-primary border border-primary d-inline-block mb-1">
                                                    {item.program_name}
                                                </span>
                                                <div className="small text-muted" style={{ fontSize: "var(--fs-sm)" }}>
                                                    {item.branch_code}
                                                </div>
                                            </td>

                                            <td className="small text-muted">
                                                {String(item.start_date).slice(0, 10)}
                                                {item.end_date ? ` to ${String(item.end_date).slice(0, 10)}` : " – Present"}
                                            </td>

                                            <td className="text-center">
                                                <span className={`badge ${STATUS_BADGE[item.status] || "bg-secondary text-white"}`}>
                                                    {item.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="p-3 border-top">
                            <Pagination
                                page={page}
                                totalPages={totalPages}
                                total={assignments.length}
                                onPageChange={setPage}
                                pageSize={PAGE_SIZE}
                            />
                        </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
