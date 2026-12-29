"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    AlertCircle,
    ArrowLeft,
    Building2,
    Calendar,
    CheckCircle2,
    Clock,
    DollarSign,
    Lock,
    MapPin,
    Package,
    Phone,
    QrCode,
    ShieldCheck,
    ShoppingBag,
    UserCheck,
    X,
} from "lucide-react";
import { useCart, makeCartItemKey } from "../components/cart/CartContext";
import { useUser } from "@/app/next_panel/components/UserContext";

function formatDeliveryDate(dateStr) {
    if (!dateStr) return "";
    const d = typeof dateStr === "string"
        ? new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`)
        : new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

export default function CheckoutPage() {
    const router = useRouter();
    const { items, subtotal, taxTotal, grandTotal, clearCart } = useCart();
    const { user, isLoggedIn } = useUser();

    // Authoritative checkout context from server DB
    const [loadingContext, setLoadingContext] = useState(true);
    const [profile, setProfile] = useState(null);
    const [branches, setBranches] = useState([]);
    const [selectedBranchId, setSelectedBranchId] = useState("");
    const [deliveryEstimate, setDeliveryEstimate] = useState(null);

    // Strictly 2 payment methods: "PAY_AT_BRANCH" | "UPI_QR"
    const [paymentMethod, setPaymentMethod] = useState("PAY_AT_BRANCH");
    const [notes, setNotes] = useState("");

    // QR Modal states (reusing SaaS Subscription Renewal QR module)
    const [qrModalOpen, setQrModalOpen] = useState(false);
    const [qrLoading, setQrLoading] = useState(false);
    const [activeQr, setActiveQr] = useState(null);
    const [qrError, setQrError] = useState("");
    const [utrNumber, setUtrNumber] = useState("");
    const [copiedUpi, setCopiedUpi] = useState(false);

    // Submission states
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    const selectedBranch = branches.find((b) => String(b.id) === String(selectedBranchId)) || null;
    const isBranchLocked = Boolean(profile?.is_branch_locked && profile?.branch_id);
    const finalTotal = grandTotal;

    // Fetch authoritative profile, branches, and working-day delivery estimate from server
    useEffect(() => {
        if (!isLoggedIn || !user) {
            setLoadingContext(false);
            return;
        }
        let isMounted = true;
        async function fetchContext() {
            setLoadingContext(true);
            try {
                const res = await fetch("/api/shop/checkout-context", { cache: "no-store" });
                const json = await res.json();
                if (!isMounted) return;
                if (res.ok && json.success && json.data) {
                    const ctx = json.data;
                    setProfile(ctx.profile || null);
                    setBranches(Array.isArray(ctx.branches) ? ctx.branches : []);
                    if (ctx.selected_branch_id) {
                        setSelectedBranchId(String(ctx.selected_branch_id));
                    } else if (ctx.branches?.length > 0) {
                        setSelectedBranchId(String(ctx.branches[0].id));
                    }
                    setDeliveryEstimate(ctx.delivery_estimate || null);
                } else {
                    setErrorMessage(json.message || "Unable to load checkout profile context.");
                }
            } catch (err) {
                if (isMounted) setErrorMessage("Failed to load checkout details. Please refresh.");
            } finally {
                if (isMounted) setLoadingContext(false);
            }
        }
        fetchContext();
        return () => {
            isMounted = false;
        };
    }, [isLoggedIn, user?.id]);

    // Refresh delivery estimate when unlocked user selects a branch from a different academy
    useEffect(() => {
        if (!selectedBranch?.academy_id || isBranchLocked) return;
        let cancelled = false;
        fetch(`/api/shop/delivery-estimate?academy_id=${selectedBranch.academy_id}`, { cache: "no-store" })
            .then((r) => r.json())
            .then((json) => {
                if (!cancelled && json?.success && json?.data) {
                    setDeliveryEstimate(json.data);
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [selectedBranch?.academy_id, isBranchLocked]);

    // Load active SaaS QR Code metadata when opening QR payment modal
    const openQrPaymentModal = async () => {
        setErrorMessage("");
        if (items.length === 0) {
            setErrorMessage("Your cart is empty.");
            return;
        }
        if (!selectedBranchId) {
            setErrorMessage("Please select an academy branch first.");
            return;
        }
        setQrModalOpen(true);
        setQrLoading(true);
        setQrError("");
        try {
            const res = await fetch("/api/saas-qr/active", { cache: "no-store" });
            const json = await res.json();
            if (!res.ok || !json.success || !json.data) {
                setActiveQr(null);
                setQrError(json.message || "UPI QR Code is not currently configured. Please use Pay at Branch.");
            } else {
                setActiveQr(json.data);
            }
        } catch {
            setQrError("Unable to load active UPI QR Code. Please try again.");
        } finally {
            setQrLoading(false);
        }
    };

    const submitOrderToBackend = async (chosenMethod, submittedUtr = null) => {
        setErrorMessage("");
        if (items.length === 0) {
            setErrorMessage("Your cart is empty. Add products before checking out.");
            return;
        }
        if (!selectedBranchId) {
            setErrorMessage("Please select an academy pickup branch.");
            return;
        }

        const contactName = profile?.full_name || user?.name || `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
        const contactPhone = profile?.phone || user?.phone || "";
        const contactEmail = profile?.email || user?.email || "";
        const contactAddress = profile?.address || "";

        if (!contactName || !contactPhone) {
            setErrorMessage("Your profile is missing Full Name or Mobile Number. Please update your account profile first.");
            return;
        }

        setSubmitting(true);

        try {
            const branchAddressText = selectedBranch
                ? `${selectedBranch.branch_name}${selectedBranch.address ? `, ${selectedBranch.address}` : ""}${selectedBranch.city ? `, ${selectedBranch.city}` : ""}`
                : "Academy Branch Collection";

            const orderPayload = {
                academy_id: selectedBranch?.academy_id || profile?.academy_id || 1,
                customer_user_id: profile?.is_public ? null : (profile?.user_id || user?.id),
                public_user_id: profile?.is_public ? (profile?.user_id || user?.id) : null,
                fulfillment_branch_id: Number(selectedBranchId),
                fulfillment_type: "Pickup",
                customer_name: contactName,
                customer_phone: contactPhone,
                customer_email: contactEmail || null,
                delivery_address: contactAddress || branchAddressText,
                delivery_city: selectedBranch?.city || null,
                delivery_state: selectedBranch?.state || null,
                subtotal: Number(subtotal.toFixed(2)),
                tax_amount: Number(taxTotal.toFixed(2)),
                delivery_charge: 0,
                discount_amount: 0,
                payment_method: chosenMethod,
                transaction_reference: chosenMethod === "UPI_QR" ? submittedUtr : null,
                qr_code_id: chosenMethod === "UPI_QR" ? (activeQr?.id || null) : null,
                notes: notes.trim() || null,
                clear_cart: true,
                items: items.map((item) => ({
                    product_id: item.product_id,
                    product_name: item.product_name,
                    product_code: item.product_code || null,
                    selected_size: item.selected_size || null,
                    selected_variant: item.selected_variant || null,
                    quantity: Number(item.quantity || 1),
                    unit_price: Number(item.sale_price ?? item.price ?? 0),
                    tax_percent: Number(item.tax_percent || 0),
                    discount_amount: 0,
                })),
            };

            const orderRes = await fetch("/api/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(orderPayload),
            });

            const orderJson = await orderRes.json();
            if (!orderRes.ok || !orderJson.success) {
                throw new Error(orderJson.message || "Failed to place order.");
            }

            const createdOrderNo = orderJson.order_no;

            if (typeof window !== "undefined") {
                try {
                    const storedOrders = JSON.parse(localStorage.getItem("cst_recent_orders") || "[]");
                    if (!storedOrders.includes(createdOrderNo)) {
                        storedOrders.unshift(createdOrderNo);
                        localStorage.setItem("cst_recent_orders", JSON.stringify(storedOrders.slice(0, 25)));
                    }
                    if (contactPhone) localStorage.setItem("cst_customer_phone", contactPhone);
                    if (contactEmail) localStorage.setItem("cst_customer_email", contactEmail);
                } catch {}
            }

            setQrModalOpen(false);
            clearCart();
            router.push(`/order-success/${encodeURIComponent(createdOrderNo)}`);
        } catch (err) {
            console.error("Order placement failed:", err);
            setErrorMessage(err.message || "An unexpected error occurred while placing your order.");
            setSubmitting(false);
        }
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        if (paymentMethod === "UPI_QR") {
            await openQrPaymentModal();
            return;
        }
        await submitOrderToBackend("PAY_AT_BRANCH", null);
    };

    const handleQrPaymentSubmit = async (e) => {
        e.preventDefault();
        setQrError("");
        const cleanUtr = utrNumber.trim();
        if (cleanUtr.length < 4) {
            setQrError("Please enter a valid UTR / Transaction Reference Number (minimum 4 characters).");
            return;
        }
        await submitOrderToBackend("UPI_QR", cleanUtr);
    };

    if (!isLoggedIn || !user) {
        return (
            <div className="bg-cream min-vh-100 py-5">
                <div className="container py-5 text-center">
                    <div className="bg-white rounded-4 shadow-sm border p-4 p-md-5 mx-auto" style={{ maxWidth: "520px" }}>
                        <div
                            className="rounded-circle d-inline-flex align-items-center justify-content-center bg-light text-navy mb-3"
                            style={{ width: "70px", height: "70px" }}
                        >
                            <Lock size={32} className="text-danger" />
                        </div>
                        <h3 className="fw-bold text-navy display-font mb-2">LOGIN REQUIRED TO CHECKOUT</h3>
                        <p className="text-muted small mb-4">
                            Please sign in to your CST Pro account to review your profile details, academy branch collection, and complete payment.
                        </p>
                        <div className="d-flex flex-wrap justify-content-center gap-2">
                            <Link href="/login?tab=public&redirect=/checkout" className="btn btn-navy px-4 py-2.5 rounded-pill fw-semibold">
                                Sign In as Public User
                            </Link>
                            <Link href="/login?tab=academy&redirect=/checkout" className="btn btn-outline-dark px-4 py-2.5 rounded-pill fw-semibold">
                                Academy Sign In
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (items.length === 0) {
        return (
            <div className="bg-cream min-vh-100 py-5">
                <div className="container py-5 text-center">
                    <div className="bg-white rounded-4 shadow-sm border p-5 mx-auto" style={{ maxWidth: "500px" }}>
                        <ShoppingBag size={48} className="text-muted mb-3 mx-auto" />
                        <h3 className="fw-bold text-navy display-font mb-2">CART IS EMPTY</h3>
                        <p className="text-muted small mb-4">You have no items in your cart to checkout.</p>
                        <Link href="/shop" className="btn btn-navy px-4 py-2.5 rounded-pill fw-semibold">
                            Return to Store
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const displayName = profile?.full_name || user?.name || `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
    const displayPhone = profile?.phone || user?.phone || "";
    const displayEmail = profile?.email || user?.email || "";
    const displayAddress = profile?.address || "";

    return (
        <div className="bg-cream min-vh-100 py-5">
            <div className="container py-3">
                {/* Breadcrumb */}
                <div className="d-flex align-items-center gap-2 small text-muted mb-3">
                    <Link href="/cart" className="text-decoration-none text-muted d-flex align-items-center gap-1 hover-navy">
                        <ArrowLeft size={14} /> Back to Cart
                    </Link>
                    <span>/</span>
                    <span className="text-navy fw-semibold">Checkout</span>
                </div>

                <h2 className="display-font fw-bold text-navy mb-4">COMPLETE YOUR ORDER</h2>

                {errorMessage && (
                    <div className="alert alert-danger d-flex align-items-center gap-2 rounded-4 mb-4 p-3 shadow-sm" role="alert">
                        <AlertCircle size={20} className="flex-shrink-0" />
                        <div className="small fw-semibold">{errorMessage}</div>
                    </div>
                )}

                <form onSubmit={handleFormSubmit}>
                    <div className="row g-4">
                        {/* LEFT: Checkout Form Details */}
                        <div className="col-12 col-lg-8">
                            {/* Step 1: READ-ONLY Customer Contact Information */}
                            <div className="card border-0 shadow-sm rounded-4 p-4 bg-white mb-4">
                                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                                    <div className="d-flex align-items-center gap-2">
                                        <div
                                            className="rounded-circle bg-navy text-lime d-flex align-items-center justify-content-center fw-bold"
                                            style={{ width: "30px", height: "30px", fontSize: "0.85rem" }}
                                        >
                                            1
                                        </div>
                                        <h5 className="fw-bold text-navy mb-0 display-font">CONTACT INFORMATION</h5>
                                    </div>

                                    <span className="badge bg-light text-navy border d-inline-flex align-items-center gap-1 px-3 py-1.5 rounded-pill small">
                                        <Lock size={13} className="text-secondary" />
                                        Read-Only Verified Profile ({profile?.user_type || (user?.is_public ? "Public User" : "Academy User")})
                                    </span>
                                </div>

                                {loadingContext ? (
                                    <div className="small text-muted py-3">Loading verified contact details from your profile...</div>
                                ) : (
                                    <>
                                        <div className="alert alert-light border rounded-3 py-2 px-3 small text-muted mb-3 d-flex align-items-center gap-2">
                                            <UserCheck size={16} className="text-success flex-shrink-0" />
                                            <span>
                                                Contact information is automatically loaded from your account profile and cannot be modified during checkout.
                                            </span>
                                        </div>

                                        <div className="row g-3">
                                            <div className="col-12 col-md-6">
                                                <label className="form-label small fw-semibold text-navy mb-1">Full Name</label>
                                                <input
                                                    type="text"
                                                    className="form-control bg-light text-dark fw-semibold"
                                                    value={displayName}
                                                    readOnly
                                                    aria-readonly="true"
                                                />
                                            </div>

                                            <div className="col-12 col-md-6">
                                                <label className="form-label small fw-semibold text-navy mb-1">Mobile Number</label>
                                                <input
                                                    type="tel"
                                                    className="form-control bg-light text-dark fw-semibold"
                                                    value={displayPhone || "Not provided in profile"}
                                                    readOnly
                                                    aria-readonly="true"
                                                />
                                            </div>

                                            <div className="col-12 col-md-6">
                                                <label className="form-label small fw-semibold text-navy mb-1">Email Address</label>
                                                <input
                                                    type="email"
                                                    className="form-control bg-light text-dark fw-semibold"
                                                    value={displayEmail || "Not provided in profile"}
                                                    readOnly
                                                    aria-readonly="true"
                                                />
                                            </div>

                                            {displayAddress ? (
                                                <div className="col-12 col-md-6">
                                                    <label className="form-label small fw-semibold text-navy mb-1">Registered Address</label>
                                                    <input
                                                        type="text"
                                                        className="form-control bg-light text-dark fw-semibold"
                                                        value={displayAddress}
                                                        readOnly
                                                        aria-readonly="true"
                                                    />
                                                </div>
                                            ) : null}
                                        </div>
                                    </>
                                )}
                            </div>

                            {/* Step 2: Select Academy Branch to Collect Gear */}
                            <div className="card border-0 shadow-sm rounded-4 p-4 bg-white mb-4">
                                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                                    <div className="d-flex align-items-center gap-2">
                                        <div
                                            className="rounded-circle bg-navy text-lime d-flex align-items-center justify-content-center fw-bold"
                                            style={{ width: "30px", height: "30px", fontSize: "0.85rem" }}
                                        >
                                            2
                                        </div>
                                        <h5 className="fw-bold text-navy mb-0 display-font">SELECT ACADEMY BRANCH TO COLLECT GEAR</h5>
                                    </div>
                                    {isBranchLocked ? (
                                        <span className="badge bg-warning-subtle text-dark border border-warning-subtle px-3 py-1 rounded-pill small fw-semibold d-inline-flex align-items-center gap-1">
                                            <Lock size={12} /> Assigned Branch Locked
                                        </span>
                                    ) : (
                                        <span className="badge bg-success-subtle text-success border border-success-subtle px-3 py-1 rounded-pill small fw-bold">
                                            Free Academy Collection
                                        </span>
                                    )}
                                </div>

                                <div className="mb-3">
                                    <label className="form-label small fw-semibold text-navy mb-1.5 d-flex align-items-center justify-content-between">
                                        <span>Select Academy Branch to Collect Gear <span className="text-danger">*</span></span>
                                        <span className="extra-small text-muted">
                                            {isBranchLocked ? "Locked to your registered academy branch" : `${branches.length} branch(es) available`}
                                        </span>
                                    </label>
                                    {loadingContext ? (
                                        <div className="small text-muted py-2">Loading academy branches...</div>
                                    ) : (
                                        <select
                                            className={`form-select form-select-lg fs-6 ${isBranchLocked ? "bg-light fw-semibold" : ""}`}
                                            value={selectedBranchId}
                                            onChange={(e) => {
                                                if (!isBranchLocked) setSelectedBranchId(e.target.value);
                                            }}
                                            required
                                            disabled={submitting || isBranchLocked}
                                        >
                                            {!isBranchLocked && <option value="">-- Choose Branch --</option>}
                                            {branches.map((b) => (
                                                <option key={b.id} value={b.id}>
                                                    {b.branch_name} {b.academy_name ? `— ${b.academy_name}` : ""} {b.city ? `(${b.city})` : ""}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </div>

                                {selectedBranch && (
                                    <div className="p-3 rounded-4 bg-light border border-teal-subtle mt-2">
                                        <div className="d-flex align-items-start gap-2.5">
                                            <MapPin size={18} className="text-danger flex-shrink-0 mt-1" />
                                            <div className="flex-grow-1">
                                                <div className="fw-bold text-navy small mb-0.5">
                                                    Selected Branch: {selectedBranch.branch_name}
                                                    {selectedBranch.city ? ` — ${selectedBranch.city}` : ""}
                                                </div>
                                                {selectedBranch.academy_name && (
                                                    <div className="extra-small text-secondary fw-semibold mb-0.5">
                                                        Academy: {selectedBranch.academy_name}
                                                    </div>
                                                )}
                                                {selectedBranch.address && (
                                                    <div className="extra-small text-muted mb-1">{selectedBranch.address}</div>
                                                )}
                                                <div className="d-flex flex-wrap align-items-center gap-3 extra-small text-secondary">
                                                    {selectedBranch.branch_phone && (
                                                        <span className="d-inline-flex align-items-center gap-1">
                                                            <Phone size={12} /> Helpline: {selectedBranch.branch_phone}
                                                        </span>
                                                    )}
                                                    <span className="d-inline-flex align-items-center gap-1 text-success fw-semibold">
                                                        <Clock size={12} /> Collection Timing: Mon - Sat (Working Days)
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Delivery Estimation Banner: 3-5 Working Days */}
                                <div className="p-3.5 rounded-4 border mt-3" style={{ background: "#f0fdfa", borderColor: "#99f6e4" }}>
                                    <div className="d-flex align-items-start gap-3">
                                        <div
                                            className="rounded-circle bg-navy text-lime d-flex align-items-center justify-content-center flex-shrink-0"
                                            style={{ width: "38px", height: "38px" }}
                                        >
                                            <Calendar size={18} />
                                        </div>
                                        <div className="flex-grow-1">
                                            <div className="fw-bold text-navy small">
                                                Estimated Delivery: {deliveryEstimate?.estimated_delivery_label || "3–5 Working Days"}
                                            </div>
                                            {deliveryEstimate?.estimated_delivery_min_date && deliveryEstimate?.estimated_delivery_max_date && (
                                                <div className="fw-semibold text-success small mt-0.5">
                                                    Expected Window: {formatDeliveryDate(deliveryEstimate.estimated_delivery_min_date)} –{" "}
                                                    {formatDeliveryDate(deliveryEstimate.estimated_delivery_max_date)}
                                                </div>
                                            )}
                                            <div className="extra-small text-muted mt-1">
                                                {deliveryEstimate?.message ||
                                                    "Your order will be delivered or available for collection within 3–5 working days."}{" "}
                                                (Excludes Sundays &amp; academy holidays.)
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Step 3: Payment Options (Strictly 2 Methods) */}
                            <div className="card border-0 shadow-sm rounded-4 p-4 bg-white mb-4">
                                <div className="d-flex align-items-center gap-2 mb-3">
                                    <div
                                        className="rounded-circle bg-navy text-lime d-flex align-items-center justify-content-center fw-bold"
                                        style={{ width: "30px", height: "30px", fontSize: "0.85rem" }}
                                    >
                                        3
                                    </div>
                                    <h5 className="fw-bold text-navy mb-0 display-font">PAYMENT METHOD</h5>
                                </div>

                                <div className="row g-3">
                                    {/* Option 1: Pay at Branch */}
                                    <div className="col-12 col-md-6">
                                        <label
                                            className={`card p-3.5 border rounded-4 text-start transition-all h-100 ${
                                                paymentMethod === "PAY_AT_BRANCH"
                                                    ? "border-navy bg-light shadow-sm border-2"
                                                    : "bg-white border-light-subtle"
                                            }`}
                                            onClick={() => setPaymentMethod("PAY_AT_BRANCH")}
                                            style={{ cursor: "pointer" }}
                                        >
                                            <div className="d-flex align-items-center justify-content-between mb-1.5">
                                                <div className="d-flex align-items-center gap-2 fw-bold text-navy">
                                                    <DollarSign size={18} className="text-success" />
                                                    <span>Pay at Branch (Cash / UPI)</span>
                                                </div>
                                                <input
                                                    type="radio"
                                                    name="paymentMethod"
                                                    checked={paymentMethod === "PAY_AT_BRANCH"}
                                                    onChange={() => setPaymentMethod("PAY_AT_BRANCH")}
                                                />
                                            </div>
                                            <div className="small text-muted">
                                                Place your order now and pay via Cash or UPI at the selected academy branch counter. Initial payment status: <strong>PENDING</strong>.
                                            </div>
                                        </label>
                                    </div>

                                    {/* Option 2: UPI / QR Code */}
                                    <div className="col-12 col-md-6">
                                        <label
                                            className={`card p-3.5 border rounded-4 text-start transition-all h-100 ${
                                                paymentMethod === "UPI_QR"
                                                    ? "border-navy bg-light shadow-sm border-2"
                                                    : "bg-white border-light-subtle"
                                            }`}
                                            onClick={() => setPaymentMethod("UPI_QR")}
                                            style={{ cursor: "pointer" }}
                                        >
                                            <div className="d-flex align-items-center justify-content-between mb-1.5">
                                                <div className="d-flex align-items-center gap-2 fw-bold text-navy">
                                                    <QrCode size={18} className="text-primary" />
                                                    <span>UPI / QR Code</span>
                                                </div>
                                                <input
                                                    type="radio"
                                                    name="paymentMethod"
                                                    checked={paymentMethod === "UPI_QR"}
                                                    onChange={() => setPaymentMethod("UPI_QR")}
                                                />
                                            </div>
                                            <div className="small text-muted">
                                                Scan the official CST Sports UPI QR code, submit your UTR / Transaction Reference, and get verified by Super Admin (<strong>PENDING_VERIFICATION</strong>).
                                            </div>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            {/* Step 4: Special Instructions */}
                            <div className="card border-0 shadow-sm rounded-4 p-4 bg-white">
                                <h6 className="fw-bold text-navy mb-2 display-font">SPECIAL NOTES / INSTRUCTIONS</h6>
                                <textarea
                                    className="form-control"
                                    rows={2}
                                    placeholder="e.g. Bat knocking request, grip color preference, jersey size note..."
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    disabled={submitting}
                                />
                            </div>
                        </div>

                        {/* RIGHT: Order & Price Summary */}
                        <div className="col-12 col-lg-4">
                            <div className="card border-0 shadow-sm rounded-4 p-4 bg-white sticky-top" style={{ top: "100px" }}>
                                <div className="border-bottom pb-3 mb-3">
                                    <h5 className="fw-bold text-navy mb-0 display-font text-uppercase" style={{ letterSpacing: "0.5px" }}>
                                        ORDER SUMMARY
                                    </h5>
                                </div>

                                {/* Items mini-list */}
                                <div className="divide-y mb-3 overflow-y-auto" style={{ maxHeight: "220px" }}>
                                    {items.map((item) => (
                                        <div key={makeCartItemKey(item)} className="py-2 d-flex align-items-center justify-content-between gap-2 border-bottom">
                                            <div className="d-flex align-items-center gap-2 overflow-hidden">
                                                <div
                                                    className="rounded bg-light border flex-shrink-0 d-flex align-items-center justify-content-center overflow-hidden"
                                                    style={{ width: "38px", height: "38px" }}
                                                >
                                                    {item.image ? (
                                                        <img
                                                            src={item.image}
                                                            alt={item.product_name || "Ordered product thumbnail"}
                                                            loading="lazy"
                                                            decoding="async"
                                                            className="w-100 h-100 object-fit-cover"
                                                        />
                                                    ) : (
                                                        <Package size={16} className="text-muted" />
                                                    )}
                                                </div>
                                                <div className="small text-truncate">
                                                    <div className="fw-semibold text-navy text-truncate" style={{ maxWidth: "160px" }}>
                                                        {item.product_name}
                                                    </div>
                                                    <div className="text-muted extra-small">
                                                        Qty: {item.quantity}
                                                        {item.selected_size ? ` • Size: ${item.selected_size}` : ""}
                                                        {item.selected_variant ? ` • ${item.selected_variant}` : ""}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="small fw-bold text-navy text-end flex-shrink-0">
                                                ₹{(Number(item.sale_price ?? item.price ?? 0) * item.quantity).toLocaleString("en-IN")}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Delivery Estimation Summary */}
                                <div className="p-3 my-2.5 rounded-4 bg-light border d-flex align-items-start gap-2.5">
                                    <div
                                        className="rounded-circle bg-navy text-lime d-flex align-items-center justify-content-center flex-shrink-0 mt-0.5"
                                        style={{ width: "30px", height: "30px" }}
                                    >
                                        <Calendar size={15} />
                                    </div>
                                    <div className="flex-grow-1">
                                        <div className="extra-small text-uppercase fw-bold text-muted" style={{ letterSpacing: "0.5px" }}>
                                            Estimated Delivery
                                        </div>
                                        <div className="fw-bold text-navy fs-6">
                                            {deliveryEstimate?.estimated_delivery_label || "3–5 Working Days"}
                                        </div>
                                        {deliveryEstimate?.estimated_delivery_min_date && deliveryEstimate?.estimated_delivery_max_date && (
                                            <div className="extra-small text-success fw-semibold">
                                                {formatDeliveryDate(deliveryEstimate.estimated_delivery_min_date)} –{" "}
                                                {formatDeliveryDate(deliveryEstimate.estimated_delivery_max_date)}
                                            </div>
                                        )}
                                        <div className="extra-small text-muted">
                                            {selectedBranch ? `Branch: ${selectedBranch.branch_name}` : "Select academy branch"}
                                        </div>
                                    </div>
                                </div>

                                {/* Cost Breakdown */}
                                <div className="d-flex justify-content-between py-2 small text-muted">
                                    <span>Price ({items.length} {items.length === 1 ? "item" : "items"})</span>
                                    <span className="fw-semibold text-navy">₹{grandTotal.toLocaleString("en-IN")}</span>
                                </div>

                                <div className="d-flex justify-content-between py-2 small text-muted">
                                    <span>Item Subtotal (Net Base)</span>
                                    <span className="fw-semibold text-navy">₹{Math.round(subtotal).toLocaleString("en-IN")}</span>
                                </div>

                                <div className="d-flex justify-content-between py-2 small text-muted">
                                    <span>Taxes &amp; GST (Included)</span>
                                    <span className="fw-semibold text-success">
                                        {taxTotal > 0 ? `+₹${Math.round(taxTotal).toLocaleString("en-IN")}` : "Included in MRP"}
                                    </span>
                                </div>

                                <div className="d-flex justify-content-between py-2 small text-muted">
                                    <span>Branch Collection Fee</span>
                                    <span className="text-success fw-bold">FREE</span>
                                </div>

                                <div className="d-flex justify-content-between py-3 my-2 border-top border-bottom">
                                    <span className="fw-bold text-navy fs-5">Total Amount</span>
                                    <span className="fw-bold fs-5" style={{ color: "#062f38" }}>
                                        ₹{Math.round(finalTotal).toLocaleString("en-IN")}
                                    </span>
                                </div>

                                <button
                                    type="submit"
                                    disabled={submitting || loadingContext || !selectedBranchId}
                                    className="btn btn-navy w-100 py-3 rounded-pill fw-bold d-flex align-items-center justify-content-center gap-2 shadow-sm text-uppercase"
                                    style={{ letterSpacing: "0.5px" }}
                                >
                                    {submitting ? (
                                        <>
                                            <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                                            Processing Order...
                                        </>
                                    ) : paymentMethod === "UPI_QR" ? (
                                        <>
                                            <QrCode size={18} /> Proceed to UPI / QR Payment
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 size={18} /> Place Order (Pay at Branch)
                                        </>
                                    )}
                                </button>

                                <div className="mt-3 text-center">
                                    <span className="small text-muted d-inline-flex align-items-center gap-1">
                                        <ShieldCheck size={14} className="text-success" />
                                        100% Safe &amp; Secure Verification
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </form>
            </div>

            {/* UPI / QR Code Payment Popup (Reuses Subscription Renewal QR API) */}
            {qrModalOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-2 p-sm-3"
                    style={{ background: "rgba(10, 25, 47, 0.72)", backdropFilter: "blur(3px)", zIndex: 2050 }}
                >
                    <div
                        className="bg-white rounded-4 shadow-lg w-100 d-flex flex-column overflow-hidden"
                        style={{ maxWidth: "500px", maxHeight: "calc(100dvh - 24px)" }}
                    >
                        {/* Fixed Header */}
                        <div className="px-4 py-3 text-white d-flex align-items-center justify-content-between flex-shrink-0" style={{ background: "#062f38" }}>
                            <div className="d-flex align-items-center gap-2">
                                <QrCode size={20} style={{ color: "#a4ff00" }} />
                                <div>
                                    <h5 className="mb-0 fw-bold display-font fs-6">SCAN &amp; PAY VIA UPI / QR</h5>
                                    <div className="extra-small opacity-75">CST Sports Official Payment Gateway</div>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn btn-sm btn-outline-light rounded-circle p-1"
                                onClick={() => !submitting && setQrModalOpen(false)}
                                disabled={submitting}
                                aria-label="Close QR payment dialog"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Form wraps scrollable details + sticky submission bar */}
                        <form onSubmit={handleQrPaymentSubmit} className="d-flex flex-column overflow-hidden" style={{ minHeight: 0, flex: "1 1 auto" }}>
                            <div className="p-3 p-sm-4 overflow-y-auto flex-grow-1">
                                {/* Total Payable Amount */}
                                <div className="p-2.5 px-3 rounded-3 bg-light border d-flex align-items-center justify-content-between mb-3">
                                    <div>
                                        <div className="extra-small text-muted fw-bold text-uppercase">Total Payable Amount</div>
                                        <div className="fw-bold fs-4 text-navy">₹{finalTotal.toLocaleString("en-IN")}</div>
                                    </div>
                                    <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-3 py-1 rounded-pill fw-semibold">
                                        UPI / QR Code
                                    </span>
                                </div>

                                {qrLoading ? (
                                    <div className="text-center py-4">
                                        <div className="spinner-border text-navy mb-2" role="status" />
                                        <div className="small text-muted">Loading Super Admin active UPI QR Code...</div>
                                    </div>
                                ) : qrError && !activeQr ? (
                                    <div className="alert alert-warning small rounded-3 mb-3">
                                        <div className="fw-bold mb-1">Active QR Unavailable</div>
                                        <div>{qrError}</div>
                                    </div>
                                ) : activeQr ? (
                                    <div className="text-center p-3 rounded-4 border bg-light-subtle mb-3">
                                        <div className="d-inline-block p-2 bg-white border rounded-3 shadow-sm mb-2">
                                            <img
                                                src={activeQr.image_url || "/api/saas-qr/active/image"}
                                                alt="CST Sports Official UPI QR Code"
                                                style={{ width: "180px", height: "180px", objectFit: "contain" }}
                                            />
                                        </div>
                                        {(activeQr.title || activeQr.account_name) && (
                                            <div className="fw-bold text-navy small">
                                                {activeQr.title || activeQr.account_name}
                                                {activeQr.title && activeQr.account_name ? ` — ${activeQr.account_name}` : ""}
                                            </div>
                                        )}
                                        {activeQr.upi_id && (
                                            <div className="d-inline-flex align-items-center gap-2 mt-1 px-2.5 py-1 rounded-pill bg-light border small">
                                                <span className="text-muted">UPI ID:</span>
                                                <code className="fw-bold text-dark">{activeQr.upi_id}</code>
                                                <button
                                                    type="button"
                                                    className="btn btn-link btn-sm p-0 text-decoration-none fw-bold text-teal"
                                                    onClick={async () => {
                                                        try {
                                                            await navigator.clipboard.writeText(activeQr.upi_id);
                                                            setCopiedUpi(true);
                                                            setTimeout(() => setCopiedUpi(false), 1800);
                                                        } catch {}
                                                    }}
                                                >
                                                    {copiedUpi ? "Copied" : "Copy"}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ) : null}

                                {/* Payment Instructions */}
                                <div className="p-2.5 px-3 rounded-3 border bg-light extra-small text-secondary mb-2">
                                    <div className="fw-bold text-navy mb-1">Payment Instructions:</div>
                                    <ol className="mb-0 ps-3" style={{ lineHeight: 1.45 }}>
                                        <li>Scan the QR code using PhonePe, Google Pay, Paytm, or any UPI app and pay <strong>₹{finalTotal.toLocaleString("en-IN")}</strong>.</li>
                                        <li>Enter your 12-digit UTR / Transaction Reference Number below and click Submit Payment.</li>
                                        <li>Status stays <strong>PENDING_VERIFICATION</strong> until confirmed by Super Admin.</li>
                                    </ol>
                                </div>

                                {qrError && activeQr && (
                                    <div className="alert alert-danger py-2 px-3 small rounded-3 mt-2 mb-0">{qrError}</div>
                                )}
                            </div>

                            {/* Sticky Reference No. Input & Submit Footer (always visible) */}
                            <div className="p-3 px-sm-4 border-top bg-light flex-shrink-0">
                                <div className="mb-3">
                                    <label className="form-label small fw-bold text-navy mb-1">
                                        UTR / Transaction Reference Number <span className="text-danger">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="Enter UTR / Transaction ID (e.g. 412345678901)"
                                        value={utrNumber}
                                        onChange={(e) => setUtrNumber(e.target.value)}
                                        required
                                        disabled={submitting}
                                    />
                                </div>

                                <div className="d-flex gap-2">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary rounded-pill px-4 fw-semibold"
                                        onClick={() => setQrModalOpen(false)}
                                        disabled={submitting}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting || qrLoading || !activeQr}
                                        className="btn btn-navy flex-grow-1 rounded-pill py-2 fw-bold d-flex align-items-center justify-content-center gap-2"
                                    >
                                        {submitting ? (
                                            <>
                                                <span className="spinner-border spinner-border-sm" role="status" />
                                                Submitting...
                                            </>
                                        ) : (
                                            <>
                                                <CheckCircle2 size={18} /> Submit Payment
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
