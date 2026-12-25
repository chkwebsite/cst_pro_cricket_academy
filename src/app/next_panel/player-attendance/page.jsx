"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
    CalendarCheck,
    CheckCircle2,
    Clock,
    Edit,
    Filter,
    Plus,
    Search,
    Trash2,
    UserCheck,
    UserX,
    XCircle,
} from "lucide-react";
import { useUser } from "../components/UserContext";
import Pagination from "../components/Pagination";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import useOrgOptions from "../teams/useOrgOptions";
import OrganizationScopeFilters from "../components/OrganizationScopeFilters";

const STATUS_BADGE = {
    Present: "bg-success text-white",
    Absent: "bg-danger text-white",
    Late: "bg-warning text-dark",
    Leave: "bg-info text-dark",
};

export default function PlayerAttendancePage() {
    const { user } = useUser();
    const me = useCurrentUser();
    const { academies, branches } = useOrgOptions(me);
    const hasSessionUser = Boolean(user);
    const isSuperAdmin = me.isSuper;
    const isBranchAdmin = me.role === ROLES.BRANCH;
    const userRole = String(user?.user_type || "").trim().toLowerCase().replace(/[_-]+/g, " ");
    const isCoach = userRole.includes("coach") || String(user?.user_type) === "3" || Boolean(user?.isCoach);

    const [attendanceList, setAttendanceList] = useState([]);
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);

    // Filters
    const [search, setSearch] = useState("");
    const [academyId, setAcademyId] = useState("");
    const [branchId, setBranchId] = useState("");
    const [attendanceDate, setAttendanceDate] = useState("");
    const [month, setMonth] = useState("");
    const [status, setStatus] = useState("");
    const [programId, setProgramId] = useState("");
    const [batchId, setBatchId] = useState("");
    const [programs, setPrograms] = useState([]);
    const [batches, setBatches] = useState([]);

    const effectiveAcademyId = isSuperAdmin ? academyId : (me.academyId ? String(me.academyId) : "");
    const effectiveBranchId = isBranchAdmin ? (me.branchId ? String(me.branchId) : "") : branchId;

    // Load programs and batches for filter dropdown (bound to selected academy & branch)
    useEffect(() => {
        if (!hasSessionUser) return;
        const scopeParams = new URLSearchParams();
        if (effectiveAcademyId) scopeParams.set("academy_id", effectiveAcademyId);
        if (effectiveBranchId) scopeParams.set("branch_id", effectiveBranchId);
        const sq = scopeParams.toString();

        (async () => {
            try {
                const res = await fetch(`/api/programs${sq ? `?${sq}` : ""}`);
                const json = await res.json();
                if (res.ok && json.success) setPrograms(json.data || []);
            } catch {
                /* ignore */
            }
        })();
        (async () => {
            try {
                const res = await fetch(`/api/batches${sq ? `?${sq}` : ""}`);
                const json = await res.json();
                if (res.ok && json.success) setBatches(json.data || []);
            } catch {
                /* ignore */
            }
        })();
    }, [hasSessionUser, effectiveAcademyId, effectiveBranchId]);

    // Fetch attendance records
    const loadAttendance = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
            if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
            if (attendanceDate) params.set("attendance_date", attendanceDate);
            if (month) params.set("month", month);
            if (status) params.set("attendance_status", status);
            if (programId) params.set("program_id", programId);
            if (batchId) params.set("batch_id", batchId);
            if (search.trim()) params.set("search", search.trim());

            const res = await fetch(`/api/player-attendance?${params.toString()}`);
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.message || "Failed to fetch attendance.");
            setAttendanceList(json.data || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!hasSessionUser) return;
        loadAttendance();
    }, [hasSessionUser, effectiveAcademyId, effectiveBranchId, attendanceDate, month, status, programId, batchId]);

    useEffect(() => {
        setPage(1);
    }, [effectiveAcademyId, effectiveBranchId, attendanceDate, month, status, programId, batchId, search]);

    const totalPages = Math.ceil(attendanceList.length / PAGE_SIZE) || 1;
    const pagedAttendance = attendanceList.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const handleSearch = (e) => {
        e.preventDefault();
        loadAttendance();
    };

    const handleClear = () => {
        setSearch("");
        setAcademyId("");
        setBranchId("");
        setAttendanceDate("");
        setMonth("");
        setStatus("");
        setProgramId("");
        setBatchId("");
        setTimeout(loadAttendance, 0);
    };

    const handleDelete = async (item) => {
        if (!confirm(`Delete attendance record for ${item.player_name} on ${item.attendance_date}?`)) return;
        setError(null);
        setNotice(null);
        try {
            const res = await fetch(`/api/player-attendance/${item.id}`, { method: "DELETE" });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.message || "Failed to delete record.");
            setAttendanceList((prev) => prev.filter((r) => r.id !== item.id));
            setNotice("Attendance record deleted successfully.");
        } catch (err) {
            setError(err.message);
        }
    };

    // Summary counts
    const counts = attendanceList.reduce(
        (acc, item) => {
            acc.total += 1;
            if (item.attendance_status === "Present") acc.present += 1;
            if (item.attendance_status === "Absent") acc.absent += 1;
            if (item.attendance_status === "Late") acc.late += 1;
            if (item.attendance_status === "Leave") acc.leave += 1;
            return acc;
        },
        { total: 0, present: 0, absent: 0, late: 0, leave: 0 }
    );

    return (
        <div className="container-fluid">
            {/* Header */}
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <div>
                    <h1 className="h4 mb-1 d-flex align-items-center gap-2">
                        <CalendarCheck className="text-primary" size={26} />
                        Player Attendance
                    </h1>
                    <p className="text-muted small mb-0">Track and manage player daily attendance across training programs.</p>
                </div>
                <Link href="/next_panel/player-attendance/new" className="btn btn-primary d-flex align-items-center gap-2">
                    <Plus size={18} /> Mark Attendance
                </Link>
            </div>

            {notice && <div className="alert alert-success alert-dismissible fade show">{notice}</div>}
            {error && <div className="alert alert-danger">{error}</div>}

            {/* Statistics Row */}
            <div className="row g-3 mb-4">
                <div className="col-6 col-md-3">
                    <div className="card shadow-sm border-0 border-start border-primary border-4">
                        <div className="card-body p-3">
                            <div className="text-muted small">Total Marked</div>
                            <div className="h4 fw-bold mb-0 text-dark">{counts.total}</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-md-3">
                    <div className="card shadow-sm border-0 border-start border-success border-4">
                        <div className="card-body p-3">
                            <div className="text-muted small d-flex align-items-center gap-1">
                                <UserCheck size={14} className="text-success" /> Present
                            </div>
                            <div className="h4 fw-bold mb-0 text-success">{counts.present}</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-md-3">
                    <div className="card shadow-sm border-0 border-start border-danger border-4">
                        <div className="card-body p-3">
                            <div className="text-muted small d-flex align-items-center gap-1">
                                <UserX size={14} className="text-danger" /> Absent
                            </div>
                            <div className="h4 fw-bold mb-0 text-danger">{counts.absent}</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-md-3">
                    <div className="card shadow-sm border-0 border-start border-warning border-4">
                        <div className="card-body p-3">
                            <div className="text-muted small d-flex align-items-center gap-1">
                                <Clock size={14} className="text-warning" /> Late / Leave
                            </div>
                            <div className="h4 fw-bold mb-0 text-warning">{counts.late + counts.leave}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="card shadow-sm border-0 mb-4">
                <div className="card-body">
                    <form onSubmit={handleSearch} className="row g-3 align-items-end">
                        <OrganizationScopeFilters
                            me={me}
                            academies={academies}
                            branches={branches}
                            academyId={academyId}
                            branchId={branchId}
                            colClass="col-md-2"
                            idPrefix="player-attendance"
                            onAcademyChange={(val) => {
                                setAcademyId(val);
                                setBranchId("");
                                setProgramId("");
                                setBatchId("");
                            }}
                            onBranchChange={(val) => {
                                setBranchId(val);
                                setProgramId("");
                                setBatchId("");
                            }}
                        />

                        <div className="col-md-2">
                            <label className="form-label small fw-semibold">Search Player</label>
                            <div className="input-group">
                                <span className="input-group-text bg-white">
                                    <Search size={16} />
                                </span>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Name, admission..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="col-md-2">
                            <label className="form-label small fw-semibold">Batch</label>
                            <select
                                className="form-select"
                                value={batchId}
                                onChange={(e) => setBatchId(e.target.value)}
                            >
                                <option value="">{isCoach ? "All My Batches" : "All Batches"}</option>
                                {batches.map((b) => (
                                    <option key={b.id} value={b.id}>
                                        {b.batch_name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-md-2">
                            <label className="form-label small fw-semibold">Program</label>
                            <select
                                className="form-select"
                                value={programId}
                                onChange={(e) => setProgramId(e.target.value)}
                            >
                                <option value="">All Programs</option>
                                {programs.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.program_name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-md-2">
                            <label className="form-label small fw-semibold">Status</label>
                            <select
                                className="form-select"
                                value={status}
                                onChange={(e) => setStatus(e.target.value)}
                            >
                                <option value="">All Statuses</option>
                                <option value="Present">Present</option>
                                <option value="Absent">Absent</option>
                                <option value="Late">Late</option>
                                <option value="Leave">Leave</option>
                            </select>
                        </div>

                        <div className="col-md-2">
                            <label className="form-label small fw-semibold">Date</label>
                            <input
                                type="date"
                                className="form-control"
                                value={attendanceDate}
                                onChange={(e) => setAttendanceDate(e.target.value)}
                            />
                        </div>

                        <div className="col-md-1">
                            <label className="form-label small fw-semibold">Month</label>
                            <input
                                type="month"
                                className="form-control"
                                value={month}
                                onChange={(e) => setMonth(e.target.value)}
                            />
                        </div>

                        <div className="col-md-1 d-flex gap-1">
                            <button type="submit" className="btn btn-primary w-100" title="Apply Search">
                                <Search size={16} />
                            </button>
                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={handleClear}
                                title="Clear Filters"
                            >
                                <XCircle size={16} />
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* Attendance Table */}
            <div className="card shadow-sm border-0">
                <div className="card-body p-0">
                    <div className="table-responsive">
                        <table className="table table-hover align-middle mb-0">
                            <thead className="table-light">
                                <tr>
                                    <th className="ps-3" style={{ width: "50px" }}>#</th>
                                    <th style={{ width: "95px" }}>Actions</th>
                                    <th>Date</th>
                                    <th>Player</th>
                                    <th>Admission No</th>
                                    <th>Program &amp; Batch</th>
                                    <th>Status</th>
                                    <th>Marked By</th>
                                    <th>Remarks</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan="9" className="text-center py-5 text-muted">
                                            Loading attendance records...
                                        </td>
                                    </tr>
                                ) : attendanceList.length === 0 ? (
                                    <tr>
                                        <td colSpan="9" className="text-center py-5 text-muted">
                                            No attendance records found. Click <strong>Mark Attendance</strong> to record one.
                                        </td>
                                    </tr>
                                ) : (
                                    pagedAttendance.map((item, idx) => (
                                        <tr key={item.id}>
                                            <th className="ps-3">{(page - 1) * PAGE_SIZE + idx + 1}</th>
                                            <td>
                                                <div className="d-flex justify-content-start gap-1">
                                                    <Link
                                                        href={`/next_panel/player-attendance/${item.id}/edit`}
                                                        className="btn btn-sm btn-outline-primary p-1"
                                                        title="Edit Attendance"
                                                    >
                                                        <Edit size={16} />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-danger p-1"
                                                        onClick={() => handleDelete(item)}
                                                        title="Delete Record"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                            <td className="fw-medium">
                                                {item.attendance_date ? item.attendance_date.slice(0, 10) : "—"}
                                            </td>
                                            <td>
                                                <div className="fw-semibold text-dark">{item.player_name || "—"}</div>
                                            </td>
                                            <td>
                                                <span className="badge bg-light text-dark border">
                                                    {item.admission_no || `ID #${item.admission_players_id}`}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="fw-medium">{item.program_name || "—"}</div>
                                                {item.batch_name && (
                                                    <span className="badge bg-primary-subtle text-primary border border-primary-subtle mt-1" style={{ fontSize: "var(--fs-xs)" }}>
                                                        {item.batch_name}
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                <span className={`badge ${STATUS_BADGE[item.attendance_status] || "bg-secondary"}`}>
                                                    {item.attendance_status}
                                                </span>
                                            </td>
                                            <td className="text-muted small">{item.marked_by_name || "—"}</td>
                                            <td className="text-muted small" style={{ maxWidth: 220 }}>
                                                {item.remarks || "—"}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="p-3 border-top">
                        <Pagination
                            page={page}
                            totalPages={totalPages}
                            total={attendanceList.length}
                            onPageChange={setPage}
                            pageSize={PAGE_SIZE}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
