"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    Copy,
    CreditCard,
    IndianRupee,
    QrCode,
    ShieldCheck,
    X,
} from "lucide-react";

function isPaidPlan(plan) {
    if (!plan) return false;
    const price = Number(plan.price ?? 0);
    const code = String(plan.plan_code || "").trim().toUpperCase();
    const name = String(plan.plan_name || "").trim().toLowerCase();
    if (code === "PLAN_ONE_MONTH_FREE" || name === "one month free" || name.includes("free trial")) {
        return false;
    }
    return Number.isFinite(price) && price > 0;
}

function formatINR(val) {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(val || 0));
}

export default function SubscriptionPaymentModal({
    isOpen,
    mode = "recharge", // "recharge" | "renew" | "extend"
    targetAcademy = null,
    plans = [],
    initialPlanId = null,
    isSuperAdmin = false,
    onClose,
    onSuccess,
}) {
    const paidPlans = useMemo(() => (Array.isArray(plans) ? plans.filter(isPaidPlan) : []), [plans]);

    const [mounted, setMounted] = useState(false);
    const [selectedPlanId, setSelectedPlanId] = useState("");
    const [paymentMode, setPaymentMode] = useState("manual");
    const [paymentReference, setPaymentReference] = useState("");
    const [amount, setAmount] = useState("");
    const [extensionDays, setExtensionDays] = useState(0);
    const [extendByType, setExtendByType] = useState("plan"); // "plan" | "days"
    const [remarks, setRemarks] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState("");

    // Active QR State (fetched strictly from protected endpoint when QR Code mode is chosen)
    const [activeQr, setActiveQr] = useState(null);
    const [loadingQr, setLoadingQr] = useState(false);
    const [qrError, setQrError] = useState("");
    const [copiedUpi, setCopiedUpi] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    // Initialize modal defaults whenever opened
    useEffect(() => {
        if (!isOpen) return;

        const preferred =
            paidPlans.find((p) => Number(p.id) === Number(initialPlanId)) ||
            paidPlans.find((p) => Number(p.id) === Number(targetAcademy?.plan_id)) ||
            paidPlans[0] ||
            null;

        setSelectedPlanId(preferred ? String(preferred.id) : "");
        setAmount(preferred ? String(preferred.price) : "0");
        setPaymentMode("manual");
        setPaymentReference("");
        setExtensionDays(mode === "extend" ? 7 : 0);
        setExtendByType(mode === "extend" && isSuperAdmin ? "days" : "plan");
        setFormError("");
        setQrError("");
        setActiveQr(null);
        setCopiedUpi(false);

        const acadName = targetAcademy?.academy_name || "Academy";
        if (mode === "renew") {
            setRemarks(`Subscription renewal for ${acadName}`);
        } else if (mode === "extend") {
            setRemarks(`Subscription extension for ${acadName}`);
        } else {
            setRemarks(`Subscription recharge for ${acadName}`);
        }
    }, [isOpen, mode, initialPlanId, targetAcademy, paidPlans, isSuperAdmin]);

    // Fetch active QR code ONLY when paymentMode === "qr_code"
    useEffect(() => {
        if (!isOpen || paymentMode !== "qr_code") {
            setQrError("");
            return;
        }

        let cancelled = false;
        async function loadActiveQr() {
            setLoadingQr(true);
            setQrError("");
            try {
                const res = await fetch("/api/saas-qr/active", { cache: "no-store" });
                const json = await res.json();
                if (cancelled) return;
                if (!res.ok) {
                    throw new Error(json.message || "Unable to load active payment QR code.");
                }
                if (!json.active || !json.data) {
                    setActiveQr(null);
                    setQrError("No active QR payment code is currently available. Please select Manual/Cash or contact Super Admin.");
                } else {
                    setActiveQr(json.data);
                }
            } catch (err) {
                if (!cancelled) {
                    setActiveQr(null);
                    setQrError(err.message || "Failed to fetch active payment QR code.");
                }
            } finally {
                if (!cancelled) setLoadingQr(false);
            }
        }

        loadActiveQr();
        return () => {
            cancelled = true;
        };
    }, [isOpen, paymentMode]);

    // Lock body scroll & handle Escape close cleanly while modal is open
    useEffect(() => {
        if (!isOpen) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKeyDown = (e) => {
            if (e.key === "Escape" && !submitting) {
                onClose?.();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [isOpen, submitting, onClose]);

    if (!isOpen || !mounted) return null;

    const selectedPlan = paidPlans.find((p) => Number(p.id) === Number(selectedPlanId)) || null;
    const isCustomDaysExtend = mode === "extend" && extendByType === "days" && isSuperAdmin;
    const payableAmount = isCustomDaysExtend
        ? Number(amount || 0)
        : isSuperAdmin
        ? Number(amount || selectedPlan?.price || 0)
        : Number(selectedPlan?.price || 0);

    const handlePlanChange = (newId) => {
        setSelectedPlanId(newId);
        const found = paidPlans.find((p) => Number(p.id) === Number(newId));
        if (found) {
            setAmount(String(found.price));
        }
    };

    const handleCopyUpi = async () => {
        if (!activeQr?.upi_id) return;
        try {
            await navigator.clipboard.writeText(activeQr.upi_id);
            setCopiedUpi(true);
            setTimeout(() => setCopiedUpi(false), 1800);
        } catch (_) {}
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");

        if (!isCustomDaysExtend && !selectedPlan) {
            setFormError("Please select a valid paid subscription plan.");
            return;
        }

        if (mode === "extend" && extendByType === "days" && (!extensionDays || Number(extensionDays) <= 0)) {
            setFormError("Please enter valid extension days greater than 0.");
            return;
        }

        if (paymentMode === "qr_code") {
            if (!activeQr?.id) {
                setFormError("An active payment QR code is required before submitting a QR Code payment.");
                return;
            }
            if (!paymentReference.trim()) {
                setFormError("Please enter the Payment Reference / UTR Number for your QR Code transaction.");
                return;
            }
        }

        setSubmitting(true);
        try {
            const endpoint =
                mode === "renew"
                    ? "/api/subscription-renew"
                    : mode === "extend"
                    ? "/api/subscription-extend"
                    : "/api/subscription-recharge";

            const payload = {
                academy_id: targetAcademy?.academy_id ? Number(targetAcademy.academy_id) : undefined,
                plan_id: isCustomDaysExtend ? null : Number(selectedPlan.id),
                extension_days: mode === "extend" && extendByType === "days" ? Number(extensionDays) : 0,
                payment_mode: paymentMode,
                payment_reference: paymentReference.trim() || null,
                transaction_id: paymentReference.trim() || null,
                qr_code_id: paymentMode === "qr_code" && activeQr?.id ? Number(activeQr.id) : null,
                amount: isSuperAdmin ? Number(payableAmount) : undefined,
                remarks: remarks.trim() || undefined,
            };

            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const json = await res.json();
            if (!res.ok) {
                throw new Error(json.message || "Failed to process subscription payment.");
            }

            onSuccess?.(json.data, json.message);
        } catch (err) {
            setFormError(err.message || "Unexpected error submitting payment.");
        } finally {
            setSubmitting(false);
        }
    };

    const titleText =
        mode === "renew"
            ? "Renew Academy Subscription"
            : mode === "extend"
            ? "Extend Academy Subscription"
            : "Recharge Subscription Plan";

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sub-payment-modal-title"
            style={{
                position: "fixed",
                inset: 0,
                zIndex: 2050,
                backgroundColor: "rgba(15, 23, 42, 0.62)",
                backdropFilter: "blur(3px)",
                WebkitBackdropFilter: "blur(3px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "12px",
                overflow: "hidden",
            }}
            onClick={(e) => {
                if (e.target === e.currentTarget && !submitting) {
                    onClose?.();
                }
            }}
        >
            <div
                className="modal-content rounded-4 border-0 shadow-lg bg-white"
                style={{
                    width: "100%",
                    maxWidth: "740px",
                    maxHeight: "calc(100dvh - 24px)",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    margin: 0,
                }}
            >
                {/* Sticky Modal Header */}
                <div
                    className="modal-header border-bottom px-3 px-sm-4 py-3 bg-white"
                    style={{
                        flexShrink: 0,
                        display: "flex",
                        flexWrap: "nowrap",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: "12px",
                    }}
                >
                    <div style={{ minWidth: 0, flex: "1 1 0%" }}>
                        <h5
                            id="sub-payment-modal-title"
                            className="modal-title fw-bold d-flex align-items-center gap-2 mb-1 fs-6 fs-sm-5"
                            style={{ minWidth: 0 }}
                        >
                            <CreditCard size={20} className="text-primary flex-shrink-0" />
                            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{titleText}</span>
                        </h5>
                        <p className="text-muted small mb-0" style={{ lineHeight: 1.35, overflowWrap: "anywhere" }}>
                            {targetAcademy?.academy_name || "Your Academy"}
                            {targetAcademy?.academy_code ? ` (${targetAcademy.academy_code})` : ""}
                        </p>
                    </div>
                    <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary rounded-circle p-0 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                        style={{ width: "32px", height: "32px" }}
                        aria-label="Close modal"
                        onClick={onClose}
                        disabled={submitting}
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Flex Form Container (minHeight: 0 ensures modal-body scrolls cleanly without clipping footer) */}
                <form
                    onSubmit={handleSubmit}
                    style={{
                        display: "flex",
                        flexDirection: "column",
                        flex: "1 1 auto",
                        minHeight: 0,
                        overflow: "hidden",
                    }}
                >
                    <div
                        className="modal-body px-3 px-sm-4 py-3"
                        style={{
                            flex: "1 1 auto",
                            minHeight: 0,
                            overflowY: "auto",
                            overflowX: "hidden",
                            overscrollBehavior: "contain",
                        }}
                    >
                        {formError && (
                            <div className="alert alert-danger d-flex align-items-start gap-2 rounded-3 py-2 px-3 small mb-3" role="alert">
                                <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                                <span>{formError}</span>
                            </div>
                        )}

                        {mode === "renew" && targetAcademy?.subscription_end_date && (
                            <div className="alert alert-info py-2 px-3 small rounded-3 mb-3">
                                <strong>Cycle Calculation Rule:</strong> If renewed during active or grace period, the next cycle begins on{" "}
                                <strong>{targetAcademy.subscription_end_date} + 1 day</strong>. If already expired beyond grace, the new cycle starts today.
                            </div>
                        )}

                        {!isSuperAdmin && (
                            <div className="alert alert-warning border border-warning text-dark py-2 px-3 small rounded-3 mb-3 d-flex align-items-start gap-2">
                                <Clock size={16} className="text-warning-emphasis flex-shrink-0 mt-0.5" />
                                <span>
                                    Submitting payment details logs a verification request for Super Admin approval. Subscriptions activate after verification.
                                </span>
                            </div>
                        )}

                        {mode === "extend" && isSuperAdmin && (
                            <div className="mb-3">
                                <label className="form-label fw-semibold small">Extension Type</label>
                                <div className="btn-group w-100" role="group">
                                    <button
                                        type="button"
                                        className={`btn btn-sm ${extendByType === "days" ? "btn-primary" : "btn-outline-secondary"}`}
                                        onClick={() => {
                                            setExtendByType("days");
                                            setAmount("0");
                                        }}
                                    >
                                        Extend by Days
                                    </button>
                                    <button
                                        type="button"
                                        className={`btn btn-sm ${extendByType === "plan" ? "btn-primary" : "btn-outline-secondary"}`}
                                        onClick={() => {
                                            setExtendByType("plan");
                                            if (selectedPlan) setAmount(String(selectedPlan.price));
                                        }}
                                    >
                                        Extend via Paid Plan
                                    </button>
                                </div>
                            </div>
                        )}

                        {isCustomDaysExtend ? (
                            <div className="mb-3 p-3 bg-light rounded-3 border">
                                <label className="form-label fw-semibold small">
                                    Extend By (Days) <span className="text-danger">*</span>
                                </label>
                                <div className="d-flex flex-wrap gap-2 mb-2">
                                    {[7, 15, 30, 60].map((d) => (
                                        <button
                                            key={d}
                                            type="button"
                                            className={`btn btn-sm ${Number(extensionDays) === d ? "btn-primary" : "btn-outline-secondary"}`}
                                            onClick={() => setExtensionDays(d)}
                                        >
                                            +{d} Days
                                        </button>
                                    ))}
                                </div>
                                <input
                                    type="number"
                                    min="1"
                                    max="365"
                                    className="form-control"
                                    value={extensionDays}
                                    onChange={(e) => setExtensionDays(Number(e.target.value))}
                                    required
                                />
                            </div>
                        ) : (
                            <div className="mb-3">
                                <label htmlFor="sub-plan-select" className="form-label fw-semibold small">
                                    Select Subscription Plan <span className="text-danger">*</span>
                                </label>
                                <select
                                    id="sub-plan-select"
                                    className="form-select"
                                    value={selectedPlanId}
                                    onChange={(e) => handlePlanChange(e.target.value)}
                                    required
                                >
                                    {paidPlans.length === 0 ? (
                                        <option value="">No active paid plans available</option>
                                    ) : (
                                        paidPlans.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.plan_name} ({p.duration_months} Month{p.duration_months > 1 ? "s" : ""}) — {formatINR(p.price)}
                                            </option>
                                        ))
                                    )}
                                </select>
                            </div>
                        )}

                        {/* Plan / Payment Summary Card */}
                        {!isCustomDaysExtend && selectedPlan && (
                            <div className="p-3 bg-light rounded-3 border mb-3">
                                <div className="row g-2 small">
                                    <div className="col-6 col-sm-4">
                                        <div className="text-muted">Selected Plan</div>
                                        <div className="fw-bold text-dark">{selectedPlan.plan_name}</div>
                                    </div>
                                    <div className="col-6 col-sm-4">
                                        <div className="text-muted">Duration</div>
                                        <div className="fw-bold text-dark">
                                            {selectedPlan.duration_months} Month{selectedPlan.duration_months > 1 ? "s" : ""}
                                        </div>
                                    </div>
                                    <div className="col-12 col-sm-4">
                                        <div className="text-muted">Amount Payable</div>
                                        <div className="fw-bold text-primary fs-6">{formatINR(payableAmount)}</div>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="row g-3 mb-3">
                            <div className="col-12 col-md-6">
                                <label htmlFor="sub-payment-mode" className="form-label fw-semibold small">
                                    Payment Mode <span className="text-danger">*</span>
                                </label>
                                <select
                                    id="sub-payment-mode"
                                    className="form-select"
                                    value={paymentMode}
                                    onChange={(e) => setPaymentMode(e.target.value)}
                                    required
                                >
                                    <option value="manual">Manual/Cash</option>
                                    <option value="qr_code">QR Code</option>
                                </select>
                            </div>

                            <div className="col-12 col-md-6">
                                <label htmlFor="sub-payment-amount" className="form-label fw-semibold small">
                                    Payment Amount (₹)
                                </label>
                                <div className="input-group">
                                    <span className="input-group-text bg-light">
                                        <IndianRupee size={14} />
                                    </span>
                                    <input
                                        id="sub-payment-amount"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        className="form-control"
                                        value={isSuperAdmin ? amount : String(payableAmount)}
                                        onChange={(e) => setAmount(e.target.value)}
                                        readOnly={!isSuperAdmin}
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Protected Active QR Code Box (shown strictly when QR Code is selected) */}
                        {paymentMode === "qr_code" && (
                            <div className="border rounded-4 p-3 mb-3 bg-primary-subtle bg-opacity-10">
                                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                                    <h6 className="fw-bold mb-0 d-flex align-items-center gap-2 text-primary">
                                        <QrCode size={18} className="flex-shrink-0" />
                                        <span>Scan Active Payment QR Code</span>
                                    </h6>
                                    <span className="badge bg-primary text-white rounded-pill px-2.5 py-1">
                                        Payable: {formatINR(payableAmount)}
                                    </span>
                                </div>

                                {loadingQr ? (
                                    <div className="text-center py-4">
                                        <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
                                        <span className="small text-muted">Loading encrypted QR code securely...</span>
                                    </div>
                                ) : qrError || !activeQr ? (
                                    <div className="alert alert-warning mb-0 small d-flex align-items-start gap-2">
                                        <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                                        <span>{qrError || "No active QR code configured right now."}</span>
                                    </div>
                                ) : (
                                    <div className="row g-3 align-items-center">
                                        <div className="col-12 col-sm-5 text-center">
                                            <div className="bg-white p-2 rounded-3 border d-inline-block shadow-sm">
                                                <img
                                                    src={activeQr.image_url}
                                                    alt={activeQr.title || "Active SaaS Payment QR Code"}
                                                    className="img-fluid rounded-2"
                                                    style={{ maxWidth: "180px", maxHeight: "180px", objectFit: "contain" }}
                                                />
                                            </div>
                                        </div>
                                        <div className="col-12 col-sm-7 small">
                                            <div className="fw-bold text-dark fs-6 mb-1">{activeQr.title}</div>
                                            {activeQr.account_name && (
                                                <div className="text-secondary mb-1">
                                                    <strong>Account Name:</strong> {activeQr.account_name}
                                                </div>
                                            )}
                                            {activeQr.upi_id && (
                                                <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                                                    <span className="text-break">
                                                        <strong>UPI ID:</strong>{" "}
                                                        <span className="font-monospace text-dark">{activeQr.upi_id}</span>
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={handleCopyUpi}
                                                        className="btn btn-sm btn-outline-primary py-0 px-2 d-inline-flex align-items-center gap-1"
                                                    >
                                                        {copiedUpi ? <CheckCircle2 size={12} /> : <Copy size={12} />}
                                                        <span>{copiedUpi ? "Copied" : "Copy"}</span>
                                                    </button>
                                                </div>
                                            )}
                                            <div className="bg-white border rounded-3 p-2.5 text-secondary">
                                                <div className="fw-semibold text-dark mb-1 d-flex align-items-center gap-1">
                                                    <ShieldCheck size={14} className="text-success flex-shrink-0" />
                                                    <span>Payment Instructions:</span>
                                                </div>
                                                <ol className="mb-0 ps-3">
                                                    <li>Scan this QR code using PhonePe, GPay, Paytm, or any UPI app.</li>
                                                    <li>Pay exact amount <strong>{formatINR(payableAmount)}</strong>.</li>
                                                    <li>Enter your 12-digit UTR / Transaction Reference Number below and submit.</li>
                                                </ol>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="mb-3">
                            <label htmlFor="sub-payment-ref" className="form-label fw-semibold small">
                                Payment Reference / UTR Number{" "}
                                {paymentMode === "qr_code" ? <span className="text-danger">*</span> : "(Optional)"}
                            </label>
                            <input
                                id="sub-payment-ref"
                                type="text"
                                className="form-control font-monospace"
                                placeholder={
                                    paymentMode === "qr_code"
                                        ? "Enter UPI Transaction ID / UTR Number (e.g. 412345678901)"
                                        : "Cash receipt / reference number (optional)"
                                }
                                value={paymentReference}
                                onChange={(e) => setPaymentReference(e.target.value)}
                                required={paymentMode === "qr_code"}
                            />
                        </div>

                        <div className="mb-1">
                            <label htmlFor="sub-payment-remarks" className="form-label fw-semibold small">
                                Remarks / Payment Details
                            </label>
                            <textarea
                                id="sub-payment-remarks"
                                className="form-control"
                                rows="2"
                                value={remarks}
                                onChange={(e) => setRemarks(e.target.value)}
                                placeholder="Additional notes regarding payment or subscription..."
                            ></textarea>
                        </div>
                    </div>

                    {/* Sticky Modal Footer */}
                    <div
                        className="modal-footer border-top px-3 px-sm-4 py-3 d-flex flex-wrap justify-content-end gap-2 bg-light"
                        style={{ flexShrink: 0 }}
                    >
                        <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={onClose}
                            disabled={submitting}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="btn btn-primary d-inline-flex align-items-center justify-content-center gap-2"
                            disabled={submitting || (!isCustomDaysExtend && !selectedPlan) || (paymentMode === "qr_code" && !activeQr)}
                        >
                            {submitting ? (
                                <>
                                    <span className="spinner-border spinner-border-sm" role="status"></span>
                                    <span>Submitting...</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={16} />
                                    <span>
                                        {mode === "renew" && isSuperAdmin
                                            ? "Confirm & Renew Plan"
                                            : mode === "extend" && isSuperAdmin
                                            ? "Confirm Extension"
                                            : "Submit Payment"}
                                    </span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}
