"use client";

import { useEffect, useState } from "react";
import {
    AlertCircle,
    CheckCircle2,
    Edit2,
    History,
    Image as ImageIcon,
    Lock,
    Plus,
    Power,
    QrCode,
    RefreshCw,
    ShieldAlert,
    Trash2,
    Upload,
} from "lucide-react";
import useCurrentUser from "../../teams/useCurrentUser";

export default function SaasQrManagementPage() {
    const { ready, isSuper } = useCurrentUser();

    const [qrCodes, setQrCodes] = useState([]);
    const [activeQr, setActiveQr] = useState(null);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [successMsg, setSuccessMsg] = useState("");

    // Upload / Replace Modal
    const [showModal, setShowModal] = useState(false);
    const [editingQr, setEditingQr] = useState(null);
    const [title, setTitle] = useState("");
    const [accountName, setAccountName] = useState("");
    const [upiId, setUpiId] = useState("");
    const [activateNow, setActivateNow] = useState(true);
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState("");
    const [saving, setSaving] = useState(false);
    const [modalError, setModalError] = useState("");

    const loadQrData = async () => {
        setLoading(true);
        setError("");
        try {
            const res = await fetch("/api/saas-qr", { cache: "no-store" });
            const json = await res.json();
            if (!res.ok) {
                throw new Error(json.message || "Failed to load QR codes.");
            }
            setQrCodes(json.data || []);
            setActiveQr(json.active_qr || null);
            setHistory(json.history || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (ready && isSuper) {
            loadQrData();
        } else if (ready && !isSuper) {
            setLoading(false);
        }
    }, [ready, isSuper]);

    // Revoke local object preview URL on change
    useEffect(() => {
        return () => {
            if (previewUrl && previewUrl.startsWith("blob:")) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const openUploadModal = () => {
        setEditingQr(null);
        setTitle("");
        setAccountName("");
        setUpiId("");
        setActivateNow(!activeQr);
        setSelectedFile(null);
        setPreviewUrl("");
        setModalError("");
        setShowModal(true);
    };

    const openEditModal = (qr) => {
        setEditingQr(qr);
        setTitle(qr.title || "");
        setAccountName(qr.account_name || "");
        setUpiId(qr.upi_id || "");
        setActivateNow(Boolean(qr.is_active));
        setSelectedFile(null);
        setPreviewUrl(qr.image_url || "");
        setModalError("");
        setShowModal(true);
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) {
            setSelectedFile(null);
            setPreviewUrl(editingQr ? editingQr.image_url : "");
            return;
        }
        const allowedTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
        const lowerName = file.name.toLowerCase();
        if (!allowedTypes.has(file.type) || (!lowerName.endsWith(".png") && !lowerName.endsWith(".jpg") && !lowerName.endsWith(".jpeg") && !lowerName.endsWith(".webp"))) {
            setModalError("Invalid file format. Only PNG, JPG, JPEG, and WEBP QR images are allowed (SVG is blocked).");
            e.target.value = "";
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            setModalError("QR image exceeds the 2MB file size limit.");
            e.target.value = "";
            return;
        }

        setModalError("");
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setModalError("");
        setSuccessMsg("");

        if (!title.trim()) {
            setModalError("QR Code Title/Name is required.");
            return;
        }

        if (!editingQr && !selectedFile) {
            setModalError("Please select a QR code image (PNG, JPG, or WEBP).");
            return;
        }

        setSaving(true);
        try {
            let res;
            if (editingQr) {
                const fd = new FormData();
                fd.append("title", title.trim());
                fd.append("account_name", accountName.trim());
                fd.append("upi_id", upiId.trim());
                if (selectedFile) {
                    fd.append("qr_image", selectedFile);
                }
                res = await fetch(`/api/saas-qr/${editingQr.id}`, {
                    method: "PUT",
                    body: fd,
                });
            } else {
                const fd = new FormData();
                fd.append("title", title.trim());
                fd.append("account_name", accountName.trim());
                fd.append("upi_id", upiId.trim());
                fd.append("activate_now", activateNow ? "1" : "0");
                fd.append("qr_image", selectedFile);
                res = await fetch("/api/saas-qr", {
                    method: "POST",
                    body: fd,
                });
            }

            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Failed to save QR code.");

            setSuccessMsg(json.message || "QR code saved securely.");
            setShowModal(false);
            loadQrData();
        } catch (err) {
            setModalError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleToggleActivation = async (qr) => {
        const nextAction = qr.is_active ? "deactivate" : "activate";
        const confirmMsg = qr.is_active
            ? `Deactivate "${qr.title}"? No QR code will be displayed to academies until another QR code is activated.`
            : `Activate "${qr.title}"? Any currently active QR code will automatically be deactivated.`;

        if (!confirm(confirmMsg)) return;

        setError("");
        setSuccessMsg("");
        try {
            const res = await fetch(`/api/saas-qr/${qr.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: nextAction }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Failed to update QR activation status.");
            setSuccessMsg(json.message);
            loadQrData();
        } catch (err) {
            setError(err.message);
        }
    };

    const handleDelete = async (qr) => {
        if (qr.is_active) {
            setError("Cannot delete the currently active QR code. Please deactivate it first.");
            return;
        }
        if (!confirm(`Delete inactive QR code "${qr.title}"? This action cannot be undone.`)) return;

        setError("");
        setSuccessMsg("");
        try {
            const res = await fetch(`/api/saas-qr/${qr.id}`, { method: "DELETE" });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || "Failed to delete QR code.");
            setSuccessMsg(json.message);
            loadQrData();
        } catch (err) {
            setError(err.message);
        }
    };

    if (!ready) {
        return (
            <div className="container-fluid py-5 text-center">
                <div className="spinner-border text-primary" role="status"></div>
            </div>
        );
    }

    if (!isSuper) {
        return (
            <div className="container-fluid py-5">
                <div className="bg-white rounded-4 shadow-sm p-5 text-center mx-auto" style={{ maxWidth: "560px" }}>
                    <ShieldAlert size={48} className="text-danger mb-3" />
                    <h4 className="fw-bold text-dark">Access Restricted</h4>
                    <p className="text-muted small mb-0">
                        Only Super Admin can access SaaS QR Code Management and encrypted payment QR configuration.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="container-fluid">
            {/* Page Header */}
            <div className="bg-white rounded-4 shadow-sm p-4 mb-4">
                <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center gap-3">
                    <div>
                        <div className="d-flex align-items-center gap-2 mb-1">
                            <QrCode className="text-primary" size={26} />
                            <h1 className="h4 mb-0 fw-bold">SaaS Payment QR Code Management</h1>
                        </div>
                        <p className="text-muted mb-0 small d-flex align-items-center gap-1.5">
                            <Lock size={13} className="text-success" />
                            <span>
                                AES-256-GCM encrypted QR storage. Strictly one active QR code is permitted platform-wide.
                            </span>
                        </p>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2">
                        <button
                            type="button"
                            onClick={openUploadModal}
                            className="btn btn-primary btn-sm d-inline-flex align-items-center gap-1.5 shadow-sm"
                        >
                            <Plus size={15} /> Upload QR Code
                        </button>
                        <button
                            type="button"
                            onClick={loadQrData}
                            className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1"
                        >
                            <RefreshCw size={14} className={loading ? "spin" : ""} /> Refresh
                        </button>
                    </div>
                </div>
            </div>

            {successMsg && (
                <div className="alert alert-success alert-dismissible fade show rounded-3 shadow-sm" role="alert">
                    <div className="d-flex align-items-center gap-2">
                        <CheckCircle2 size={18} />
                        <span>{successMsg}</span>
                    </div>
                    <button type="button" className="btn-close" onClick={() => setSuccessMsg("")}></button>
                </div>
            )}

            {error && (
                <div className="alert alert-danger alert-dismissible fade show rounded-3 shadow-sm" role="alert">
                    <div className="d-flex align-items-center gap-2">
                        <AlertCircle size={18} />
                        <span>{error}</span>
                    </div>
                    <button type="button" className="btn-close" onClick={() => setError("")}></button>
                </div>
            )}

            {/* Currently Active QR Highlight Card */}
            <div className="bg-white rounded-4 shadow-sm p-4 mb-4 border-start border-4 border-success">
                <div className="d-flex align-items-center justify-content-between mb-3">
                    <h5 className="fw-bold mb-0 text-dark d-flex align-items-center gap-2">
                        <CheckCircle2 size={20} className="text-success" /> Currently Active SaaS QR Code
                    </h5>
                    <span className={`badge px-3 py-1.5 rounded-pill ${activeQr ? "bg-success text-white" : "bg-secondary-subtle text-secondary"}`}>
                        {activeQr ? "Active Platform QR" : "None Active"}
                    </span>
                </div>

                {loading ? (
                    <div className="text-muted small py-3">Loading active QR configuration...</div>
                ) : activeQr ? (
                    <div className="row g-4 align-items-center">
                        <div className="col-12 col-sm-auto text-center">
                            <div className="p-2 bg-light rounded-3 border d-inline-block">
                                <img
                                    src={activeQr.image_url}
                                    alt={activeQr.title}
                                    className="rounded-2"
                                    style={{ width: "160px", height: "160px", objectFit: "contain" }}
                                />
                            </div>
                        </div>
                        <div className="col-12 col-sm">
                            <h5 className="fw-bold text-primary mb-1">{activeQr.title}</h5>
                            <div className="row g-2 small text-secondary mb-3">
                                <div className="col-12 col-md-6">
                                    <strong>Payment Account Name:</strong> {activeQr.account_name || "—"}
                                </div>
                                <div className="col-12 col-md-6">
                                    <strong>UPI ID:</strong>{" "}
                                    <span className="font-monospace">{activeQr.upi_id || "—"}</span>
                                </div>
                                <div className="col-12 col-md-6">
                                    <strong>Created At:</strong> {new Date(activeQr.created_at).toLocaleString()}
                                </div>
                                <div className="col-12 col-md-6">
                                    <strong>Last Updated:</strong> {new Date(activeQr.updated_at).toLocaleString()}
                                </div>
                            </div>
                            <div className="d-flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-warning d-inline-flex align-items-center gap-1.5"
                                    onClick={() => handleToggleActivation(activeQr)}
                                >
                                    <Power size={14} /> Deactivate QR
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1.5"
                                    onClick={() => openEditModal(activeQr)}
                                >
                                    <Edit2 size={14} /> Edit Details
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="text-center py-4">
                        <ImageIcon size={40} className="text-muted mb-2" />
                        <p className="text-muted small mb-2">
                            No QR code is currently active. Upload or activate an existing QR code so academies can pay via QR Code.
                        </p>
                        <button type="button" onClick={openUploadModal} className="btn btn-sm btn-primary">
                            <Plus size={14} className="me-1" /> Upload & Activate QR
                        </button>
                    </div>
                )}
            </div>

            {/* Uploaded QR Codes Table */}
            <div className="bg-white rounded-4 shadow-sm overflow-hidden mb-4">
                <div className="px-4 pt-4 pb-2 d-flex justify-content-between align-items-center">
                    <h5 className="fw-bold mb-0">All Uploaded QR Codes</h5>
                    <span className="badge bg-light text-secondary border">{qrCodes.length} Total</span>
                </div>
                <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                        <thead className="table-light text-muted small text-uppercase">
                            <tr>
                                <th className="ps-4">Preview</th>
                                <th>Title / Name</th>
                                <th>Account Name</th>
                                <th>UPI ID</th>
                                <th>Status</th>
                                <th>Created / Updated</th>
                                <th className="text-end pe-4">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan="7" className="text-center py-5 text-muted small">
                                        Loading QR repository...
                                    </td>
                                </tr>
                            ) : qrCodes.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="text-center py-5 text-muted small">
                                        No QR codes uploaded yet. Click &quot;Upload QR Code&quot; to add your first encrypted payment QR.
                                    </td>
                                </tr>
                            ) : (
                                qrCodes.map((qr) => (
                                    <tr key={qr.id}>
                                        <td className="ps-4">
                                            <img
                                                src={qr.image_url}
                                                alt={qr.title}
                                                className="rounded-2 border bg-light"
                                                style={{ width: "52px", height: "52px", objectFit: "contain" }}
                                            />
                                        </td>
                                        <td>
                                            <div className="fw-bold text-dark">{qr.title}</div>
                                            <div className="small text-muted">
                                                {Math.max(1, Math.round(qr.file_size_bytes / 1024))} KB
                                            </div>
                                        </td>
                                        <td className="small">{qr.account_name || "—"}</td>
                                        <td className="small font-monospace">{qr.upi_id || "—"}</td>
                                        <td>
                                            {qr.is_active ? (
                                                <span className="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-2.5 py-1">
                                                    Active
                                                </span>
                                            ) : (
                                                <span className="badge bg-secondary-subtle text-secondary border rounded-pill px-2.5 py-1">
                                                    Inactive
                                                </span>
                                            )}
                                        </td>
                                        <td className="small text-muted">
                                            <div>Created: {new Date(qr.created_at).toLocaleString()}</div>
                                            <div>Updated: {new Date(qr.updated_at).toLocaleString()}</div>
                                        </td>
                                        <td className="text-end pe-4">
                                            <div className="d-inline-flex flex-wrap justify-content-end gap-1.5">
                                                <button
                                                    type="button"
                                                    className={`btn btn-sm ${qr.is_active ? "btn-outline-warning" : "btn-outline-success"}`}
                                                    onClick={() => handleToggleActivation(qr)}
                                                >
                                                    {qr.is_active ? "Deactivate" : "Activate"}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-primary"
                                                    onClick={() => openEditModal(qr)}
                                                    title={qr.is_active ? "Edit metadata" : "Replace / Edit QR"}
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                                {!qr.is_active && (
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-danger"
                                                        onClick={() => handleDelete(qr)}
                                                        title="Delete Inactive QR"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Upload & Activation Audit History */}
            <div className="bg-white rounded-4 shadow-sm overflow-hidden mb-4">
                <div className="px-4 pt-4 pb-2 d-flex justify-content-between align-items-center">
                    <h5 className="fw-bold mb-0 d-flex align-items-center gap-2">
                        <History size={18} className="text-primary" /> Upload & Activation History
                    </h5>
                    <span className="badge bg-light text-secondary border">{history.length} Events</span>
                </div>
                <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0 small">
                        <thead className="table-light text-muted text-uppercase">
                            <tr>
                                <th className="ps-4">Date & Time</th>
                                <th>QR Code</th>
                                <th>Action</th>
                                <th>Actor</th>
                                <th className="pe-4">Details</th>
                            </tr>
                        </thead>
                        <tbody>
                            {history.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="text-center py-4 text-muted">
                                        No QR audit events logged yet.
                                    </td>
                                </tr>
                            ) : (
                                history.map((h) => (
                                    <tr key={h.id}>
                                        <td className="ps-4 text-muted">{new Date(h.created_at).toLocaleString()}</td>
                                        <td className="fw-semibold text-dark">{h.qr_title}</td>
                                        <td>
                                            <span className={`badge rounded-pill text-capitalize ${
                                                h.action === "activated"
                                                    ? "bg-success-subtle text-success"
                                                    : h.action === "deactivated"
                                                    ? "bg-warning-subtle text-warning-emphasis"
                                                    : h.action === "deleted"
                                                    ? "bg-danger-subtle text-danger"
                                                    : "bg-primary-subtle text-primary"
                                            }`}>
                                                {h.action}
                                            </span>
                                        </td>
                                        <td>{h.actor_name}</td>
                                        <td className="pe-4 text-secondary">{h.remarks || "—"}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal: Upload / Edit / Replace QR */}
            {showModal && (
                <div
                    className="modal show d-block"
                    tabIndex="-1"
                    role="dialog"
                    aria-modal="true"
                    style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1055 }}
                >
                    <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
                        <div className="modal-content rounded-4 border-0 shadow-lg">
                            <div className="modal-header border-bottom px-4 pt-4 pb-3">
                                <div>
                                    <h5 className="modal-title fw-bold">
                                        {editingQr
                                            ? editingQr.is_active
                                                ? "Edit Active QR Details"
                                                : "Replace / Edit Inactive QR Code"
                                            : "Upload Encrypted Payment QR Code"}
                                    </h5>
                                    <p className="text-muted small mb-0">
                                        Images are verified for signature integrity and stored using server-side AES-256-GCM encryption.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    className="btn-close"
                                    aria-label="Close modal"
                                    onClick={() => setShowModal(false)}
                                    disabled={saving}
                                ></button>
                            </div>

                            <form onSubmit={handleSubmit} className="d-flex flex-column overflow-hidden flex-grow-1">
                                <div className="modal-body px-4 py-3">
                                    {modalError && (
                                        <div className="alert alert-danger small rounded-3 py-2">{modalError}</div>
                                    )}

                                    <div className="row g-3">
                                        <div className="col-12 col-md-7">
                                            <div className="mb-3">
                                                <label className="form-label fw-semibold small">
                                                    QR Code Title / Name <span className="text-danger">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    className="form-control"
                                                    placeholder="e.g. CST Sports Primary UPI QR"
                                                    value={title}
                                                    onChange={(e) => setTitle(e.target.value)}
                                                    required
                                                />
                                            </div>

                                            <div className="mb-3">
                                                <label className="form-label fw-semibold small">
                                                    Payment Account Name (Optional)
                                                </label>
                                                <input
                                                    type="text"
                                                    className="form-control"
                                                    placeholder="e.g. CST Sports Academy Pvt Ltd"
                                                    value={accountName}
                                                    onChange={(e) => setAccountName(e.target.value)}
                                                />
                                            </div>

                                            <div className="mb-3">
                                                <label className="form-label fw-semibold small">
                                                    UPI ID (Optional)
                                                </label>
                                                <input
                                                    type="text"
                                                    className="form-control font-monospace"
                                                    placeholder="e.g. cstsports@icici"
                                                    value={upiId}
                                                    onChange={(e) => setUpiId(e.target.value)}
                                                />
                                            </div>

                                            {(!editingQr || !editingQr.is_active) && (
                                                <div className="mb-3">
                                                    <label className="form-label fw-semibold small">
                                                        {editingQr ? "Replace QR Image (Optional)" : "QR Code Image"}{" "}
                                                        {!editingQr && <span className="text-danger">*</span>}
                                                    </label>
                                                    <input
                                                        type="file"
                                                        className="form-control"
                                                        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                                                        onChange={handleFileChange}
                                                        required={!editingQr}
                                                    />
                                                    <small className="text-muted">
                                                        Allowed: PNG, JPG, JPEG, WEBP (max 2MB). SVG &amp; scripts blocked.
                                                    </small>
                                                </div>
                                            )}

                                            {editingQr?.is_active && (
                                                <div className="alert alert-info py-2 px-3 small mb-0">
                                                    To replace the QR image of an active QR, upload a new QR code and activate it (this automatically deactivates the old one).
                                                </div>
                                            )}

                                            {!editingQr && (
                                                <div className="form-check form-switch mt-2">
                                                    <input
                                                        id="qr-activate-switch"
                                                        className="form-check-input"
                                                        type="checkbox"
                                                        checked={activateNow}
                                                        onChange={(e) => setActivateNow(e.target.checked)}
                                                    />
                                                    <label className="form-check-label small fw-semibold" htmlFor="qr-activate-switch">
                                                        Activate immediately (auto-deactivates any previous active QR)
                                                    </label>
                                                </div>
                                            )}
                                        </div>

                                        <div className="col-12 col-md-5 d-flex flex-column align-items-center justify-content-center">
                                            <div className="w-100 p-3 bg-light rounded-4 border text-center">
                                                <div className="small fw-semibold text-muted mb-2">QR Preview</div>
                                                {previewUrl ? (
                                                    <img
                                                        src={previewUrl}
                                                        alt="QR Preview"
                                                        className="img-fluid rounded-3 border bg-white p-2"
                                                        style={{ maxHeight: "210px", objectFit: "contain" }}
                                                    />
                                                ) : (
                                                    <div className="py-5 text-muted small d-flex flex-column align-items-center">
                                                        <Upload size={32} className="mb-2 opacity-50" />
                                                        <span>Select image to preview</span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="modal-footer border-top px-4 py-3 d-flex justify-content-end gap-2">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary"
                                        onClick={() => setShowModal(false)}
                                        disabled={saving}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="btn btn-primary d-inline-flex align-items-center gap-2"
                                        disabled={saving}
                                    >
                                        {saving ? (
                                            <>
                                                <span className="spinner-border spinner-border-sm" role="status"></span>
                                                <span>Encrypting &amp; Saving...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Lock size={15} />
                                                <span>{editingQr ? "Save Changes" : "Upload & Encrypt QR"}</span>
                                            </>
                                        )}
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
