"use client";

import { Edit, Search, SearchSlash, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useUser } from "../components/UserContext";
import Pagination from "../components/Pagination";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import useOrgOptions from "../teams/useOrgOptions";
import OrganizationScopeFilters from "../components/OrganizationScopeFilters";

const formatDate = (val) => {
    if (!val) return "—";
    const [y, m, d] = String(val).slice(0, 10).split("-");
    return d && m && y ? `${d}/${m}/${y}` : String(val).slice(0, 10);
};

export default function AdmissionPlayersPage() {
    // STATES
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [players, setPlayers] = useState([]);
    const [roles, setRoles] = useState([]);

    const [search, setSearch] = useState("");
    const [academyId, setAcademyId] = useState("");
    const [branchId, setBranchId] = useState("");
    const [roleId, setRoleId] = useState("");
    const [status, setStatus] = useState("");
    const [underAge, setUnderAge] = useState("");
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;
    const {user} = useUser();
    const me = useCurrentUser();
    const { academies, branches: orgBranches } = useOrgOptions(me);
    const hasSessionUser = Boolean(user);
    const isSuperAdmin = me.isSuper;
    const isBranchAdmin = me.role === ROLES.BRANCH;
    const effectiveAcademyId = isSuperAdmin ? academyId : (me.academyId ? String(me.academyId) : "");
    const effectiveBranchId = isBranchAdmin ? (me.branchId ? String(me.branchId) : "") : branchId;

    // LOAD ROLES (once, for filters)
    useEffect(() => {
        if (!hasSessionUser) return;

        const loadFilterOptions = async () => {
            try {
                const roleRes = await fetch("/api/roles");
                const roleJson = await roleRes.json();
                if (roleRes.ok && roleJson.success) setRoles(roleJson.data || []);
            } catch {
                // non-fatal — filters just won't populate
            }
        };
        loadFilterOptions();
    }, [hasSessionUser]);

    const loadPlayers = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
            if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
            if (roleId) params.set("role_id", roleId);
            if (status !== "") params.set("status", status);
            if (underAge !== "") params.set("under_age", underAge);

            const query = params.toString();
            const res = await fetch(`/api/admission-players${query ? `?${query}` : ""}`, {
                cache: "no-store",
            });
            const json = await res.json();

            if (!res.ok || !json.success) throw new Error(json.message || "Unable to load Players.");

            setPlayers(json.data || []);
        } catch (error) {
            setError(error.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!hasSessionUser) return;

        // eslint-disable-next-line react-hooks/set-state-in-effect
        loadPlayers();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasSessionUser, effectiveAcademyId, effectiveBranchId, roleId, status, underAge]);

    const handleSearch = (e) => {
        e.preventDefault();
        loadPlayers();
    };

    const handleClear = (e) => {
        e.preventDefault();
        setSearch("");
        setAcademyId("");
        setBranchId("");
        setRoleId("");
        setStatus("");
        setUnderAge("");
        // loadPlayers runs via the effect once the filter states above settle;
        // call directly too since "search" isn't a dependency of that effect
        setTimeout(loadPlayers, 0);
    };

    const handleDelete = async (id, name) => {
        if (!confirm(`Delete admission player "${name}"?`)) return;
        setError(null);
        try {
            const res = await fetch(`/api/admission-players/${id}`, { method: "DELETE" });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.message || "Unable to delete player");
            setPlayers((current) => current.filter((p) => p.id !== id));
        } catch (error) {
            setError(error.message);
        }
    };

    const totalPages = Math.ceil(players.length / PAGE_SIZE) || 1;
    const pagedPlayers = players.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return (
        <div className="container-fluid">
            <div className="row g-3">
                <div className="col-sm-12">
                    <div className="bg-white rounded-4 shadow-sm p-4 mb-4">
                        <div className="d-flex justify-content-between align-items-center gap-3">
                            <div className="">
                                <h3 className="mb-0"><Users /> Admission Players</h3>
                                <p className="text-muted mb-0">Manage player admissions across branches.</p>
                            </div>
                            <Link href="/next_panel/admission-players/new" className="btn btn-primary px-4">
                                <Users size={18} /> Add Player
                            </Link>
                        </div>
                    </div>
                </div>
                <div className="col-sm-12">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                        <div className="input-group" style={{ maxWidth: '320px' }}>
                            <span className="input-group-text bg-white"> <Search /></span>
                            <input
                                type="text"
                                className="form-control"
                                placeholder="Name, admission no, phone..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                            <button type="button" className="btn btn-outline-secondary" onClick={handleSearch}><Search /></button>
                            <button type="button" className="btn btn-outline-danger" onClick={handleClear}><SearchSlash /></button>
                        </div>

                        <OrganizationScopeFilters
                            me={me}
                            academies={academies}
                            branches={orgBranches}
                            academyId={academyId}
                            branchId={branchId}
                            hideLabels
                            onAcademyChange={(val) => {
                                setAcademyId(val);
                                setBranchId("");
                                setPage(1);
                            }}
                            onBranchChange={(val) => {
                                setBranchId(val);
                                setPage(1);
                            }}
                        />

                        <select className="form-select" value={roleId} onChange={(e) => setRoleId(e.target.value)} style={{ maxWidth: '180px' }}>
                            <option value="">All Roles</option>
                            {roles.map((r) => (
                                <option key={r.id} value={r.id}>{r.role_name}</option>
                            ))}
                        </select>

                        <select className="form-select" value={underAge} onChange={(e) => setUnderAge(e.target.value)} style={{ maxWidth: '160px' }}>
                            <option value="">Any Age Type</option>
                            <option value="1">Under Age</option>
                            <option value="0">Not Under Age</option>
                        </select>

                        <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: '160px' }}>
                            <option value="">Choose Status</option>
                            <option value="1">Active</option>
                            <option value="0">Inactive</option>
                        </select>
                    </div>
                </div>
                <div className="col-sm-12">
                    {error && <div className="alert alert-danger">{error}</div>}
                    {loading ? (
                        <div className="text-center py-5 text-muted">Loading players...</div>
                    ) : (
                        players.length === 0 ? (
                            <div className="text-center py-5 text-muted">No admission players found yet.</div>
                        ) : (
                            <>
                            <div className="table-responsive">
                                <table className="table align-middle mb-0">
                                    <thead className="table-success">
                                        <tr>
                                            <th>#</th>
                                            <th>Actions</th>
                                            <th>Admission No</th>
                                            <th>User ID</th>
                                            <th>Name</th>
                                            <th>Branch</th>
                                            <th>Role</th>
                                            <th>Date of Joining</th>
                                            <th>Date of Appointment</th>
                                            <th>Phone</th>
                                            <th>Under Age</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pagedPlayers.map((item, idx) => (
                                            <tr key={item.id}>
                                                <th>{(page - 1) * PAGE_SIZE + idx + 1}</th>
                                                <td>
                                                    <div className="d-flex justify-content-start gap-2">
                                                        <Link
                                                            href={`/next_panel/admission-players/${item.id}/edit`}
                                                            className="btn btn-outline-secondary"
                                                            aria-label="Edit player"
                                                        >
                                                            <Edit size={16} />
                                                        </Link>
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline-danger"
                                                            onClick={() => handleDelete(item.id, `${item.first_name} ${item.last_name || ""}`.trim())}
                                                            aria-label="Delete player"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </div>
                                                </td>
                                                <td>{item.admission_no}</td>
                                                <td>{item.user_id ? item.user_id : "Not Registered"}</td>
                                                <td>{item.first_name} {item.last_name || ""}</td>
                                                <td>{item.branch_name}</td>
                                                <td>{item.role_name}</td>
                                                <td>
                                                    <span className="badge bg-light text-dark border">
                                                        {formatDate(item.date_of_joining)}
                                                    </span>
                                                </td>
                                                <td>
                                                    <small className="text-muted">
                                                        {formatDate(item.date_of_appointment)}
                                                    </small>
                                                </td>
                                                <td>{item.phone || "—"}</td>
                                                <td>
                                                    <span className={`badge ${item.under_age === 1 ? "bg-warning text-dark" : "bg-light text-dark"}`}>
                                                        {item.under_age === 1 ? "Yes" : "No"}
                                                    </span>
                                                </td>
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
                                    total={players.length}
                                    onPageChange={setPage}
                                    pageSize={PAGE_SIZE}
                                />
                            </div>
                            </>
                        )
                    )}
                </div>
            </div>
        </div>
    );
}
