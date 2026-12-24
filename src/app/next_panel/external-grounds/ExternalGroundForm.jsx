"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";

const GROUND_TYPES = ["Turf", "Matting", "Astro Turf", "Cement", "Hybrid", "Natural Grass"];
const PITCH_TYPES = ["Red Soil", "Black Soil", "Clay Turf", "Matting", "Synthetic", "Mixed"];

const INITIAL_STATE = {
    ground_code: "",
    ground_name: "",
    owner_name: "",
    owner_mobile: "",
    alternate_mobile: "",
    owner_email: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    ground_type: "Turf",
    pitch_type: "Black Soil",
    facilities: "",
    ground_charges: "",
    hourly_charges: "",
    match_charges: "",
    description: "",
    status: "1",
};

export default function ExternalGroundForm({ id = null }) {
    const router = useRouter();
    const isEdit = Boolean(id);

    const [formData, setFormData] = useState(INITIAL_STATE);
    const [existingImages, setExistingImages] = useState([]);
    const [newFiles, setNewFiles] = useState([]);
    const [previews, setPreviews] = useState([]);
    const [fetching, setFetching] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!isEdit) {
            fetch("/api/external-grounds?next_code=true")
                .then((r) => r.json())
                .then((d) => {
                    if (d?.next_code) {
                        setFormData((prev) => (prev.ground_code ? prev : { ...prev, ground_code: d.next_code }));
                    }
                })
                .catch(() => {});
            return;
        }

        let cancelled = false;
        (async () => {
            try {
                setFetching(true);
                const res = await fetch(`/api/external-grounds/${id}`);
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || "Failed to load external ground");
                if (cancelled) return;
                const g = data.ground || data.data;
                setFormData({
                    ground_code: g.ground_code || "",
                    ground_name: g.ground_name || "",
                    owner_name: g.owner_name || "",
                    owner_mobile: g.owner_mobile || "",
                    alternate_mobile: g.alternate_mobile || "",
                    owner_email: g.owner_email || "",
                    address: g.address || "",
                    city: g.city || "",
                    state: g.state || "",
                    pincode: g.pincode || "",
                    ground_type: g.ground_type || "Turf",
                    pitch_type: g.pitch_type || "",
                    facilities: g.facilities || "",
                    ground_charges: g.ground_charges != null ? String(g.ground_charges) : "",
                    hourly_charges: g.hourly_charges != null ? String(g.hourly_charges) : "",
                    match_charges: g.match_charges != null ? String(g.match_charges) : "",
                    description: g.description || "",
                    status: g.status !== undefined ? String(g.status) : "1",
                });
                setExistingImages(Array.isArray(g.images) ? g.images : g.ground_image ? [g.ground_image] : []);
            } catch (err) {
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setFetching(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [id, isEdit]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleFileSelect = (e) => {
        const chosen = Array.from(e.target.files || []);
        if (existingImages.length + newFiles.length + chosen.length > 4) {
            setError("Maximum 4 images are allowed per external ground.");
            return;
        }
        setError("");
        setNewFiles((prev) => [...prev, ...chosen]);
        const newUrls = chosen.map((file) => URL.createObjectURL(file));
        setPreviews((prev) => [...prev, ...newUrls]);
    };

    const removeExistingImage = (idx) => {
        setExistingImages((prev) => prev.filter((_, i) => i !== idx));
    };

    const removeNewFile = (idx) => {
        setNewFiles((prev) => prev.filter((_, i) => i !== idx));
        setPreviews((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!formData.ground_name.trim() || !formData.owner_name.trim() || !formData.owner_mobile.trim() || !formData.address.trim()) {
            setError("Ground Name, Owner Name, Owner Mobile, and Ground Address are required.");
            return;
        }

        try {
            setSaving(true);
            const fd = new FormData();
            Object.entries(formData).forEach(([k, v]) => {
                fd.append(k, v ?? "");
            });
            fd.append("existing_images", JSON.stringify(existingImages));
            newFiles.forEach((file) => fd.append("ground_images", file));

            const res = await fetch(isEdit ? `/api/external-grounds/${id}` : "/api/external-grounds", {
                method: isEdit ? "PUT" : "POST",
                body: fd,
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.message || "Failed to save external ground");
            }

            router.push("/next_panel/external-grounds");
            router.refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    if (fetching) {
        return <div className="text-center py-5">Loading external ground details...</div>;
    }

    return (
        <div className="card shadow-sm border-0">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
                <h5 className="mb-0 fw-bold">{isEdit ? "Edit External Ground" : "Add External Ground"}</h5>
                <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => router.push("/next_panel/external-grounds")}
                >
                    Back to Master List
                </button>
            </div>
            <div className="card-body">
                {error && <div className="alert alert-danger">{error}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="row g-3">
                        <div className="col-md-4">
                            <label className="form-label fw-semibold">Ground Code</label>
                            <input
                                type="text"
                                name="ground_code"
                                className="form-control"
                                value={formData.ground_code}
                                onChange={handleChange}
                                placeholder="EXT-GD-001"
                            />
                        </div>
                        <div className="col-md-5">
                            <label className="form-label fw-semibold">
                                Ground Name <span className="text-danger">*</span>
                            </label>
                            <input
                                type="text"
                                name="ground_name"
                                className="form-control"
                                value={formData.ground_name}
                                onChange={handleChange}
                                placeholder="e.g. City Cricket Stadium"
                                required
                            />
                        </div>
                        <div className="col-md-3">
                            <label className="form-label fw-semibold">Status</label>
                            <select name="status" className="form-select" value={formData.status} onChange={handleChange}>
                                <option value="1">Active</option>
                                <option value="0">Inactive</option>
                            </select>
                        </div>

                        <div className="col-md-4">
                            <label className="form-label fw-semibold">
                                Ground Owner Name <span className="text-danger">*</span>
                            </label>
                            <input
                                type="text"
                                name="owner_name"
                                className="form-control"
                                value={formData.owner_name}
                                onChange={handleChange}
                                placeholder="Owner / Contact Person"
                                required
                            />
                        </div>
                        <div className="col-md-3">
                            <label className="form-label fw-semibold">
                                Owner Mobile <span className="text-danger">*</span>
                            </label>
                            <input
                                type="text"
                                name="owner_mobile"
                                className="form-control"
                                value={formData.owner_mobile}
                                onChange={handleChange}
                                placeholder="10-digit mobile"
                                required
                            />
                        </div>
                        <div className="col-md-2">
                            <label className="form-label fw-semibold">Alternate Mobile</label>
                            <input
                                type="text"
                                name="alternate_mobile"
                                className="form-control"
                                value={formData.alternate_mobile}
                                onChange={handleChange}
                                placeholder="Optional"
                            />
                        </div>
                        <div className="col-md-3">
                            <label className="form-label fw-semibold">Owner Email</label>
                            <input
                                type="email"
                                name="owner_email"
                                className="form-control"
                                value={formData.owner_email}
                                onChange={handleChange}
                                placeholder="owner@example.com"
                            />
                        </div>

                        <div className="col-12">
                            <label className="form-label fw-semibold">
                                Ground Address <span className="text-danger">*</span>
                            </label>
                            <textarea
                                name="address"
                                rows={2}
                                className="form-control"
                                value={formData.address}
                                onChange={handleChange}
                                placeholder="Full street address, sector/landmark"
                                required
                            />
                        </div>

                        <div className="col-md-4">
                            <label className="form-label fw-semibold">City</label>
                            <input type="text" name="city" className="form-control" value={formData.city} onChange={handleChange} />
                        </div>
                        <div className="col-md-4">
                            <label className="form-label fw-semibold">State</label>
                            <input type="text" name="state" className="form-control" value={formData.state} onChange={handleChange} />
                        </div>
                        <div className="col-md-4">
                            <label className="form-label fw-semibold">Pincode</label>
                            <input type="text" name="pincode" className="form-control" value={formData.pincode} onChange={handleChange} />
                        </div>

                        <div className="col-md-4">
                            <label className="form-label fw-semibold">Ground Type</label>
                            <select name="ground_type" className="form-select" value={formData.ground_type} onChange={handleChange}>
                                {GROUND_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                        {t}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="col-md-4">
                            <label className="form-label fw-semibold">Pitch Type</label>
                            <select name="pitch_type" className="form-select" value={formData.pitch_type} onChange={handleChange}>
                                <option value="">Select Pitch Type</option>
                                {PITCH_TYPES.map((p) => (
                                    <option key={p} value={p}>
                                        {p}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="col-md-4">
                            <label className="form-label fw-semibold">Available Facilities</label>
                            <input
                                type="text"
                                name="facilities"
                                className="form-control"
                                value={formData.facilities}
                                onChange={handleChange}
                                placeholder="e.g. Floodlights, Sight Screen, Pavilion, Nets"
                            />
                        </div>

                        <div className="col-md-4">
                            <label className="form-label fw-semibold">Ground Charges (₹)</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                name="ground_charges"
                                className="form-control"
                                value={formData.ground_charges}
                                onChange={handleChange}
                                placeholder="Standard base charges"
                            />
                        </div>
                        <div className="col-md-4">
                            <label className="form-label fw-semibold">Hourly Charges (₹)</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                name="hourly_charges"
                                className="form-control"
                                value={formData.hourly_charges}
                                onChange={handleChange}
                                placeholder="Per hour rate"
                            />
                        </div>
                        <div className="col-md-4">
                            <label className="form-label fw-semibold">Match Charges (₹)</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                name="match_charges"
                                className="form-control"
                                value={formData.match_charges}
                                onChange={handleChange}
                                placeholder="Full match rate"
                            />
                        </div>

                        <div className="col-12">
                            <label className="form-label fw-semibold">Description / Ground Notes</label>
                            <textarea
                                name="description"
                                rows={2}
                                className="form-control"
                                value={formData.description}
                                onChange={handleChange}
                                placeholder="Boundary dimensions, parking, catering notes..."
                            />
                        </div>

                        <div className="col-12">
                            <label className="form-label fw-semibold d-block">Ground Images (up to 4)</label>
                            <div className="d-flex flex-wrap gap-2 mb-2">
                                {existingImages.map((src, idx) => (
                                    <div key={`ex-${idx}`} className="position-relative border rounded p-1" style={{ width: 96, height: 80 }}>
                                        <img src={src} alt="Ground" className="w-100 h-100 object-fit-cover rounded" />
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-danger position-absolute top-0 end-0 p-1"
                                            onClick={() => removeExistingImage(idx)}
                                            aria-label="Remove image"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                ))}
                                {previews.map((src, idx) => (
                                    <div key={`new-${idx}`} className="position-relative border rounded p-1" style={{ width: 96, height: 80 }}>
                                        <img src={src} alt="Preview" className="w-100 h-100 object-fit-cover rounded" />
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-danger position-absolute top-0 end-0 p-1"
                                            onClick={() => removeNewFile(idx)}
                                            aria-label="Remove preview"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                            <label className="btn btn-outline-primary btn-sm d-inline-flex align-items-center gap-2">
                                <ImagePlus size={16} />
                                <span>Upload Images</span>
                                <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    multiple
                                    hidden
                                    onChange={handleFileSelect}
                                />
                            </label>
                        </div>
                    </div>

                    <div className="mt-4 d-flex gap-2">
                        <button type="submit" className="btn btn-primary" disabled={saving}>
                            {saving ? "Saving..." : isEdit ? "Update External Ground" : "Create External Ground"}
                        </button>
                        <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={() => router.push("/next_panel/external-grounds")}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
