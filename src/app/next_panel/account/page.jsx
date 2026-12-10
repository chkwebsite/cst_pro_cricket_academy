"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
    AlertCircle,
    BadgeCheck,
    Building2,
    Calendar,
    CheckCircle2,
    Edit3,
    KeyRound,
    Layers,
    LogOut,
    Mail,
    MapPin,
    Phone,
    ShieldCheck,
    User,
    Users,
} from "lucide-react";
import { useUser } from "../components/UserContext";

function InfoTile({ icon: Icon, label, value }) {
    return (
        <div className="col-12 col-sm-6 col-lg-4">
            <div className="p-3 rounded-3 border bg-light-subtle h-100">
                <div className="d-flex align-items-center gap-2 text-muted small fw-semibold mb-1">
                    <Icon size={14} style={{ color: "#00A88F" }} />
                    <span>{label}</span>
                </div>
                <div className="fw-bold text-dark text-break">{value || "—"}</div>
            </div>
        </div>
    );
}

export default function AccountPage() {
    const router = useRouter();
    const { session, login, logout } = useUser();
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [banner, setBanner] = useState(null);

    // Edit Profile Modal State
    const [editOpen, setEditOpen] = useState(false);
    const [editSaving, setEditSaving] = useState(false);
    const [editError, setEditError] = useState("");
    const [form, setForm] = useState({
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        father_name: "",
        gender: "",
        address: "",
        city: "",
        state: "",
        pin_code: "",
    });
    const [avatarFile, setAvatarFile] = useState(null);

    // Change Password Modal State
    const [pwdOpen, setPwdOpen] = useState(false);
    const [pwdSaving, setPwdSaving] = useState(false);
    const [pwdError, setPwdError] = useState("");
    const [pwdForm, setPwdForm] = useState({
        current_password: "",
        new_password: "",
        confirm_password: "",
    });

    const loadProfile = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await fetch("/api/account");
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to load account profile.");
            }
            setProfile(json.data);
        } catch (err) {
            setError(err.message || "Unable to fetch account details.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadProfile();
    }, [loadProfile]);

    const openEditModal = () => {
        if (!profile) return;
        setEditError("");
        setAvatarFile(null);
        setForm({
            first_name: profile.first_name || "",
            last_name: profile.last_name || "",
            email: profile.email || "",
            phone: profile.phone || "",
            father_name: profile.father_name || "",
            gender: profile.gender || "",
            address: profile.address || "",
            city: profile.city || "",
            state: profile.state || "",
            pin_code: profile.pin_code || "",
        });
        setEditOpen(true);
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        setEditError("");
        setEditSaving(true);
        try {
            const fd = new FormData();
            Object.entries(form).forEach(([k, v]) => fd.append(k, v ?? ""));
            if (avatarFile) fd.append("profile_image", avatarFile);

            const res = await fetch("/api/account", { method: "PUT", body: fd });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to update profile.");
            }
            setProfile(json.data);
            if (session && json.data) {
                login({
                    ...session,
                    user: {
                        ...(session.user || {}),
                        first_name: json.data.first_name,
                        last_name: json.data.last_name,
                        email: json.data.email,
                        phone: json.data.phone,
                        profile_image: json.data.profile_image,
                    },
                });
            }
            setEditOpen(false);
            setBanner({ type: "success", message: "Profile updated successfully." });
        } catch (err) {
            setEditError(err.message || "Profile update failed.");
        } finally {
            setEditSaving(false);
        }
    };

    const handleChangePassword = async (e) => {
        e.preventDefault();
        setPwdError("");
        if (pwdForm.new_password.length < 6) {
            setPwdError("New password must be at least 6 characters.");
            return;
        }
        if (pwdForm.new_password !== pwdForm.confirm_password) {
            setPwdError("New password and confirm password do not match.");
            return;
        }
        setPwdSaving(true);
        try {
            const res = await fetch("/api/account", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(pwdForm),
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to change password.");
            }
            setPwdOpen(false);
            setPwdForm({ current_password: "", new_password: "", confirm_password: "" });
            setBanner({ type: "success", message: "Password updated cleanly." });
        } catch (err) {
            setPwdError(err.message || "Password change failed.");
        } finally {
            setPwdSaving(false);
        }
    };

    const handleLogout = async () => {
        await logout("/login");
        router.push("/login");
    };

    if (loading) {
        return (
            <div className="container-fluid py-5 text-center">
                <div className="spinner-border text-primary spinner-border-sm me-2" />
                <span className="text-muted">Loading your account...</span>
            </div>
        );
    }

    if (error && !profile) {
        return (
            <div className="container-fluid py-4 px-4">
                <div className="alert alert-danger rounded-4 d-flex align-items-center gap-2">
                    <AlertCircle size={18} />
                    <span>{error}</span>
                </div>
            </div>
        );
    }

    const fullAddress = [profile?.address, profile?.city, profile?.state, profile?.pin_code]
        .filter(Boolean)
        .join(", ");

    return (
        <div className="container-fluid py-3 px-3 px-md-4">
            {banner && (
                <div className={`alert ${banner.type === "error" ? "alert-danger" : "alert-success"} rounded-4 d-flex align-items-center justify-content-between mb-3`}>
                    <div className="d-flex align-items-center gap-2">
                        {banner.type === "error" ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
                        <span>{banner.message}</span>
                    </div>
                    <button type="button" className="btn-close" onClick={() => setBanner(null)} aria-label="Dismiss" />
                </div>
            )}

            {/* Account Hero Card */}
            <div
                className="rounded-4 p-4 mb-4 text-white shadow-sm"
                style={{ background: "linear-gradient(135deg, #071E26 0%, #063D43 60%, #00A88F 100%)" }}
            >
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                    <div className="d-flex align-items-center gap-3">
                        {profile?.profile_image ? (
                            <img
                                src={profile.profile_image}
                                alt={profile.full_name}
                                className="rounded-circle object-fit-cover border border-2 border-white shadow-sm"
                                style={{ width: "74px", height: "74px" }}
                            />
                        ) : (
                            <div
                                className="rounded-circle d-flex align-items-center justify-content-center bg-white fw-bold fs-2 shadow-sm"
                                style={{ width: "74px", height: "74px", color: "#071E26" }}
                            >
                                {(profile?.first_name || "U")[0]?.toUpperCase()}
                            </div>
                        )}
                        <div>
                            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                <span className="badge rounded-pill px-3 py-1 fw-semibold" style={{ backgroundColor: "rgba(255,255,255,0.18)" }}>
                                    {profile?.role_name || "User"}
                                </span>
                                {profile?.appointment_no && (
                                    <span className="badge rounded-pill px-3 py-1 fw-semibold" style={{ backgroundColor: "#00A88F", color: "#fff" }}>
                                        ID: {profile.appointment_no}
                                    </span>
                                )}
                            </div>
                            <h3 className="fw-bold mb-1">{profile?.full_name}</h3>
                            <p className="mb-0 small opacity-75">
                                {profile?.academy_name || "CST Sports"}
                                {profile?.branch_name ? ` • ${profile.branch_name}` : ""}
                            </p>
                        </div>
                    </div>

                    <div className="d-flex flex-wrap gap-2">
                        <button
                            type="button"
                            className="btn btn-light btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-2"
                            onClick={openEditModal}
                        >
                            <Edit3 size={14} /> Edit Profile
                        </button>
                        <button
                            type="button"
                            className="btn btn-outline-light btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-2"
                            onClick={() => {
                                setPwdError("");
                                setPwdOpen(true);
                            }}
                        >
                            <KeyRound size={14} /> Change Password
                        </button>
                        <button
                            type="button"
                            className="btn btn-sm rounded-pill px-3 fw-semibold text-white d-inline-flex align-items-center gap-2"
                            style={{ backgroundColor: "#E51E3A" }}
                            onClick={handleLogout}
                        >
                            <LogOut size={14} /> Logout
                        </button>
                    </div>
                </div>
            </div>

            {/* Personal & Contact Info */}
            <div className="card border-0 shadow-sm rounded-4 mb-4 bg-white">
                <div className="card-header bg-white border-bottom py-3 px-4">
                    <h5 className="fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: "#071E26" }}>
                        <User size={18} style={{ color: "#00A88F" }} /> Profile Information
                    </h5>
                </div>
                <div className="card-body p-4">
                    <div className="row g-3">
                        <InfoTile icon={Mail} label="Email Address" value={profile?.email} />
                        <InfoTile icon={Phone} label="Phone Number" value={profile?.phone} />
                        <InfoTile icon={BadgeCheck} label="Role / ID" value={`${profile?.role_name || "User"}${profile?.appointment_no ? ` (${profile.appointment_no})` : ""}`} />
                        <InfoTile icon={Users} label="Age Group / DOB" value={profile?.age_group} />
                        <InfoTile icon={User} label="Gender" value={profile?.gender} />
                        <InfoTile icon={Users} label="Father / Guardian / Emergency" value={profile?.father_name} />
                        <InfoTile icon={ShieldCheck} label="ID / Aadhaar (Masked)" value={profile?.masked_aadhaar} />
                        <InfoTile icon={Building2} label="Academy & Branch" value={[profile?.academy_name, profile?.branch_name].filter(Boolean).join(" • ")} />
                        {profile?.speciality && (
                            <InfoTile icon={BadgeCheck} label="Specialization / Role Focus" value={profile.speciality} />
                        )}
                        {profile?.qualification && (
                            <InfoTile icon={BadgeCheck} label="Qualification" value={profile.qualification} />
                        )}
                        <InfoTile icon={Calendar} label="Joining Date" value={profile?.date_of_joining ? String(profile.date_of_joining).slice(0, 10) : null} />
                        <InfoTile icon={MapPin} label="Address" value={fullAddress} />
                    </div>
                </div>
            </div>

            {/* Assigned Coach Batches */}
            {Array.isArray(profile?.assigned_batches) && profile.assigned_batches.length > 0 && (
                <div className="card border-0 shadow-sm rounded-4 mb-4 bg-white">
                    <div className="card-header bg-white border-bottom py-3 px-4">
                        <h5 className="fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: "#071E26" }}>
                            <Layers size={18} style={{ color: "#00A88F" }} /> Assigned Coaching Batches ({profile.assigned_batches.length})
                        </h5>
                    </div>
                    <div className="card-body p-4">
                        <div className="row g-3">
                            {profile.assigned_batches.map((ab) => (
                                <div key={`${ab.batch_coach_id}_${ab.batch_id}`} className="col-12 col-md-6">
                                    <div className="p-3 rounded-3 border bg-light-subtle d-flex justify-content-between align-items-start gap-2">
                                        <div>
                                            <div className="fw-bold text-dark">
                                                {ab.batch_name || "Assigned Batch"} {ab.batch_code ? `(${ab.batch_code})` : ""}
                                            </div>
                                            <div className="small text-muted mt-1">
                                                {ab.program_name || "Coaching"} {ab.coach_role ? `• Role: ${ab.coach_role}` : ""}
                                                {ab.branch_name ? ` • ${ab.branch_name}` : ""}
                                            </div>
                                            {(ab.start_time || ab.end_time) && (
                                                <div className="small text-muted">
                                                    Timing: {String(ab.start_time || "").slice(0, 5)} – {String(ab.end_time || "").slice(0, 5)}
                                                    {ab.training_days ? ` • ${ab.training_days}` : ""}
                                                </div>
                                            )}
                                        </div>
                                        <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle">
                                            {Number(ab.status) === 1 ? "Active" : "Inactive"}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Enrolled Batches & Programs */}
            {Array.isArray(profile?.enrolled_programs) && profile.enrolled_programs.length > 0 && (
                <div className="card border-0 shadow-sm rounded-4 bg-white">
                    <div className="card-header bg-white border-bottom py-3 px-4">
                        <h5 className="fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: "#071E26" }}>
                            <Layers size={18} style={{ color: "#00A88F" }} /> Academy Programs &amp; Batches ({profile.enrolled_programs.length})
                        </h5>
                    </div>
                    <div className="card-body p-4">
                        <div className="row g-3">
                            {profile.enrolled_programs.map((ep) => (
                                <div key={`${ep.user_program_id}_${ep.batch_id || "none"}`} className="col-12 col-md-6">
                                    <div className="p-3 rounded-3 border bg-light-subtle d-flex justify-content-between align-items-start gap-2">
                                        <div>
                                            <div className="fw-bold text-dark">{ep.program_name || "Coaching Program"}</div>
                                            <div className="small text-muted mt-1">
                                                {ep.batch_name ? `Batch: ${ep.batch_name}` : "No batch assigned"}
                                                {ep.branch_name ? ` • ${ep.branch_name}` : ""}
                                            </div>
                                            {(ep.start_time || ep.end_time) && (
                                                <div className="small text-muted">
                                                    Timing: {String(ep.start_time || "").slice(0, 5)} – {String(ep.end_time || "").slice(0, 5)}
                                                </div>
                                            )}
                                        </div>
                                        <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle">
                                            {Number(ep.status) === 1 ? "Active" : "Completed"}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Profile Modal */}
            {editOpen && (
                <div className="modal fade show d-block" style={{ backgroundColor: "rgba(7,30,38,0.55)" }} role="dialog">
                    <div className="modal-dialog modal-lg modal-dialog-scrollable modal-dialog-centered">
                        <form className="modal-content border-0 rounded-4 shadow" onSubmit={handleSaveProfile}>
                            <div className="modal-header text-white border-0" style={{ background: "linear-gradient(135deg, #071E26, #063D43)" }}>
                                <h5 className="modal-title fw-bold mb-0">Edit Account Profile</h5>
                                <button type="button" className="btn-close btn-close-white" onClick={() => setEditOpen(false)} aria-label="Close" />
                            </div>
                            <div className="modal-body p-4">
                                {editError && (
                                    <div className="alert alert-danger py-2 px-3 small mb-3">{editError}</div>
                                )}
                                <div className="row g-3">
                                    <div className="col-md-6">
                                        <label className="form-label small fw-semibold">First Name *</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            value={form.first_name}
                                            onChange={(e) => setForm((p) => ({ ...p, first_name: e.target.value }))}
                                            required
                                        />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label small fw-semibold">Last Name</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            value={form.last_name}
                                            onChange={(e) => setForm((p) => ({ ...p, last_name: e.target.value }))}
                                        />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label small fw-semibold">Email *</label>
                                        <input
                                            type="email"
                                            className="form-control"
                                            value={form.email}
                                            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                                            required
                                        />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label small fw-semibold">Phone Number *</label>
                                        <input
                                            type="tel"
                                            className="form-control"
                                            value={form.phone}
                                            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                                            required
                                        />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label small fw-semibold">Father / Guardian Name</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            value={form.father_name}
                                            onChange={(e) => setForm((p) => ({ ...p, father_name: e.target.value }))}
                                        />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label small fw-semibold">Gender</label>
                                        <select
                                            className="form-select"
                                            value={form.gender}
                                            onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))}
                                        >
                                            <option value="">Select Gender</option>
                                            <option value="Male">Male</option>
                                            <option value="Female">Female</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>
                                    <div className="col-12">
                                        <label className="form-label small fw-semibold">Address</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            value={form.address}
                                            onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                                        />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label small fw-semibold">City</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            value={form.city}
                                            onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                                        />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label small fw-semibold">State</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            value={form.state}
                                            onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
                                        />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label small fw-semibold">PIN Code</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            value={form.pin_code}
                                            onChange={(e) => setForm((p) => ({ ...p, pin_code: e.target.value }))}
                                        />
                                    </div>
                                    <div className="col-12">
                                        <label className="form-label small fw-semibold">Update Profile Photo (Optional, max 2 MB)</label>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="form-control"
                                            onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                                        />
                                    </div>
                                </div>
                            </div>
                            <div className="modal-footer border-0 pt-0">
                                <button type="button" className="btn btn-light btn-sm rounded-pill px-3" onClick={() => setEditOpen(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-sm text-white rounded-pill px-4 fw-semibold" style={{ backgroundColor: "#00A88F" }} disabled={editSaving}>
                                    {editSaving ? "Saving..." : "Save Changes"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Change Password Modal */}
            {pwdOpen && (
                <div className="modal fade show d-block" style={{ backgroundColor: "rgba(7,30,38,0.55)" }} role="dialog">
                    <div className="modal-dialog modal-dialog-centered">
                        <form className="modal-content border-0 rounded-4 shadow" onSubmit={handleChangePassword}>
                            <div className="modal-header text-white border-0" style={{ background: "linear-gradient(135deg, #071E26, #063D43)" }}>
                                <h5 className="modal-title fw-bold mb-0">Change Password</h5>
                                <button type="button" className="btn-close btn-close-white" onClick={() => setPwdOpen(false)} aria-label="Close" />
                            </div>
                            <div className="modal-body p-4">
                                {pwdError && (
                                    <div className="alert alert-danger py-2 px-3 small mb-3">{pwdError}</div>
                                )}
                                <div className="mb-3">
                                    <label className="form-label small fw-semibold">Current Password *</label>
                                    <input
                                        type="password"
                                        className="form-control"
                                        value={pwdForm.current_password}
                                        onChange={(e) => setPwdForm((p) => ({ ...p, current_password: e.target.value }))}
                                        required
                                    />
                                </div>
                                <div className="mb-3">
                                    <label className="form-label small fw-semibold">New Password (min 6 chars) *</label>
                                    <input
                                        type="password"
                                        className="form-control"
                                        value={pwdForm.new_password}
                                        onChange={(e) => setPwdForm((p) => ({ ...p, new_password: e.target.value }))}
                                        minLength={6}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="form-label small fw-semibold">Confirm New Password *</label>
                                    <input
                                        type="password"
                                        className="form-control"
                                        value={pwdForm.confirm_password}
                                        onChange={(e) => setPwdForm((p) => ({ ...p, confirm_password: e.target.value }))}
                                        minLength={6}
                                        required
                                    />
                                </div>
                            </div>
                            <div className="modal-footer border-0 pt-0">
                                <button type="button" className="btn btn-light btn-sm rounded-pill px-3" onClick={() => setPwdOpen(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-sm text-white rounded-pill px-4 fw-semibold" style={{ backgroundColor: "#00A88F" }} disabled={pwdSaving}>
                                    {pwdSaving ? "Updating..." : "Update Password"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
