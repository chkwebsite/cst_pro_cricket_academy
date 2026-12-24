"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Edit, Eye, MapPin, Phone, Plus, Search, Trash2, X } from "lucide-react";

export default function ExternalGroundsMasterPage() {
    const [grounds, setGrounds] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [cityFilter, setCityFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [selectedGround, setSelectedGround] = useState(null);

    const loadGrounds = useCallback(async () => {
        try {
            setLoading(true);
            setError("");
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (cityFilter.trim()) params.set("city", cityFilter.trim());
            params.set("status", statusFilter);

            const res = await fetch(`/api/external-grounds?${params.toString()}`, { cache: "no-store" });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Failed to load external grounds");
            setGrounds(Array.isArray(json.grounds) ? json.grounds : []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [search, cityFilter, statusFilter]);

    useEffect(() => {
        loadGrounds();
    }, [loadGrounds]);

    const handleDelete = async (ground) => {
        if (!window.confirm(`Delete external ground "${ground.ground_name}"?`)) return;
        try {
            const res = await fetch(`/api/external-grounds/${ground.id}`, { method: "DELETE" });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Delete failed");
            loadGrounds();
        } catch (err) {
            setError(err.message);
        }
    };

    const cities = Array.from(new Set(grounds.map((g) => g.city).filter(Boolean))).sort();

    return (
        <div className="container-fluid py-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <div>
                    <h4 className="fw-bold mb-1">External Ground Master</h4>
                    <p className="text-muted mb-0 small">
                        Centralized third-party grounds shared across all CST Sports academies and branches.
                    </p>
                </div>
                <div className="d-flex gap-2">
                    <Link href="/next_panel/external-ground-bookings" className="btn btn-outline-primary btn-sm d-flex align-items-center">
                        Manage Booking Requests
                    </Link>
                    <Link href="/next_panel/external-grounds/new" className="btn btn-primary btn-sm d-flex align-items-center gap-1">
                        <Plus size={16} /> Add External Ground
                    </Link>
                </div>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}

            <div className="card border-0 shadow-sm mb-3">
                <div className="card-body">
                    <div className="row g-2 align-items-end">
                        <div className="col-md-5">
                            <label className="form-label small fw-semibold mb-1">Search</label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-white">
                                    <Search size={14} />
                                </span>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Ground name, code, city, owner..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="col-md-3">
                            <label className="form-label small fw-semibold mb-1">City</label>
                            <select className="form-select form-select-sm" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
                                <option value="">All Cities</option>
                                {cities.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-md-2">
                            <label className="form-label small fw-semibold mb-1">Status</label>
                            <select className="form-select form-select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="all">All Status</option>
                                <option value="1">Active Only</option>
                                <option value="0">Inactive Only</option>
                            </select>
                        </div>
                        <div className="col-md-2">
                            <button
                                type="button"
                                className="btn btn-outline-secondary btn-sm w-100"
                                onClick={() => {
                                    setSearch("");
                                    setCityFilter("");
                                    setStatusFilter("all");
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
                        <div className="text-center py-5 text-muted">Loading external grounds...</div>
                    ) : grounds.length === 0 ? (
                        <div className="text-center py-5 text-muted">
                            <p className="mb-2">No external grounds found.</p>
                            <Link href="/next_panel/external-grounds/new" className="btn btn-primary btn-sm">
                                Add First External Ground
                            </Link>
                        </div>
                    ) : (
                        <div className="table-responsive">
                            <table className="table table-hover align-middle mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th>Ground</th>
                                        <th>Owner Contact</th>
                                        <th>Type / Pitch</th>
                                        <th>Charges</th>
                                        <th>Active Requests</th>
                                        <th>Status</th>
                                        <th className="text-end">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {grounds.map((g) => (
                                        <tr key={g.id}>
                                            <td>
                                                <div className="d-flex align-items-center gap-2">
                                                    {g.ground_image ? (
                                                        <img
                                                            src={g.ground_image}
                                                            alt={g.ground_name}
                                                            className="rounded object-fit-cover border"
                                                            style={{ width: 46, height: 46 }}
                                                        />
                                                    ) : (
                                                        <div className="rounded bg-light border d-flex align-items-center justify-content-center" style={{ width: 46, height: 46 }}>
                                                            <MapPin size={18} className="text-muted" />
                                                        </div>
                                                    )}
                                                    <div>
                                                        <div className="fw-semibold">{g.ground_name}</div>
                                                        <div className="small text-muted">
                                                            {g.ground_code} · {[g.city, g.state].filter(Boolean).join(", ") || g.address}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td>
                                                <div className="fw-medium">{g.owner_name}</div>
                                                <div className="small text-muted d-flex align-items-center gap-1">
                                                    <Phone size={12} /> {g.owner_mobile}
                                                </div>
                                            </td>
                                            <td>
                                                <span className="badge text-bg-light border me-1">{g.ground_type}</span>
                                                {g.pitch_type && <span className="badge text-bg-light border">{g.pitch_type}</span>}
                                                {g.facilities && (
                                                    <div className="small text-muted text-truncate mt-1" style={{ maxWidth: 200 }}>
                                                        {g.facilities}
                                                    </div>
                                                )}
                                            </td>
                                            <td>
                                                <div className="small">
                                                    <div>Match: <strong>₹{Number(g.match_charges || g.ground_charges || 0).toLocaleString("en-IN")}</strong></div>
                                                    <div className="text-muted">Hourly: ₹{Number(g.hourly_charges || 0).toLocaleString("en-IN")}</div>
                                                </div>
                                            </td>
                                            <td>
                                                <span className="badge bg-info-subtle text-info border border-info-subtle">
                                                    {Number(g.active_bookings_count || 0)} Active
                                                </span>
                                            </td>
                                            <td>
                                                <span className={`badge ${Number(g.status) === 1 ? "bg-success" : "bg-secondary"}`}>
                                                    {Number(g.status) === 1 ? "Active" : "Inactive"}
                                                </span>
                                            </td>
                                            <td className="text-end">
                                                <div className="btn-group btn-group-sm">
                                                    <button
                                                        type="button"
                                                        className="btn btn-outline-info"
                                                        title="View Details"
                                                        onClick={() => setSelectedGround(g)}
                                                    >
                                                        <Eye size={14} />
                                                    </button>
                                                    <Link
                                                        href={`/next_panel/external-grounds/${g.id}/edit`}
                                                        className="btn btn-outline-primary"
                                                        title="Edit"
                                                    >
                                                        <Edit size={14} />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        className="btn btn-outline-danger"
                                                        title="Delete"
                                                        onClick={() => handleDelete(g)}
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {selectedGround && (
                <div className="modal show d-block" style={{ backgroundColor: "rgba(0,0,0,0.45)" }} role="dialog">
                    <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title fw-bold">{selectedGround.ground_name} ({selectedGround.ground_code})</h5>
                                <button type="button" className="btn btn-sm btn-light" onClick={() => setSelectedGround(null)}>
                                    <X size={16} />
                                </button>
                            </div>
                            <div className="modal-body">
                                <div className="row g-3">
                                    <div className="col-md-6">
                                        <h6 className="fw-bold text-primary">Owner & Location</h6>
                                        <p className="mb-1 small"><strong>Owner:</strong> {selectedGround.owner_name}</p>
                                        <p className="mb-1 small"><strong>Mobile:</strong> {selectedGround.owner_mobile}{selectedGround.alternate_mobile ? ` / ${selectedGround.alternate_mobile}` : ""}</p>
                                        {selectedGround.owner_email && <p className="mb-1 small"><strong>Email:</strong> {selectedGround.owner_email}</p>}
                                        <p className="mb-1 small"><strong>Address:</strong> {selectedGround.address}</p>
                                        <p className="mb-0 small"><strong>City / State:</strong> {[selectedGround.city, selectedGround.state, selectedGround.pincode].filter(Boolean).join(", ")}</p>
                                    </div>
                                    <div className="col-md-6">
                                        <h6 className="fw-bold text-primary">Specs & Pricing</h6>
                                        <p className="mb-1 small"><strong>Type:</strong> {selectedGround.ground_type} {selectedGround.pitch_type ? `· ${selectedGround.pitch_type}` : ""}</p>
                                        <p className="mb-1 small"><strong>Ground Charges:</strong> ₹{Number(selectedGround.ground_charges || 0).toLocaleString("en-IN")}</p>
                                        <p className="mb-1 small"><strong>Hourly Charges:</strong> ₹{Number(selectedGround.hourly_charges || 0).toLocaleString("en-IN")}</p>
                                        <p className="mb-1 small"><strong>Match Charges:</strong> ₹{Number(selectedGround.match_charges || 0).toLocaleString("en-IN")}</p>
                                        <p className="mb-0 small"><strong>Facilities:</strong> {selectedGround.facilities || "—"}</p>
                                    </div>
                                    {selectedGround.description && (
                                        <div className="col-12">
                                            <h6 className="fw-bold text-primary">Description</h6>
                                            <p className="small text-muted mb-0">{selectedGround.description}</p>
                                        </div>
                                    )}
                                    {selectedGround.images?.length > 0 && (
                                        <div className="col-12">
                                            <h6 className="fw-bold text-primary">Gallery</h6>
                                            <div className="d-flex flex-wrap gap-2">
                                                {selectedGround.images.map((src, idx) => (
                                                    <img key={idx} src={src} alt="Ground" className="rounded border object-fit-cover" style={{ width: 130, height: 90 }} />
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
