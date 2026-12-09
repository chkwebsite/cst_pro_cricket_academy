"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    Clock,
    Calendar,
    Users,
    Layers,
    Save,
    ArrowLeft,
    CheckCircle2,
    AlertCircle,
    Sparkles,
    Image as ImageIcon,
    Upload,
    X,
} from "lucide-react";
import { FormError } from "@/app/components/form";
import { useUser } from "../components/UserContext";

const ALL_DAYS = [
    { key: "Monday", label: "Mon" },
    { key: "Tuesday", label: "Tue" },
    { key: "Wednesday", label: "Wed" },
    { key: "Thursday", label: "Thu" },
    { key: "Friday", label: "Fri" },
    { key: "Saturday", label: "Sat" },
    { key: "Sunday", label: "Sun" },
];

export default function BatchForm({ id = null, initialData = null }) {
    const router = useRouter();
    const isEdit = Boolean(id);
    const { user } = useUser() || {};
    const roleStr = String(user?.role || user?.role_name || user?.user_type || "").toLowerCase();
    const isSuper = Boolean(
        user?.isSuperAdmin ||
        roleStr === "super_admin" ||
        roleStr === "super admin" ||
        roleStr === "superadmin" ||
        user?.role === "SUPER_ADMIN" ||
        user?.user_type === "1" ||
        user?.role_id === 1
    );
    const userAcademyId = user?.academy_id ? String(user.academy_id) : "";

    // Form states
    const [academyId, setAcademyId] = useState(initialData?.academy_id || (!isSuper && userAcademyId ? userAcademyId : ""));
    const [branchId, setBranchId] = useState(initialData?.branch_id || "");
    const [programId, setProgramId] = useState(initialData?.program_id || "");
    const [ageGroupId, setAgeGroupId] = useState(initialData?.age_group_id || "");
    const [batchName, setBatchName] = useState(initialData?.batch_name || "");
    const [batchCode, setBatchCode] = useState(initialData?.batch_code || "");
    const [startTime, setStartTime] = useState(
        initialData?.start_time ? String(initialData.start_time).slice(0, 5) : "06:00"
    );
    const [endTime, setEndTime] = useState(
        initialData?.end_time ? String(initialData.end_time).slice(0, 5) : "08:00"
    );
    const [selectedDays, setSelectedDays] = useState(
        initialData?.training_days
            ? (Array.isArray(initialData.training_days)
                  ? initialData.training_days
                  : String(initialData.training_days).split(","))
            : ["Monday", "Wednesday", "Friday"]
    );
    const [maxPlayers, setMaxPlayers] = useState(initialData?.max_players || 25);
    const [startDate, setStartDate] = useState(
        initialData?.start_date ? String(initialData.start_date).slice(0, 10) : ""
    );
    const [endDate, setEndDate] = useState(
        initialData?.end_date ? String(initialData.end_date).slice(0, 10) : ""
    );
    const [status, setStatus] = useState(initialData?.status !== undefined ? Number(initialData.status) : 1);
    const [remarks, setRemarks] = useState(initialData?.remarks || "");
    const fileInputRef = useRef(null);
    const [imageFile, setImageFile] = useState(null);
    const [existingImageUrl, setExistingImageUrl] = useState(initialData?.branch_image || null);
    const [removeImage, setRemoveImage] = useState(false);
    const [pickedPreview, setPickedPreview] = useState(undefined);
    const imagePreview = pickedPreview === undefined ? (existingImageUrl || null) : pickedPreview;

    useEffect(() => {
        return () => {
            if (pickedPreview && pickedPreview.startsWith("blob:")) {
                URL.revokeObjectURL(pickedPreview);
            }
        };
    }, [pickedPreview]);

    // Dropdown lists
    const [academies, setAcademies] = useState([]);
    const [branches, setBranches] = useState([]);
    const [programs, setPrograms] = useState([]);
    const [ageGroups, setAgeGroups] = useState([]);

    // Auto-select academy for Academy Admin
    useEffect(() => {
        if (!isEdit && !academyId && !isSuper && userAcademyId) {
            setAcademyId(userAcademyId);
        }
    }, [isEdit, isSuper, userAcademyId, academyId]);

    // UI state
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(isEdit && !initialData);
    const [error, setError] = useState(null);
    const [fieldErrors, setFieldErrors] = useState({});
    const [successMsg, setSuccessMsg] = useState(null);

    const clearError = (field) => {
        if (fieldErrors[field]) {
            setFieldErrors((prev) => {
                const next = { ...prev };
                delete next[field];
                return next;
            });
        }
    };

    const handleBlur = (field) => () => {
        let err = null;
        if (field === "academy_id" && !academyId) err = "Please select an academy.";
        if (field === "branch_id" && !branchId) err = "Please select a branch.";
        if (field === "program_id" && !programId) err = "Please select a program.";
        if (field === "age_group_id" && !ageGroupId) err = "Please select an age group.";
        if (field === "batch_name" && !batchName.trim()) err = "Please enter a batch name.";
        if (field === "batch_code" && !batchCode.trim()) err = "Please enter a batch code.";
        if (field === "start_time" && !startTime) err = "Start time is required.";
        if (field === "end_time" && !endTime) err = "End time is required.";
        if (field === "max_players" && Number(maxPlayers) < 1) err = "Max players must be at least 1.";
        if (err) setFieldErrors((prev) => ({ ...prev, [field]: err }));
    };

    const validateAll = () => {
        const errs = {};
        if (!academyId) errs.academy_id = "Please select an academy.";
        if (!branchId) errs.branch_id = "Please select a branch.";
        if (!programId) errs.program_id = "Please select a program.";
        if (!ageGroupId) errs.age_group_id = "Please select an age group.";
        if (!batchName.trim()) errs.batch_name = "Please enter a batch name.";
        if (!batchCode.trim()) errs.batch_code = "Please enter a batch code.";
        if (!startTime) errs.start_time = "Start time is required.";
        if (!endTime) errs.end_time = "End time is required.";
        if (startTime && endTime && startTime >= endTime) errs.end_time = "End time must be after start time.";
        if (selectedDays.length === 0) errs.training_days = "Please select at least one training day.";
        if (Number(maxPlayers) < 1) errs.max_players = "Max players must be at least 1.";
        if (startDate && endDate && endDate < startDate) {
            errs.end_date = "End date cannot be earlier than start date.";
        }

        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) {
            const firstKey = Object.keys(errs)[0];
            const el = document.querySelector(`[name="${firstKey}"], #${firstKey}`);
            if (el) {
                el.focus();
                el.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            return false;
        }
        return true;
    };

    // 1. Fetch lookup options
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const [acadRes, progRes, ageRes] = await Promise.all([
                    fetch("/api/academies"),
                    fetch("/api/programs"),
                    fetch("/api/age-groups?status=1"),
                ]);

                const [acadJson, progJson, ageJson] = await Promise.all([
                    acadRes.json(),
                    progRes.json(),
                    ageRes.json(),
                ]);

                if (!cancelled) {
                    if (acadRes.ok && acadJson.success) setAcademies(acadJson.data || []);
                    if (progRes.ok && progJson.success) setPrograms(progJson.data || []);
                    if (ageRes.ok && ageJson.success) setAgeGroups(ageJson.data || []);
                }
            } catch (err) {
                console.error("Lookup fetch error:", err);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    // 2. Fetch branches when academy is selected
    useEffect(() => {
        if (!academyId) {
            setBranches([]);
            return;
        }

        let cancelled = false;
        (async () => {
            try {
                const res = await fetch(`/api/branch?academy_id=${academyId}`);
                const json = await res.json();
                if (!cancelled && res.ok && json.success) {
                    setBranches(json.data || []);
                }
            } catch {
                if (!cancelled) setBranches([]);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [academyId]);

    // 3. Fetch initial data if editing and not provided
    useEffect(() => {
        if (!isEdit || initialData) return;

        let cancelled = false;
        (async () => {
            setFetching(true);
            try {
                const res = await fetch(`/api/batches/${id}`);
                const json = await res.json();
                if (!cancelled && res.ok && json.success && json.data) {
                    const d = json.data;
                    setAcademyId(d.academy_id || "");
                    setBranchId(d.branch_id || "");
                    setProgramId(d.program_id || "");
                    setAgeGroupId(d.age_group_id || "");
                    setBatchName(d.batch_name || "");
                    setBatchCode(d.batch_code || "");
                    setStartTime(d.start_time ? String(d.start_time).slice(0, 5) : "06:00");
                    setEndTime(d.end_time ? String(d.end_time).slice(0, 5) : "08:00");
                    setSelectedDays(
                        d.training_days
                            ? (Array.isArray(d.training_days)
                                  ? d.training_days
                                  : String(d.training_days).split(","))
                            : []
                    );
                    setMaxPlayers(d.max_players || 25);
                    setStartDate(d.start_date ? String(d.start_date).slice(0, 10) : "");
                    setEndDate(d.end_date ? String(d.end_date).slice(0, 10) : "");
                    setStatus(d.status !== undefined ? Number(d.status) : 1);
                    setRemarks(d.remarks || "");
                    setExistingImageUrl(d.branch_image || null);
                    setRemoveImage(false);
                    setImageFile(null);
                    setPickedPreview(undefined);
                }
            } catch (err) {
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setFetching(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [id, isEdit, initialData]);

    // Filter programs applicable to selected academy and branch
    const filteredPrograms = useMemo(() => {
        if (!academyId) return programs;
        return programs.filter(
            (p) =>
                Number(p.academy_id) === Number(academyId) &&
                (!p.branch_id || !branchId || Number(p.branch_id) === Number(branchId))
        );
    }, [programs, academyId, branchId]);

    // Auto-generate batch code
    const handleGenerateCode = () => {
        const branchObj = branches.find((b) => Number(b.id) === Number(branchId));
        const progObj = programs.find((p) => Number(p.id) === Number(programId));
        const ageObj = ageGroups.find((a) => Number(a.id) === Number(ageGroupId));

        const branchCode = branchObj?.branch_code || "BR";
        const progCode = (progObj?.program_name || "PROG").replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase();
        const ageCode = (ageObj?.age_group || "ALL").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
        const timeSlot = startTime.replace(":", "") || "SLOT";

        const code = `BAT-${branchCode}-${progCode}-${ageCode}-${timeSlot}`.toUpperCase();
        setBatchCode(code);
    };

    // Toggle training day
    const toggleDay = (dayKey) => {
        setSelectedDays((prev) => {
            if (prev.includes(dayKey)) {
                return prev.filter((d) => d !== dayKey);
            } else {
                return [...prev, dayKey];
            }
        });
    };

    const handleSelectAllDays = () => setSelectedDays(ALL_DAYS.map((d) => d.key));
    const handleSelectWeekdays = () => setSelectedDays(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
    const handleSelectWeekends = () => setSelectedDays(["Saturday", "Sunday"]);

    const handleImagePick = (event) => {
        const file = event.target.files?.[0] || null;
        if (!file) {
            setImageFile(null);
            setPickedPreview(undefined);
            return;
        }

        const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
        if (file.type && !allowedTypes.includes(file.type.toLowerCase())) {
            setFieldErrors((prev) => ({
                ...prev,
                branch_image: "Only JPG, JPEG, PNG, WEBP or GIF images are allowed.",
            }));
            event.target.value = "";
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            setFieldErrors((prev) => ({
                ...prev,
                branch_image: "Image size must be less than 2MB.",
            }));
            event.target.value = "";
            return;
        }

        clearError("branch_image");
        setImageFile(file);
        setRemoveImage(false);
        setPickedPreview(URL.createObjectURL(file));
    };

    const handleRemoveImage = () => {
        setImageFile(null);
        setRemoveImage(true);
        setPickedPreview(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    // Form submit
    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSuccessMsg(null);

        if (!validateAll()) {
            return;
        }

        setLoading(true);
        try {
            const formData = new FormData();
            formData.append("academy_id", String(Number(academyId)));
            formData.append("branch_id", String(Number(branchId)));
            formData.append("program_id", String(Number(programId)));
            formData.append("age_group_id", String(Number(ageGroupId)));
            formData.append("batch_name", batchName.trim());
            formData.append("batch_code", batchCode.trim());
            formData.append("start_time", startTime.length === 5 ? `${startTime}:00` : startTime);
            formData.append("end_time", endTime.length === 5 ? `${endTime}:00` : endTime);
            formData.append("training_days", selectedDays.join(","));
            formData.append("max_players", String(Number(maxPlayers)));
            formData.append("start_date", startDate || "");
            formData.append("end_date", endDate || "");
            formData.append("status", String(Number(status)));
            formData.append("remarks", remarks.trim());

            if (isEdit) {
                formData.append("id", String(id));
            }
            if (imageFile) {
                formData.append("branch_image", imageFile);
            } else if (removeImage) {
                formData.append("remove_branch_image", "1");
                formData.append("branch_image", "");
            }

            const url = isEdit ? `/api/batches/${id}` : "/api/batches";
            const method = isEdit ? "PUT" : "POST";

            const res = await fetch(url, {
                method,
                body: formData,
            });

            const json = await res.json();
            if (!res.ok || !json.success) {
                if (json.errors) {
                    setFieldErrors(json.errors);
                    const firstKey = Object.keys(json.errors)[0];
                    const el = document.querySelector(`[name="${firstKey}"], #${firstKey}`);
                    if (el) {
                        el.focus();
                        el.scrollIntoView({ behavior: "smooth", block: "center" });
                    }
                }
                throw new Error(json.message || "Failed to save batch.");
            }

            setSuccessMsg(isEdit ? "Batch updated successfully!" : "Batch created successfully!");
            setTimeout(() => {
                router.push(isEdit ? `/next_panel/batches/${id}` : "/next_panel/batches");
            }, 800);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    if (fetching) {
        return (
            <div className="card border-0 shadow-sm p-5 text-center">
                <div className="spinner-border text-primary mx-auto" role="status" />
                <div className="text-muted mt-2">Loading batch information...</div>
            </div>
        );
    }

    return (
        <div className="card border-0 shadow-sm">
            <div className="card-header bg-white py-3 border-bottom d-flex align-items-center justify-content-between">
                <div>
                    <h5 className="mb-0 fw-bold">{isEdit ? "Edit Training Batch" : "Create New Training Batch"}</h5>
                    <small className="text-muted">
                        Configure batch schedule, training days, age category, and player capacity.
                    </small>
                </div>
                <Link href={isEdit ? `/next_panel/batches/${id}` : "/next_panel/batches"} className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1">
                    <ArrowLeft size={14} /> Back
                </Link>
            </div>

            <div className="card-body p-4">
                {error && (
                    <div className="alert alert-danger alert-dismissible fade show d-flex align-items-center gap-2" role="alert">
                        <AlertCircle size={18} />
                        <div>{error}</div>
                        <button type="button" className="btn-close ms-auto" onClick={() => setError(null)} />
                    </div>
                )}

                {successMsg && (
                    <div className="alert alert-success alert-dismissible fade show d-flex align-items-center gap-2" role="alert">
                        <CheckCircle2 size={18} />
                        <div>{successMsg}</div>
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    {/* Batch Image Upload */}
                    <div className="mb-3">
                        <label className="form-label fw-semibold" htmlFor="branch_image">Batch / Branch Image</label>
                        <div className="d-flex align-items-center gap-3">
                            <div
                                className="d-flex align-items-center justify-content-center bg-light rounded-3 border overflow-hidden flex-shrink-0"
                                style={{ width: 84, height: 84 }}
                            >
                                {imagePreview ? (
                                    <img
                                        src={imagePreview}
                                        alt="Batch image preview"
                                        className="w-100 h-100"
                                        style={{ objectFit: "cover" }}
                                    />
                                ) : (
                                    <ImageIcon size={28} className="text-muted" />
                                )}
                            </div>
                            <div className="d-flex flex-column gap-2">
                                <div className="d-flex gap-2">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary btn-sm"
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={loading}
                                    >
                                        <Upload size={14} className="me-1" /> {imagePreview ? "Change" : "Upload"} Image
                                    </button>
                                    {imagePreview && (
                                        <button
                                            type="button"
                                            className="btn btn-outline-danger btn-sm"
                                            onClick={handleRemoveImage}
                                            disabled={loading}
                                        >
                                            <X size={14} className="me-1" /> Remove
                                        </button>
                                    )}
                                </div>
                                <small className="text-muted">JPG, PNG, WEBP or GIF. Max 2MB.</small>
                                <FormError error={fieldErrors.branch_image} />
                            </div>
                            <input
                                ref={fileInputRef}
                                id="branch_image"
                                name="branch_image"
                                type="file"
                                accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                                className="d-none"
                                onChange={handleImagePick}
                                disabled={loading}
                            />
                        </div>
                    </div>

                    {/* Row 1: Academy & Branch */}
                    <div className="row g-3 mb-3">
                        <div className="col-md-6">
                            <label className="form-label fw-semibold">
                                Academy <span className="text-danger">*</span>
                            </label>
                            <select
                                name="academy_id"
                                className={`form-select ${fieldErrors.academy_id ? "is-invalid border-danger" : ""}`}
                                value={academyId}
                                onChange={(e) => {
                                    clearError("academy_id");
                                    setAcademyId(e.target.value);
                                    setBranchId("");
                                    setProgramId("");
                                }}
                                onBlur={handleBlur("academy_id")}
                                disabled={!isSuper && Boolean(userAcademyId)}
                                required
                            >
                                <option value="">-- Select Academy --</option>
                                {academies.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.academy_name}
                                    </option>
                                ))}
                            </select>
                            <FormError error={fieldErrors.academy_id} />
                        </div>

                        <div className="col-md-6">
                            <label className="form-label fw-semibold">
                                Branch <span className="text-danger">*</span>
                            </label>
                            <select
                                name="branch_id"
                                className={`form-select ${fieldErrors.branch_id ? "is-invalid border-danger" : ""}`}
                                value={branchId}
                                onChange={(e) => {
                                    clearError("branch_id");
                                    setBranchId(e.target.value);
                                    setProgramId("");
                                }}
                                onBlur={handleBlur("branch_id")}
                                disabled={!academyId}
                                required
                            >
                                <option value="">{academyId ? "-- Select Branch --" : "-- Please select an academy first --"}</option>
                                {branches.map((b) => (
                                    <option key={b.id} value={b.id}>
                                        {b.branch_name} ({b.branch_code})
                                    </option>
                                ))}
                            </select>
                            <FormError error={fieldErrors.branch_id} />
                        </div>
                    </div>

                    {/* Row 2: Program & Age Group */}
                    <div className="row g-3 mb-3">
                        <div className="col-md-6">
                            <label className="form-label fw-semibold">
                                Cricket Program <span className="text-danger">*</span>
                            </label>
                            <select
                                name="program_id"
                                className={`form-select ${fieldErrors.program_id ? "is-invalid border-danger" : ""}`}
                                value={programId}
                                onChange={(e) => {
                                    clearError("program_id");
                                    setProgramId(e.target.value);
                                }}
                                onBlur={handleBlur("program_id")}
                                disabled={!branchId}
                                required
                            >
                                <option value="">-- Select Program --</option>
                                {filteredPrograms.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.program_name} {p.program_fee ? `(₹${p.program_fee}/mo)` : ""}
                                    </option>
                                ))}
                            </select>
                            <FormError error={fieldErrors.program_id} />
                        </div>

                        <div className="col-md-6">
                            <label className="form-label fw-semibold">
                                Age Group <span className="text-danger">*</span>
                            </label>
                            <select
                                name="age_group_id"
                                className={`form-select ${fieldErrors.age_group_id ? "is-invalid border-danger" : ""}`}
                                value={ageGroupId}
                                onChange={(e) => {
                                    clearError("age_group_id");
                                    setAgeGroupId(e.target.value);
                                }}
                                onBlur={handleBlur("age_group_id")}
                                required
                            >
                                <option value="">-- Select Age Group --</option>
                                {ageGroups.map((ag) => (
                                    <option key={ag.id} value={ag.id}>
                                        {ag.age_group} (Ages {ag.min_age} - {ag.max_age})
                                    </option>
                                ))}
                            </select>
                            <FormError error={fieldErrors.age_group_id} />
                        </div>
                    </div>

                    {/* Row 3: Batch Name & Batch Code */}
                    <div className="row g-3 mb-3">
                        <div className="col-md-6">
                            <label className="form-label fw-semibold">
                                Batch Name <span className="text-danger">*</span>
                            </label>
                            <input
                                type="text"
                                name="batch_name"
                                className={`form-control ${fieldErrors.batch_name ? "is-invalid border-danger" : ""}`}
                                placeholder="e.g. Morning Elite U-16 Squad"
                                value={batchName}
                                onChange={(e) => {
                                    clearError("batch_name");
                                    setBatchName(e.target.value);
                                }}
                                onBlur={handleBlur("batch_name")}
                                required
                                maxLength="50"
                            />
                            <FormError error={fieldErrors.batch_name} />
                        </div>

                        <div className="col-md-6">
                            <div className="d-flex justify-content-between align-items-center">
                                <label className="form-label fw-semibold mb-1">
                                    Batch Code <span className="text-danger">*</span>
                                </label>
                                <button
                                    type="button"
                                    onClick={handleGenerateCode}
                                    className="btn btn-link btn-sm p-0 text-decoration-none d-flex align-items-center gap-1"
                                    style={{ fontSize: "var(--fs-sm)" }}
                                    title="Auto generate standard code"
                                >
                                    <Sparkles size={12} /> Auto Generate
                                </button>
                            </div>
                            <input
                                type="text"
                                name="batch_code"
                                className={`form-control font-monospace ${fieldErrors.batch_code ? "is-invalid border-danger" : ""}`}
                                placeholder="e.g. BAT-MAIN-REG-U16-0600"
                                value={batchCode}
                                onChange={(e) => {
                                    clearError("batch_code");
                                    setBatchCode(e.target.value);
                                }}
                                onBlur={handleBlur("batch_code")}
                                required
                            />
                            <FormError error={fieldErrors.batch_code} />
                        </div>
                    </div>

                    {/* Row 4: Timings & Capacity */}
                    <div className="row g-3 mb-3">
                        <div className="col-md-4">
                            <label className="form-label fw-semibold d-flex align-items-center gap-1">
                                <Clock size={15} /> Start Time <span className="text-danger">*</span>
                            </label>
                            <input
                                type="time"
                                name="start_time"
                                className={`form-control ${fieldErrors.start_time ? "is-invalid border-danger" : ""}`}
                                value={startTime}
                                onChange={(e) => {
                                    clearError("start_time");
                                    setStartTime(e.target.value);
                                }}
                                onBlur={handleBlur("start_time")}
                                required
                            />
                            <FormError error={fieldErrors.start_time} />
                        </div>

                        <div className="col-md-4">
                            <label className="form-label fw-semibold d-flex align-items-center gap-1">
                                <Clock size={15} /> End Time <span className="text-danger">*</span>
                            </label>
                            <input
                                type="time"
                                name="end_time"
                                className={`form-control ${fieldErrors.end_time ? "is-invalid border-danger" : ""}`}
                                value={endTime}
                                onChange={(e) => {
                                    clearError("end_time");
                                    setEndTime(e.target.value);
                                }}
                                onBlur={handleBlur("end_time")}
                                required
                            />
                            <FormError error={fieldErrors.end_time} />
                        </div>

                        <div className="col-md-4">
                            <label className="form-label fw-semibold d-flex align-items-center gap-1">
                                <Users size={15} /> Max Player Capacity <span className="text-danger">*</span>
                            </label>
                            <input
                                type="number"
                                name="max_players"
                                className={`form-control ${fieldErrors.max_players ? "is-invalid border-danger" : ""}`}
                                min="1"
                                max="200"
                                value={maxPlayers}
                                onChange={(e) => {
                                    clearError("max_players");
                                    setMaxPlayers(e.target.value);
                                }}
                                onBlur={handleBlur("max_players")}
                                required
                            />
                            <FormError error={fieldErrors.max_players} />
                            <div className="form-text" style={{ fontSize: "var(--fs-sm)" }}>
                                Batch will reject further assignments once this limit is reached.
                            </div>
                        </div>
                    </div>

                    {/* Row 5: Training Days */}
                    <div className="mb-3 p-3 bg-light rounded border">
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                            <label className="form-label fw-semibold mb-0">
                                Training Days <span className="text-danger">*</span>
                            </label>
                            <div className="d-flex gap-2">
                                <button
                                    type="button"
                                    onClick={handleSelectAllDays}
                                    className="btn btn-outline-secondary btn-sm py-0 px-2"
                                    style={{ fontSize: "var(--fs-xs)" }}
                                >
                                    All Days
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSelectWeekdays}
                                    className="btn btn-outline-secondary btn-sm py-0 px-2"
                                    style={{ fontSize: "var(--fs-xs)" }}
                                >
                                    Weekdays (Mon-Fri)
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSelectWeekends}
                                    className="btn btn-outline-secondary btn-sm py-0 px-2"
                                    style={{ fontSize: "var(--fs-xs)" }}
                                >
                                    Weekends (Sat-Sun)
                                </button>
                            </div>
                        </div>

                        <div className="d-flex flex-wrap gap-2">
                            {ALL_DAYS.map((d) => {
                                const isSelected = selectedDays.includes(d.key);
                                return (
                                    <button
                                        key={d.key}
                                        type="button"
                                        onClick={() => {
                                            clearError("training_days");
                                            toggleDay(d.key);
                                        }}
                                        className={`btn btn-sm px-3 py-1 fw-semibold transition-all ${
                                            isSelected
                                                ? "btn-primary shadow-sm"
                                                : "btn-outline-secondary bg-white"
                                        }`}
                                    >
                                        {d.label} — {d.key}
                                    </button>
                                );
                            })}
                        </div>
                        <FormError error={fieldErrors.training_days} />
                        <div className="small text-muted mt-2" style={{ fontSize: "var(--fs-sm)" }}>
                            Selected {selectedDays.length} of 7 days: {selectedDays.join(", ") || "None"}
                        </div>
                    </div>

                    {/* Row 6: Validity Dates & Status */}
                    <div className="row g-3 mb-3">
                        <div className="col-md-4">
                            <label className="form-label fw-semibold d-flex align-items-center gap-1">
                                <Calendar size={15} /> Start Date
                            </label>
                            <input
                                type="date"
                                name="start_date"
                                className="form-control"
                                value={startDate}
                                onChange={(e) => {
                                    clearError("end_date");
                                    setStartDate(e.target.value);
                                }}
                            />
                        </div>

                        <div className="col-md-4">
                            <label className="form-label fw-semibold d-flex align-items-center gap-1">
                                <Calendar size={15} /> End Date
                            </label>
                            <input
                                type="date"
                                name="end_date"
                                className={`form-control ${fieldErrors.end_date ? "is-invalid border-danger" : ""}`}
                                value={endDate}
                                onChange={(e) => {
                                    clearError("end_date");
                                    setEndDate(e.target.value);
                                }}
                            />
                            <FormError error={fieldErrors.end_date} />
                        </div>

                        <div className="col-md-4">
                            <label className="form-label fw-semibold">Status</label>
                            <select
                                className="form-select"
                                value={status}
                                onChange={(e) => setStatus(Number(e.target.value))}
                            >
                                <option value={1}>Active</option>
                                <option value={0}>Inactive</option>
                            </select>
                        </div>
                    </div>

                    {/* Row 7: Remarks */}
                    <div className="mb-4">
                        <label className="form-label fw-semibold">Remarks / Coach Notes</label>
                        <textarea
                            className="form-control"
                            rows={3}
                            placeholder="Notes regarding ground nets, pitch allotment, equipment, or batch schedule."
                            value={remarks}
                            onChange={(e) => setRemarks(e.target.value)}
                        />
                    </div>

                    {/* Submit Buttons */}
                    <div className="d-flex align-items-center justify-content-end gap-2 pt-3 border-top">
                        <Link
                            href={isEdit ? `/next_panel/batches/${id}` : "/next_panel/batches"}
                            className="btn btn-outline-secondary"
                        >
                            Cancel
                        </Link>
                        <button
                            type="submit"
                            disabled={loading}
                            className="btn btn-primary d-flex align-items-center gap-2 fw-semibold"
                        >
                            {loading ? (
                                <>
                                    <span className="spinner-border spinner-border-sm" role="status" />
                                    <span>Saving Batch...</span>
                                </>
                            ) : (
                                <>
                                    <Save size={16} />
                                    <span>{isEdit ? "Update Batch" : "Create Batch"}</span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
