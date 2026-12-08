"use client";

import { Star, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useUser } from "../components/UserContext";
import { FormError, RequiredLabel } from "@/app/components/form";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";

const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/pjpeg", "image/png", "image/webp", "image/x-webp"];
const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp"];
const MAX_SIZE = 2 * 1024 * 1024; // 2 MB (same limit as the API)
const MAX_GROUND_IMAGES = 4;

export default function GroundImageForm({ id = null, defaultGroundId = "" }) {
    const router = useRouter();
    const isEdit = Boolean(id);
    const fileInputRef = useRef(null);
    const {user} = useUser();
    const hasSessionUser = Boolean(user);
    const userRole = String(user?.user_type || "")
        .trim()
        .toLowerCase()
        .replace(/[_-]+/g, " ");
    const isSuperAdmin = ["super admin", "superadmin", "admin"].includes(userRole);
    const isBranchAdmin = userRole === "branch admin";
    const userAcademyId = user?.academy_id;
    const userBranchId = user?.branch_id;

    const [grounds, setGrounds] = useState([]);
    const [groundsLoading, setGroundsLoading] = useState(true);
    const [groundId, setGroundId] = useState(defaultGroundId);
    const [isPrimary, setIsPrimary] = useState(false);

    // Add mode: many files. Edit mode: at most one replacement file.
    // Each entry: { file, preview }
    const [selected, setSelected] = useState([]);
    const [currentImage, setCurrentImage] = useState("");

    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const selectedGround = grounds.find((ground) => Number(ground.id) === Number(groundId));
    const existingImageCount = Number(selectedGround?.image_count) || 0;

    const clearError = (field) => {
        if (fieldErrors[field]) {
            setFieldErrors((prev) => {
                const next = { ...prev };
                delete next[field];
                return next;
            });
        }
    };

    const validateAll = () => {
        const errors = {};
        if (!groundId || !grounds.some((ground) => Number(ground.id) === Number(groundId))) {
            errors.ground_id = "Please select a ground available to your account.";
        }
        if (!isEdit && selected.length === 0) {
            errors.ground_images = "Please select at least one image.";
        }
        if (!isEdit && existingImageCount + selected.length > MAX_GROUND_IMAGES) {
            errors.ground_images =
                `A ground can have up to ${MAX_GROUND_IMAGES} images. This ground already has ${existingImageCount}; remove images or select fewer files.`;
        }

        setFieldErrors(errors);

        if (Object.keys(errors).length > 0) {
            const firstKey = Object.keys(errors)[0];
            const el = document.querySelector(`[name="${firstKey}"]`);
            if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
                el.focus();
            }
            return false;
        }
        return true;
    };

    // Grounds for the dropdown
    useEffect(() => {
        if (!hasSessionUser) return;

        const loadGrounds = async () => {
            try {
                const params = new URLSearchParams({ status: "1" });
                if (!isSuperAdmin) {
                    if (isBranchAdmin) {
                        params.set("branch_id", String(userBranchId || 0));
                    } else {
                        params.set("academy_id", String(userAcademyId || 0));
                    }
                }

                const res = await fetch(`/api/ground?${params.toString()}`, {
                    cache: "no-store",
                });
                const json = await res.json();
                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Unable to load grounds");
                }
                setGrounds(json.data || []);
            } catch (err) {
                setError(err.message);
            } finally {
                setGroundsLoading(false);
            }
        };
        loadGrounds();
    }, [hasSessionUser, isSuperAdmin, isBranchAdmin, userAcademyId, userBranchId]);

    // GET SINGLE IMAGE (edit mode)
    useEffect(() => {
        if (!id) return;

        const getImage = async () => {
            try {
                setFetching(true);
                setError("");
                const res = await fetch(`/api/ground-images/${id}`);
                const json = await res.json();

                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Failed to fetch ground image");
                }

                setGroundId(String(json.data.ground_id));
                setIsPrimary(Number(json.data.is_primary) === 1);
                setCurrentImage(normalizeUploadUrl(json.data.ground_image || "", "grounds"));
            } catch (err) {
                setError(err.message);
            } finally {
                setFetching(false);
            }
        };
        getImage();
    }, [id]);

    // Free object URLs when the component unmounts
    const selectedRef = useRef(selected);
    useEffect(() => {
        selectedRef.current = selected;
    }, [selected]);

    useEffect(() => {
        return () => selectedRef.current.forEach((s) => URL.revokeObjectURL(s.preview));
    }, []);

    const handleFiles = (e) => {
        const picked = Array.from(e.target.files || []);
        e.target.value = ""; // allow picking the same file again
        if (picked.length === 0) return;

        for (const f of picked) {
            const extMatch = ALLOWED_EXTS.some((ext) => String(f.name || "").toLowerCase().endsWith(ext));
            const mimeOk = f.type ? ALLOWED_TYPES.includes(f.type.toLowerCase()) : extMatch;
            if (!mimeOk && !extMatch) {
                return setError(`${f.name}: only JPG, PNG and WEBP images are allowed`);
            }
            if (f.size > MAX_SIZE) {
                return setError(`${f.name} exceeds the 2MB limit`);
            }
        }
        const remaining = MAX_GROUND_IMAGES - existingImageCount - selected.length;
        if (!isEdit && picked.length > remaining) {
            setError(
                `A ground can have up to ${MAX_GROUND_IMAGES} images. This ground already has ${existingImageCount + selected.length}; you can select ${Math.max(remaining, 0)} more.`
            );
            return;
        }
        setError("");
        clearError("ground_images");

        const entries = picked.map((file) => ({ file, preview: URL.createObjectURL(file) }));

        if (isEdit) {
            selected.forEach((s) => URL.revokeObjectURL(s.preview));
            setSelected([entries[0]]);
            entries.slice(1).forEach((s) => URL.revokeObjectURL(s.preview));
        } else {
            setSelected((prev) => [...prev, ...entries]);
        }
    };

    const removeSelected = (index) => {
        setSelected((prev) => {
            URL.revokeObjectURL(prev[index].preview);
            return prev.filter((_, i) => i !== index);
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!validateAll()) {
            return;
        }

        try {
            setLoading(true);
            setError("");

            const fd = new FormData();
            fd.append("ground_id", groundId);

            if (isEdit) {
                fd.append("is_primary", isPrimary ? "1" : "0");
                if (selected[0]) fd.append("ground_image", selected[0].file);
            } else {
                selected.forEach((s) => fd.append("ground_images", s.file));
            }

            // Do NOT set Content-Type; the browser adds the multipart boundary.
            const res = await fetch(isEdit ? `/api/ground-images/${id}` : "/api/ground-images", {
                method: isEdit ? "PUT" : "POST",
                body: fd,
            });
            const data = await res.json();

            if (!res.ok || !data.success) {
                if (data.errors) {
                    setFieldErrors(data.errors);
                    const firstKey = Object.keys(data.errors)[0];
                    const el = document.querySelector(`[name="${firstKey}"]`);
                    if (el) {
                        el.scrollIntoView({ behavior: "smooth", block: "center" });
                        el.focus();
                    }
                }
                throw new Error(data.message || "Something went wrong");
            }

            alert(isEdit ? "Ground image updated successfully" : "Ground images uploaded successfully");

            router.push("/next_panel/ground-images");
            router.refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    if (fetching || groundsLoading) {
        return <div className="text-center py-5">Loading...</div>;
    }

    return (
        <div className="card shadow-sm">
            <div className="card-header">
                <h5 className="mb-0">{isEdit ? "Edit Ground Image" : "Upload Ground Images"}</h5>
            </div>

            <div className="card-body">
                {error && <div className="alert alert-danger">{error}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="mb-3">
                        <label className="form-label">Ground <RequiredLabel /></label>
                        <select
                            name="ground_id"
                            className={`form-select ${fieldErrors.ground_id ? "is-invalid border-danger" : ""}`}
                            value={groundId}
                            onChange={(e) => {
                                clearError("ground_id");
                                setGroundId(e.target.value);
                            }}
                        >
                            <option value="">Select ground</option>
                            {grounds.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.ground_name} ({g.ground_code}){g.academy_name ? ` - ${g.academy_name}` : ""}
                                </option>
                            ))}
                        </select>
                        <FormError error={fieldErrors.ground_id} />
                    </div>

                    {/* Current image (edit mode) */}
                    {isEdit && currentImage && (
                        <div className="mb-3">
                            <label className="form-label d-block">Current Image</label>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={currentImage}
                                alt="Current ground"
                                className="rounded border"
                                style={{ maxHeight: "200px", maxWidth: "100%", objectFit: "cover" }}
                            />
                        </div>
                    )}

                    <div className="mb-3">
                        <label className="form-label">
                            {isEdit ? "Replace Image" : <>Images <RequiredLabel /></>}
                        </label>
                        <input
                            ref={fileInputRef}
                            name="ground_images"
                            type="file"
                            className={`form-control ${fieldErrors.ground_images ? "is-invalid border-danger" : ""}`}
                            accept="image/jpeg,image/png,image/webp"
                            multiple={!isEdit}
                            onChange={handleFiles}
                        />
                        <FormError error={fieldErrors.ground_images} />
                        <div className="form-text">
                            JPG, PNG or WEBP, up to 2 MB each.
                            {!isEdit && groundId && ` ${existingImageCount} of ${MAX_GROUND_IMAGES} images already uploaded.`}
                        </div>
                    </div>

                    {/* Previews */}
                    {selected.length > 0 && (
                        <div className="d-flex flex-wrap gap-3 mb-3">
                            {selected.map((s, i) => (
                                <div key={s.preview} className="position-relative">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={s.preview}
                                        alt={s.file.name}
                                        className="rounded border"
                                        style={{ width: "130px", height: "100px", objectFit: "cover" }}
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-danger position-absolute top-0 end-0 p-0 d-flex align-items-center justify-content-center"
                                        style={{ width: "22px", height: "22px", transform: "translate(40%, -40%)" }}
                                        onClick={() => removeSelected(i)}
                                        aria-label="Remove image"
                                    >
                                        <X size={14} />
                                    </button>
                                    {!isEdit && i === 0 && (
                                        <span className="badge bg-warning text-dark position-absolute bottom-0 start-0 m-1">
                                            <Star size={11} className="me-1" />First
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {!isEdit && (
                        <div className="form-text mb-3">
                            If this ground has no primary image yet, the first image becomes primary.
                        </div>
                    )}

                    {/* Primary toggle (edit mode) */}
                    {isEdit && (
                        <div className="form-check mb-3">
                            <input
                                id="is_primary"
                                type="checkbox"
                                className="form-check-input"
                                checked={isPrimary}
                                onChange={(e) => setIsPrimary(e.target.checked)}
                            />
                            <label htmlFor="is_primary" className="form-check-label">
                                Set as primary image
                            </label>
                        </div>
                    )}

                    <div className="d-flex gap-2">
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading ? "Saving..." : isEdit ? "Update Image" : "Upload Images"}
                        </button>
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => router.push("/next_panel/ground-images")}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
