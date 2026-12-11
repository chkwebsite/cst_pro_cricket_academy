"use client";

import { Download, Edit, Eye, Mail, Search, SearchSlash, Trash2, Briefcase, X } from "lucide-react";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useUser } from "../components/UserContext";
import Pagination from "../components/Pagination";

export default function StaffPage() {
    // STATES
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [staff, setStaff] = useState([]);
    const [branches, setBranches] = useState([]);
    const [roles, setRoles] = useState([]);

    const [search, setSearch] = useState("");
    const [branchId, setBranchId] = useState("");
    const [roleId, setRoleId] = useState("");
    const [status, setStatus] = useState("");
    const [page, setPage] = useState(1);
    const [viewStaff, setViewStaff] = useState(null);
    const [viewLoading, setViewLoading] = useState(false);
    const PAGE_SIZE = 10;
    const {user} = useUser();
    const hasSessionUser = Boolean(user);
    const userAcademyId = user?.academy_id;
    const userBranchId = user?.branch_id;
    const hasAssignedAcademy =
        userAcademyId !== null &&
        userAcademyId !== undefined &&
        userAcademyId !== "" &&
        Number(userAcademyId) !== 0;
    const isAcademyAdmin = user?.user_type === "Academy Admin";
    const effectiveAcademyId = hasAssignedAcademy ? String(userAcademyId) : "";
    const hasAssignedBranch =
        userBranchId !== null &&
        userBranchId !== undefined &&
        userBranchId !== "" &&
        Number(userBranchId) > 0;
    const isBranchRestricted = hasAssignedAcademy && !isAcademyAdmin;
    const effectiveBranchId = isBranchRestricted
        ? hasAssignedBranch ? String(userBranchId) : "0"
        : branchId;

    // LOAD BRANCHES + ROLES (once, for filters)
    useEffect(() => {
        if (!hasSessionUser) return;

        const loadFilterOptions = async () => {
            try {
                const branchUrl = effectiveAcademyId
                    ? `/api/branch?academy_id=${effectiveAcademyId}`
                    : "/api/branch";
                const [branchRes, roleRes] = await Promise.all([
                    fetch(branchUrl),
                    fetch("/api/roles"),
                ]);
                const branchJson = await branchRes.json();
                const roleJson = await roleRes.json();
                if (branchRes.ok && branchJson.success) {
                    const branchList = branchJson.data || [];
                    setBranches(
                        isBranchRestricted
                            ? branchList.filter((branch) => Number(branch.id) === Number(userBranchId))
                            : branchList
                    );
                }
                if (roleRes.ok && roleJson.success) setRoles(roleJson.data || []);
            } catch {
                // non-fatal — filters just won't populate
            }
        };
        loadFilterOptions();
    }, [hasSessionUser, effectiveAcademyId, isBranchRestricted, userBranchId]);

    const loadStaff = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
            if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
            if (roleId) params.set("role_id", roleId);
            if (status !== "") params.set("status", status);

            const query = params.toString();
            const res = await fetch(`/api/staff${query ? `?${query}` : ""}`, {
                cache: "no-store",
            });
            const json = await res.json();

            if (!res.ok || !json.success) throw new Error(json.message || "Unable to load Staff.");

            setStaff(json.data || []);
        } catch (error) {
            setError(error.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!hasSessionUser) return;

        // eslint-disable-next-line react-hooks/set-state-in-effect
        loadStaff();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasSessionUser, effectiveAcademyId, effectiveBranchId, roleId, status]);

    const handleSearch = (e) => {
        e.preventDefault();
        setPage(1);
        loadStaff();
    };

    const handleClear = (e) => {
        e.preventDefault();
        setSearch("");
        setBranchId("");
        setRoleId("");
        setStatus("");
        setPage(1);
        setTimeout(loadStaff, 0);
    };

    const handleViewStaff = async (item) => {
        setViewStaff(item);
        setViewLoading(true);
        try {
            const res = await fetch(`/api/staff/${item.id}`, { cache: "no-store" });
            const json = await res.json();
            if (res.ok && json.success && json.data) {
                setViewStaff(json.data);
            }
        } catch {
            // keep list row preview on transient error
        } finally {
            setViewLoading(false);
        }
    };

    const handleExportCsv = () => {
        if (!staff || staff.length === 0) return;
        const headers = [
            "Appointment No",
            "First Name",
            "Last Name",
            "Email",
            "Role",
            "Academy",
            "Branch",
            "Speciality",
            "Experience (Years)",
            "Current Salary",
            "Date of Joining",
            "Status",
        ];
        const escapeCsv = (val) => {
            const s = val === null || val === undefined ? "" : String(val);
            return `"${s.replace(/"/g, '""')}"`;
        };
        const lines = [
            headers.map(escapeCsv).join(","),
            ...staff.map((s) =>
                [
                    s.appointment_no,
                    s.first_name,
                    s.last_name || "",
                    s.email || "",
                    s.role_name || "",
                    s.academy_name || "",
                    s.branch_name || "",
                    s.speciality || "",
                    s.experience ?? "",
                    s.current_salary ?? "",
                    s.date_of_joining ? String(s.date_of_joining).slice(0, 10) : "",
                    Number(s.status) === 1 ? "Active" : "Inactive",
                ]
                    .map(escapeCsv)
                    .join(",")
            ),
        ];
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `cst_staff_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleDelete = async (id, name) => {
        if (!confirm(`Delete staff "${name}"?`)) return;
        setError(null);
        try {
            const res = await fetch(`/api/staff/${id}`, { method: "DELETE" });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.message || "Unable to delete staff");
            setStaff((current) => current.filter((s) => s.id !== id));
        } catch (error) {
            setError(error.message);
        }
    };

    const formatSalary = (value) => {
        const num = Number(value ?? 0);
        return num.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    };
    const totalPages = Math.ceil(staff.length / PAGE_SIZE) || 1;
    const pagedStaff = staff.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return (
        <div className="container-fluid">
            <div className="row g-3">
                <div className="col-sm-12">
                    <div className="bg-white rounded-4 shadow-sm p-4 mb-4">
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                            <div className="">
                                <h3 className="mb-0"><Briefcase /> Staff</h3>
                                <p className="text-muted mb-0">Manage staff appointments across branches.</p>
                            </div>
                            <div className="d-flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary d-inline-flex align-items-center gap-2"
                                    onClick={handleExportCsv}
                                    disabled={staff.length === 0}
                                >
                                    <Download size={16} /> Export CSV
                                </button>
                                <Link href="/next_panel/staff/new" className="btn btn-primary px-4 d-inline-flex align-items-center gap-2">
                                    <Briefcase size={18} /> Add Staff
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-12">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                        <div className="input-group" style={{ maxWidth: '340px' }}>
                            <span className="input-group-text bg-white"> <Search /></span>
                            <input
                                type="text"
                                className="form-control"
                                placeholder="Name, email, appointment no, speciality..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                            <button type="button" className="btn btn-outline-secondary" onClick={handleSearch}><Search /></button>
                            <button type="button" className="btn btn-outline-danger" onClick={handleClear}><SearchSlash /></button>
                        </div>

                        <select
                            className="form-select"
                            value={effectiveBranchId}
                            disabled={isBranchRestricted}
                            onChange={(e) => setBranchId(e.target.value)}
                            style={{ maxWidth: '200px' }}
                        >
                            {!isBranchRestricted && <option value="">All Branches</option>}
                            {isBranchRestricted && !hasAssignedBranch && (
                                <option value="0">No branch assigned</option>
                            )}
                            {branches.map((branch) => (
                                <option key={branch.id} value={branch.id}>{branch.branch_name}</option>
                            ))}
                        </select>

                        <select className="form-select" value={roleId} onChange={(e) => setRoleId(e.target.value)} style={{ maxWidth: '200px' }}>
                            <option value="">All Roles</option>
                            {roles.map((r) => (
                                <option key={r.id} value={r.id}>{r.role_name}</option>
                            ))}
                        </select>

                        <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: '180px' }}>
                            <option value="">Choose Status</option>
                            <option value="1">Active</option>
                            <option value="0">Inactive</option>
                        </select>
                    </div>
                </div>
                <div className="col-sm-12">
                    {error && <div className="alert alert-danger">{error}</div>}
                    {loading ? (
                        <div className="text-center py-5 text-muted">Loading staff...</div>
                    ) : (
                        staff.length === 0 ? (
                            <div className="text-center py-5 text-muted">No staff found yet.</div>
                        ) : (
                            <>
                            <div className="table-responsive">
                                <table className="table align-middle mb-0">
                                    <thead className="table-success">
                                        <tr>
                                            <th>#</th>
                                            <th>Actions</th>
                                            <th>Appointment No</th>
                                            <th>Name</th>
                                            <th>Email</th>
                                            <th>Role</th>
                                            <th>Branch</th>
                                            <th>Speciality</th>
                                            <th>Current Salary</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pagedStaff.map((item, idx) => (
                                            <tr key={item.id}>
                                                <th>{(page - 1) * PAGE_SIZE + idx + 1}</th>
                                                <td>
                                                    <div className="d-flex justify-content-start gap-2">
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline-info btn-sm"
                                                            onClick={() => handleViewStaff(item)}
                                                            aria-label="View staff details"
                                                            title="View Staff Details"
                                                        >
                                                            <Eye size={16} />
                                                        </button>
                                                        <Link
                                                            href={`/next_panel/staff/${item.id}/edit`}
                                                            className="btn btn-outline-secondary btn-sm"
                                                            aria-label="Edit staff"
                                                            title="Edit Staff"
                                                        >
                                                            <Edit size={16} />
                                                        </Link>
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline-danger btn-sm"
                                                            onClick={() => handleDelete(item.id, `${item.first_name} ${item.last_name || ""}`.trim())}
                                                            aria-label="Delete staff"
                                                            title="Delete Staff"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </div>
                                                </td>
                                                <td>{item.appointment_no}</td>
                                                <td>{item.first_name} {item.last_name || ""}</td>
                                                <td>
                                                    {item.email ? (
                                                        <span className="d-inline-flex align-items-center gap-1">
                                                            <Mail size={13} className="text-muted flex-shrink-0" />
                                                            <span>{item.email}</span>
                                                        </span>
                                                    ) : "—"}
                                                </td>
                                                <td>{item.role_name || "—"}</td>
                                                <td>{item.academy_name}-{item.branch_name || "—"}</td>
                                                <td>{item.speciality || "—"}</td>
                                                <td>{formatSalary(item.current_salary)}</td>
                                                <td>
                                                    <span className={`badge ${item.status === 1 ? "bg-success" : "bg-secondary"}`}>
                                                        {item.status === 1 ? "Active" : "Inactive"}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="mt-3">
                                <Pagination
                                    page={page}
                                    totalPages={totalPages}
                                    total={staff.length}
                                    onPageChange={setPage}
                                    pageSize={PAGE_SIZE}
                                />
                            </div>
                            </>
                        )
                    )}
                </div>
            </div>

            {viewStaff && (
                <div className="modal show d-block" style={{ backgroundColor: "rgba(7,30,38,0.5)" }} role="dialog">
                    <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title d-flex align-items-center gap-2">
                                    <Briefcase size={18} />
                                    <span>{`${viewStaff.first_name || ""} ${viewStaff.last_name || ""}`.trim() || "Staff Details"}</span>
                                </h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    aria-label="Close"
                                    onClick={() => setViewStaff(null)}
                                />
                            </div>
                            <div className="modal-body">
                                {viewLoading ? (
                                    <div className="text-center py-4 text-muted">Loading staff profile...</div>
                                ) : (
                                    <div className="row g-3">
                                        {[
                                            ["Appointment No", viewStaff.appointment_no],
                                            ["Full Name", `${viewStaff.first_name || ""} ${viewStaff.last_name || ""}`.trim()],
                                            ["Email", viewStaff.email || "—"],
                                            ["Phone", viewStaff.phone || "—"],
                                            ["Role", viewStaff.role_name || "—"],
                                            ["Academy", viewStaff.academy_name || "—"],
                                            ["Branch", viewStaff.branch_name || "—"],
                                            ["Gender", viewStaff.gender ? String(viewStaff.gender).toUpperCase() : "—"],
                                            ["Date of Birth", viewStaff.dob ? String(viewStaff.dob).slice(0, 10) : "—"],
                                            ["Speciality", viewStaff.speciality || "—"],
                                            ["Experience", viewStaff.experience !== undefined && viewStaff.experience !== null ? `${viewStaff.experience} yr(s)` : "—"],
                                            ["Qualification", viewStaff.qualification || "—"],
                                            ["Previous Academy", viewStaff.previous_academy || "—"],
                                            ["Last Salary", formatSalary(viewStaff.last_salary)],
                                            ["Current Salary", formatSalary(viewStaff.current_salary)],
                                            ["Date of Joining", viewStaff.date_of_joining ? String(viewStaff.date_of_joining).slice(0, 10) : "—"],
                                            ["Status", Number(viewStaff.status) === 1 ? "Active" : "Inactive"],
                                        ].map(([label, value]) => (
                                            <div key={label} className="col-12 col-sm-6">
                                                <div className="p-2 px-3 rounded-3 border bg-light d-flex justify-content-between align-items-center gap-2">
                                                    <span className="small fw-semibold text-muted">{label}</span>
                                                    <span className="small fw-bold text-dark text-end text-break">{value || "—"}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="modal-footer">
                                <Link
                                    href={`/next_panel/staff/${viewStaff.id}/edit`}
                                    className="btn btn-primary"
                                    onClick={() => setViewStaff(null)}
                                >
                                    <Edit size={15} className="me-1" /> Edit Staff
                                </Link>
                                <button type="button" className="btn btn-outline-secondary" onClick={() => setViewStaff(null)}>
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
