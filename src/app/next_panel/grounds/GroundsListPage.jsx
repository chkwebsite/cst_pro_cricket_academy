"use client";

import { Edit, Eye, Images, Search, SearchSlash, Trash2, Trees, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useUser } from "../components/UserContext";
import Pagination from "../components/Pagination";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";

export default function GroundsListPage({ onOpenGroundPhotos }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [grounds, setGrounds] = useState([]);

    // Filters (all supported server-side by GET /api/ground)
    const [name, setName] = useState("");
    const [code, setCode] = useState("");
    const [phone, setPhone] = useState("");
    const [address, setAddress] = useState("");
    const [status, setStatus] = useState("");
    const [academyId, setAcademyId] = useState("");
    const [academies, setAcademies] = useState([]);
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;
    const {user} = useUser();
    const hasSessionUser = Boolean(user);
    const userAcademyId = user?.academy_id;
    const hasAssignedAcademy =
        userAcademyId !== null &&
        userAcademyId !== undefined &&
        userAcademyId !== "" &&
        Number(userAcademyId) !== 0;
    const effectiveAcademyId = hasAssignedAcademy ? String(userAcademyId) : academyId;

    // Academies for the filter dropdown
    useEffect(() => {
        if (!hasSessionUser) return;

        const loadAcademies = async () => {
            try {
                const res = await fetch("/api/academies");
                const json = await res.json();
                if (res.ok && json.success) {
                    const academyList = Array.isArray(json.data) ? json.data : [];
                    setAcademies(
                        hasAssignedAcademy
                            ? academyList.filter((academy) => Number(academy.id) === Number(userAcademyId))
                            : academyList
                    );
                }
            } catch {
                /* filter just stays empty */
            }
        };
        loadAcademies();
    }, [hasSessionUser, hasAssignedAcademy, userAcademyId]);

    // Debounced fetch so we don't hit the API on every keystroke
    useEffect(() => {
        if (!hasSessionUser) return;

        const controller = new AbortController();

        const timer = setTimeout(async () => {
            setLoading(true);
            setError(null);
            try {
                const params = new URLSearchParams();
                if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
                if (name.trim()) params.set("name", name.trim());
                if (code.trim()) params.set("code", code.trim());
                if (phone.trim()) params.set("phone", phone.trim());
                if (address.trim()) params.set("address", address.trim());
                if (status !== "") params.set("status", status);

                const query = params.toString();
                const res = await fetch(`/api/ground${query ? `?${query}` : ""}`, {
                    signal: controller.signal,
                });
                const json = await res.json();

                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Unable to load Grounds.");
                }
                setGrounds(json.data || []);
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }, 300);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [hasSessionUser, effectiveAcademyId, name, code, phone, address, status]);

    const handleClear = (e) => {
        e.preventDefault();
        setName("");
        setCode("");
        setPhone("");
        setAddress("");
        setStatus("");
        setAcademyId("");
    };

    const handleDelete = async (id, groundName) => {
        if (!confirm(`Delete ground "${groundName}"?`)) return;
        setError(null);
        try {
            const res = await fetch(`/api/ground/${id}`, { method: "DELETE" });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to delete ground");
            }
            setGrounds((current) => current.filter((g) => g.id !== id));
        } catch (err) {
            setError(err.message);
        }
    };

    const facilities = (value) =>
        (value || "")
            .split(",")
            .map((f) => f.trim())
            .filter(Boolean);

    const totalPages = Math.ceil(grounds.length / PAGE_SIZE) || 1;
    const pagedGrounds = grounds.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return (
        <div className="container-fluid">
            <div className="row g-3">
                {/* Header */}
                <div className="col-sm-12">
                    <div className="bg-white rounded-4 shadow-sm p-4">
                        <div className="d-flex justify-content-between align-items-center gap-3">
                            <div>
                                <h3 className="mb-0"><Trees /> Grounds</h3>
                                <p className="text-muted mb-0">Manage grounds, contacts, and facilities.</p>
                            </div>
                            <Link href="/next_panel/grounds/new" className="btn btn-primary px-4">
                                <Trees size={18} /> Add Ground
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Filters */}
                <div className="col-sm-12">
                    <div className="bg-white border rounded-4 shadow-sm p-3">
                        <div className="row g-2 align-items-end">
                            <div className="col-12 col-sm-6 col-xl-2">
                                <label className="form-label small fw-semibold text-muted mb-1">Academy</label>
                                <select
                                    className="form-select"
                                    value={effectiveAcademyId}
                                    disabled={hasAssignedAcademy}
                                    onChange={(e) => setAcademyId(e.target.value)}
                                >
                                    {!hasAssignedAcademy && <option value="">All Academies</option>}
                                    {academies.map((a) => (
                                        <option key={a.id} value={a.id}>{a.academy_name}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="col-12 col-sm-6 col-xl-2">
                                <label className="form-label small fw-semibold text-muted mb-1">Ground Name</label>
                                <div className="input-group">
                                    <span className="input-group-text bg-white"><Search size={16} /></span>
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="Ground name"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="col-6 col-sm-4 col-xl-2">
                                <label className="form-label small fw-semibold text-muted mb-1">Code</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Code"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                />
                            </div>

                            <div className="col-6 col-sm-4 col-xl-2">
                                <label className="form-label small fw-semibold text-muted mb-1">Phone</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Phone"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                />
                            </div>

                            <div className="col-12 col-sm-4 col-xl-2">
                                <label className="form-label small fw-semibold text-muted mb-1">Address</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Address"
                                    value={address}
                                    onChange={(e) => setAddress(e.target.value)}
                                />
                            </div>

                            <div className="col-12 col-sm-6 col-xl-2">
                                <label className="form-label small fw-semibold text-muted mb-1">Status</label>
                                <div className="d-flex gap-2 align-items-center">
                                    <select
                                        className="form-select"
                                        value={status}
                                        onChange={(e) => setStatus(e.target.value)}
                                    >
                                        <option value="">Choose Status</option>
                                        <option value="1">Active</option>
                                        <option value="0">Inactive</option>
                                    </select>
                                    <button
                                        type="button"
                                        className="btn btn-outline-danger flex-shrink-0"
                                        onClick={handleClear}
                                        aria-label="Clear filters"
                                        title="Clear filters"
                                    >
                                        <SearchSlash size={18} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Table */}
                <div className="col-sm-12">
                    {error && <div className="alert alert-danger">{error}</div>}

                    {loading ? (
                        <div className="text-center py-5 text-muted">Loading grounds...</div>
                    ) : grounds.length === 0 ? (
                        <div className="text-center py-5 text-muted">No grounds found.</div>
                    ) : (
                        <div className="table-responsive">
                            <table className="table align-middle mb-0">
                                <thead className="table-success">
                                    <tr>
                                        <th style={{ width: "44px" }}>#</th>
                                        <th style={{ width: "1%" }} className="text-nowrap">Actions</th>
                                        <th>Photos</th>
                                        <th>Academy</th>
                                        <th>Ground</th>
                                        <th>Contact</th>
                                        <th>Address</th>
                                        <th>Facilities</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagedGrounds.map((item, idx) => (
                                        <tr key={item.id}>
                                            <th>{(page - 1) * PAGE_SIZE + idx + 1}</th>
                                            <td>
                                                <div className="d-inline-flex flex-nowrap justify-content-start gap-1">
                                                    <Link
                                                        href={`/next_panel/grounds/${item.id}`}
                                                        className="btn btn-sm btn-outline-primary"
                                                        aria-label="View ground details"
                                                    >
                                                        <Eye size={15} />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-success"
                                                        aria-label="Manage ground photos"
                                                        title="Manage ground photos"
                                                        onClick={() => onOpenGroundPhotos?.(item.id)}
                                                    >
                                                        <Images size={15} />
                                                    </button>
                                                    <Link
                                                        href={`/next_panel/grounds/${item.id}/edit`}
                                                        className="btn btn-sm btn-outline-secondary"
                                                        aria-label="Edit ground"
                                                    >
                                                        <Edit size={15} />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-danger"
                                                        onClick={() => handleDelete(item.id, item.ground_name)}
                                                        aria-label="Delete ground"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                            <td>
                                                {item.ground_image ? (
                                                    <Link
                                                        href={`/next_panel/grounds/${item.id}`}
                                                        className="d-inline-flex align-items-center gap-2 text-decoration-none"
                                                        title="View ground photos"
                                                    >
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={normalizeUploadUrl(item.ground_image, "grounds")}
                                                            alt={item.ground_name}
                                                            width={48}
                                                            height={36}
                                                            className="rounded border object-fit-cover"
                                                        />
                                                        <span className="badge text-bg-light border">
                                                            {item.image_count || item.images?.length || 1}
                                                        </span>
                                                    </Link>
                                                ) : (
                                                    <Link
                                                        href={`/next_panel/ground-images/new?ground_id=${item.id}`}
                                                        className="badge text-bg-light border text-decoration-none"
                                                    >
                                                        + Add Photo
                                                    </Link>
                                                )}
                                            </td>
                                            <td>{item.academy_name || "—"}</td>
                                            <td>
                                                <div>{item.ground_name}</div>
                                                <small className="text-muted">{item.ground_code}</small>
                                            </td>
                                            <td>
                                                <div>{item.contact_person || "—"}</div>
                                                {item.phone && (
                                                    <small className="text-muted d-block">
                                                        <Phone size={12} className="me-1" />{item.phone}
                                                    </small>
                                                )}
                                                {item.email && (
                                                    <small className="text-muted d-block">{item.email}</small>
                                                )}
                                            </td>
                                            <td style={{ minWidth: "150px", maxWidth: "200px" }}>
                                                <MapPin size={14} className="me-1 text-muted" />
                                                {item.address}
                                            </td>
                                            <td style={{ minWidth: "150px", maxWidth: "210px" }}>
                                                {facilities(item.ground_facility).length === 0 ? (
                                                    "—"
                                                ) : (
                                                    <div className="d-flex flex-wrap gap-1">
                                                        {facilities(item.ground_facility).map((f, i) => (
                                                            <span key={i} className="badge text-bg-light border">{f}</span>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                            <td>
                                                <span className={`badge ${Number(item.status) === 1 ? "bg-success" : "bg-secondary"}`}>
                                                    {Number(item.status) === 1 ? "Active" : "Inactive"}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {!loading && grounds.length > 0 && (
                        <div className="mt-3">
                            <Pagination
                                page={page}
                                totalPages={totalPages}
                                total={grounds.length}
                                onPageChange={setPage}
                                pageSize={PAGE_SIZE}
                            />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
