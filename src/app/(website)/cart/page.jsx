"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowLeft,
    ArrowRight,
    Building2,
    Check,
    CheckCircle2,
    Lock,
    Minus,
    Plus,
    RotateCcw,
    Save,
    ShieldCheck,
    ShoppingBag,
    ShoppingCart,
    Trash2,
} from "lucide-react";
import { useCart, makeCartItemKey } from "../components/cart/CartContext";
import { useUser } from "@/app/next_panel/components/UserContext";

export default function CartPage() {
    const router = useRouter();
    const { isLoggedIn, user } = useUser();
    const {
        items,
        saveQuantities,
        updateVariant,
        removeFromCart,
        clearCart,
        stockError,
        clearStockError,
    } = useCart();

    const [draftQtys, setDraftQtys] = useState({});
    const [saving, setSaving] = useState(false);
    const [savedNotice, setSavedNotice] = useState(false);
    const [limitNotice, setLimitNotice] = useState(null);

    const effectiveItems = useMemo(
        () =>
            items.map((item) => {
                const key = makeCartItemKey(item);
                const hasDraft = Object.prototype.hasOwnProperty.call(draftQtys, key);
                const qty = hasDraft ? Math.max(0, Number(draftQtys[key] || 0)) : Math.max(1, Number(item.quantity || 1));
                const isModified = hasDraft && qty !== Number(item.quantity || 1);
                return { item, key, qty, isModified };
            }),
        [items, draftQtys]
    );

    const pendingUpdates = useMemo(() => {
        const map = {};
        for (const entry of effectiveItems) {
            if (entry.isModified) map[entry.key] = entry.qty;
        }
        return map;
    }, [effectiveItems]);

    const hasUnsavedChanges = Object.keys(pendingUpdates).length > 0;

    const previewSummary = useMemo(() => {
        let count = 0;
        let netSub = 0;
        let total = 0;
        for (const { item, qty } of effectiveItems) {
            if (qty <= 0) continue;
            const rawUnit = Number(item.sale_price ?? item.price ?? 0);
            const unit = !isNaN(rawUnit) ? Math.max(0, rawUnit) : 0;
            const lineTotal = unit * qty;
            const taxRate = Number(item.tax_percent || 0);
            const netBase = taxRate > 0 ? lineTotal / (1 + taxRate / 100) : lineTotal;
            count += qty;
            netSub += netBase;
            total += lineTotal;
        }
        return {
            itemCount: count,
            subtotal: netSub,
            taxTotal: total - netSub,
            grandTotal: total,
        };
    }, [effectiveItems]);

    const getMaxQtyForEntry = (entryKey, targetItem) => {
        const rawStock = targetItem?.total_stock;
        const totalStock =
            rawStock !== undefined && rawStock !== null && rawStock !== ""
                ? Math.max(0, Number(rawStock))
                : null;
        if (totalStock === null) return { totalStock: null, maxQty: null };
        const otherQty = effectiveItems
            .filter((e) => e.key !== entryKey && Number(e.item.product_id) === Number(targetItem.product_id))
            .reduce((sum, e) => sum + Math.max(0, Number(e.qty || 0)), 0);
        return { totalStock, maxQty: Math.max(0, totalStock - otherQty) };
    };

    const adjustDraftQty = (key, currentQty, delta, targetItem) => {
        setSavedNotice(false);
        clearStockError?.();
        const { totalStock, maxQty } = getMaxQtyForEntry(key, targetItem);
        if (delta > 0 && maxQty !== null && currentQty >= maxQty) {
            setLimitNotice(`Only ${totalStock} unit(s) available in stock for "${targetItem.product_name}".`);
            return;
        }
        setLimitNotice(null);
        let nextQty = Math.max(0, currentQty + delta);
        if (maxQty !== null && nextQty > maxQty) nextQty = maxQty;
        setDraftQtys((prev) => ({ ...prev, [key]: nextQty }));
    };

    const handleSaveSingle = async (key, qty) => {
        setSaving(true);
        try {
            const ok = await saveQuantities({ [key]: qty });
            if (ok) {
                setDraftQtys((prev) => {
                    const next = { ...prev };
                    delete next[key];
                    return next;
                });
                setSavedNotice(true);
                setLimitNotice(null);
            }
        } finally {
            setSaving(false);
        }
    };

    const handleSaveAll = async () => {
        if (!hasUnsavedChanges) return;
        setSaving(true);
        try {
            const ok = await saveQuantities(pendingUpdates);
            if (ok) {
                setDraftQtys({});
                setSavedNotice(true);
                setLimitNotice(null);
            }
        } finally {
            setSaving(false);
        }
    };

    const handleCheckout = async () => {
        if (hasUnsavedChanges) {
            setSaving(true);
            try {
                await saveQuantities(pendingUpdates);
                setDraftQtys({});
            } finally {
                setSaving(false);
            }
        }
        router.push("/checkout");
    };

    if (!isLoggedIn || !user) {
        return (
            <div className="bg-cream min-vh-100 py-5">
                <div className="container py-4">
                    <div className="row justify-content-center">
                        <div className="col-12 col-md-8 col-lg-6 text-center">
                            <div className="bg-white rounded-4 shadow-sm border p-4 p-md-5">
                                <div
                                    className="rounded-circle d-inline-flex align-items-center justify-content-center bg-light text-navy mb-3"
                                    style={{ width: "70px", height: "70px" }}
                                >
                                    <Lock size={32} className="text-danger" />
                                </div>
                                <h3 className="fw-bold text-navy mb-2 display-font">SIGN IN TO ACCESS CART</h3>
                                <p className="text-secondary small mb-4">
                                    Shopping cart and checkout features are available exclusively for logged-in users. Please sign in to view your cart items or add gear.
                                </p>
                                <div className="d-flex flex-wrap justify-content-center gap-2">
                                    <Link href="/login?tab=public&redirect=/cart" className="btn btn-navy px-4 py-2 rounded-pill fw-semibold">
                                        Sign In as Public User
                                    </Link>
                                    <Link href="/login?tab=academy&redirect=/cart" className="btn btn-outline-dark px-4 py-2 rounded-pill fw-semibold">
                                        Academy Member Sign In
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-cream min-vh-100 py-5">
            <div className="container py-3">
                {/* Header breadcrumb */}
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
                    <div>
                        <div className="d-flex align-items-center gap-2 small text-muted mb-1">
                            <Link href="/shop" className="text-decoration-none text-muted d-flex align-items-center gap-1 hover-navy">
                                <ArrowLeft size={14} /> Back to Store
                            </Link>
                            <span>/</span>
                            <span className="text-navy fw-semibold">Shopping Cart</span>
                        </div>
                        <h2 className="display-font fw-bold text-navy mb-0">SHOPPING CART</h2>
                    </div>

                    {items.length > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setDraftQtys({});
                                clearCart();
                            }}
                            className="btn btn-outline-danger btn-sm rounded-pill px-3 py-1.5 fw-semibold d-flex align-items-center gap-1.5"
                        >
                            <Trash2 size={14} /> Clear Cart
                        </button>
                    )}
                </div>

                {(limitNotice || stockError) && (
                    <div className="alert alert-warning rounded-4 d-flex align-items-center gap-2 mb-3">
                        <span>{limitNotice || stockError}</span>
                    </div>
                )}

                {savedNotice && !hasUnsavedChanges && (
                    <div className="alert alert-success rounded-4 d-flex align-items-center gap-2 mb-3">
                        <Check size={16} />
                        <span>Cart item quantities updated and saved.</span>
                    </div>
                )}

                {items.length === 0 ? (
                    /* Empty State */
                    <div className="card border-0 shadow-sm rounded-4 p-5 text-center my-4 bg-white">
                        <div
                            className="rounded-circle d-inline-flex align-items-center justify-content-center mx-auto mb-3"
                            style={{
                                width: "90px",
                                height: "90px",
                                background: "rgba(10, 25, 47, 0.05)",
                                color: "var(--navy)",
                            }}
                        >
                            <ShoppingCart size={42} strokeWidth={1.5} />
                        </div>
                        <h3 className="fw-bold text-navy mb-2 display-font">YOUR CART IS EMPTY</h3>
                        <p className="text-muted small mx-auto mb-4" style={{ maxWidth: "420px" }}>
                            Looks like you haven&apos;t added any cricket gear or academy merchandise to your cart yet.
                        </p>
                        <div>
                            <Link
                                href="/shop"
                                className="btn btn-navy px-4 py-2.5 rounded-pill fw-semibold d-inline-flex align-items-center gap-2 shadow-sm"
                            >
                                <ShoppingBag size={18} /> Explore CST Cricket Store
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div className="row g-4">
                        {/* Cart Items List */}
                        <div className="col-12 col-lg-8">
                            <div className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white mb-3">
                                <div className="card-header bg-white border-bottom py-3 px-4 d-flex justify-content-between align-items-center">
                                    <span className="fw-bold text-navy">Items in Cart ({previewSummary.itemCount})</span>
                                    <span className="small text-muted">Price</span>
                                </div>

                                <div className="divide-y">
                                    {effectiveItems.map(({ item, key: itemKey, qty, isModified }) => {
                                        const rawUnit = Number(item.sale_price ?? item.price ?? 0);
                                        const unitPrice = !isNaN(rawUnit) ? Math.max(0, rawUnit) : 0;
                                        const itemTotal = unitPrice * qty;
                                        const sizeList = String(item.available_sizes || "").split(",").map((s) => s.trim()).filter(Boolean);
                                        const variantList = String(item.available_colors || "").split(",").map((s) => s.trim()).filter(Boolean);
                                        const { totalStock, maxQty } = getMaxQtyForEntry(itemKey, item);
                                        const atStockCap = maxQty !== null && qty >= maxQty;

                                        return (
                                            <div
                                                key={itemKey}
                                                className={`p-3 p-md-4 border-bottom d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 ${
                                                    isModified ? "bg-warning-subtle" : ""
                                                }`}
                                            >
                                                {/* Left: Image & Name */}
                                                <div className="d-flex align-items-center gap-3">
                                                    <div
                                                        className="rounded-3 overflow-hidden bg-light border flex-shrink-0 d-flex align-items-center justify-content-center"
                                                        style={{ width: "80px", height: "80px" }}
                                                    >
                                                        {item.image ? (
                                                            <img
                                                                src={item.image}
                                                                alt={item.product_name}
                                                                className="w-100 h-100 object-fit-cover"
                                                            />
                                                        ) : (
                                                            <ShoppingBag size={28} className="text-muted" />
                                                        )}
                                                    </div>

                                                    <div>
                                                        <Link
                                                            href={`/shop/${item.slug || `product-${item.product_id}`}`}
                                                            className="text-decoration-none fw-bold text-navy d-block mb-1 hover-teal"
                                                        >
                                                            {item.product_name}
                                                        </Link>
                                                        {item.product_code && (
                                                            <div className="small text-muted mb-1">
                                                                SKU: <span className="fw-semibold">{item.product_code}</span>
                                                            </div>
                                                        )}
                                                        {(sizeList.length > 0 || variantList.length > 0 || item.selected_size || item.selected_variant) && (
                                                            <div className="d-flex flex-wrap align-items-center gap-2 mb-1.5">
                                                                {sizeList.length > 0 ? (
                                                                    <select
                                                                        className="form-select form-select-sm w-auto"
                                                                        value={item.selected_size || ""}
                                                                        onChange={(e) => updateVariant(itemKey, { selected_size: e.target.value })}
                                                                        aria-label="Select size"
                                                                    >
                                                                        {sizeList.map((sz) => (
                                                                            <option key={sz} value={sz}>Size: {sz}</option>
                                                                        ))}
                                                                    </select>
                                                                ) : item.selected_size ? (
                                                                    <span className="badge bg-light text-navy border">Size: {item.selected_size}</span>
                                                                ) : null}
                                                                {variantList.length > 0 ? (
                                                                    <select
                                                                        className="form-select form-select-sm w-auto"
                                                                        value={item.selected_variant || ""}
                                                                        onChange={(e) => updateVariant(itemKey, { selected_variant: e.target.value })}
                                                                        aria-label="Select variant"
                                                                    >
                                                                        {variantList.map((vr) => (
                                                                            <option key={vr} value={vr}>{vr}</option>
                                                                        ))}
                                                                    </select>
                                                                ) : item.selected_variant ? (
                                                                    <span className="badge bg-light text-navy border">{item.selected_variant}</span>
                                                                ) : null}
                                                            </div>
                                                        )}
                                                        <div className="d-flex align-items-center gap-2 small">
                                                            <span className="fw-bold text-navy">
                                                                ₹{unitPrice.toLocaleString("en-IN")}
                                                            </span>
                                                            {item.sale_price && (
                                                                <span className="text-muted text-decoration-line-through">
                                                                    ₹{Number(item.price).toLocaleString("en-IN")}
                                                                </span>
                                                            )}
                                                            {item.tax_percent > 0 && (
                                                                <span className="badge bg-light text-muted border">
                                                                    +{item.tax_percent}% GST
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Right: Quantity Stepper & Subtotal */}
                                                <div className="d-flex align-items-center flex-wrap justify-content-between justify-content-sm-end gap-3 mt-2 mt-sm-0">
                                                    <div className="d-flex flex-column align-items-center gap-1">
                                                        <div className="d-flex align-items-center border rounded-pill bg-light p-1">
                                                            <button
                                                                type="button"
                                                                disabled={saving || qty <= 0}
                                                                onClick={() => adjustDraftQty(itemKey, qty, -1, item)}
                                                                className="btn btn-sm btn-light rounded-circle p-1 d-flex align-items-center justify-content-center"
                                                                style={{ width: "28px", height: "28px" }}
                                                                aria-label="Decrease quantity"
                                                            >
                                                                <Minus size={14} />
                                                            </button>
                                                            <span
                                                                className="px-3 fw-bold small text-navy text-center"
                                                                style={{ minWidth: "36px" }}
                                                            >
                                                                {qty}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                disabled={saving || atStockCap}
                                                                onClick={() => adjustDraftQty(itemKey, qty, 1, item)}
                                                                className="btn btn-sm btn-light rounded-circle p-1 d-flex align-items-center justify-content-center"
                                                                style={{ width: "28px", height: "28px" }}
                                                                aria-label="Increase quantity"
                                                            >
                                                                <Plus size={14} />
                                                            </button>
                                                        </div>
                                                        {totalStock !== null && (
                                                            <span className="text-muted" style={{ fontSize: "0.72rem" }}>
                                                                {atStockCap ? `Max ${totalStock} stock` : `Stock: ${totalStock}`}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {isModified && (
                                                        <button
                                                            type="button"
                                                            disabled={saving}
                                                            onClick={() => handleSaveSingle(itemKey, qty)}
                                                            className="btn btn-success btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-1"
                                                        >
                                                            <Save size={13} />
                                                            <span>{qty === 0 ? "Save (Remove)" : "Save"}</span>
                                                        </button>
                                                    )}

                                                    <div className="text-end" style={{ minWidth: "85px" }}>
                                                        <div className="fw-bold text-navy">
                                                            {qty === 0 ? (
                                                                <span className="text-danger small">Remove</span>
                                                            ) : (
                                                                `₹${itemTotal.toLocaleString("en-IN")}`
                                                            )}
                                                        </div>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        disabled={saving}
                                                        onClick={() => removeFromCart(itemKey)}
                                                        className="btn btn-outline-danger btn-sm rounded-circle p-1.5 d-flex align-items-center justify-content-center"
                                                        title="Remove product"
                                                        aria-label="Remove item"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="p-3 bg-light d-flex flex-wrap justify-content-between align-items-center gap-2">
                                    <Link
                                        href="/shop"
                                        className="btn btn-outline-navy btn-sm rounded-pill px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1"
                                    >
                                        <ArrowLeft size={14} /> Continue Shopping
                                    </Link>
                                    <div className="small text-muted">
                                        <span className="badge bg-success-subtle text-success border border-success-subtle me-1">Free</span>
                                        Academy Branch Pickup available across all branches
                                    </div>
                                </div>
                            </div>

                            {/* Trust badges strip */}
                            <div className="row g-2 text-center">
                                <div className="col-12 col-md-4">
                                    <div className="card border-0 shadow-sm rounded-4 p-3 bg-white h-100">
                                        <div className="text-success mb-2">
                                            <ShieldCheck size={24} className="mx-auto" />
                                        </div>
                                        <div className="fw-bold text-navy small">100% Genuine Gear</div>
                                        <div className="text-muted extra-small" style={{ fontSize: "0.75rem" }}>
                                            Direct from official academy manufacturers
                                        </div>
                                    </div>
                                </div>
                                <div className="col-12 col-md-4">
                                    <div className="card border-0 shadow-sm rounded-4 p-3 bg-white h-100">
                                        <div className="text-info mb-2">
                                            <Building2 size={24} className="mx-auto" />
                                        </div>
                                        <div className="fw-bold text-navy small">Estimated Delivery</div>
                                        <div className="text-muted extra-small" style={{ fontSize: "0.75rem" }}>
                                            Ready in 3–5 Working Days (excl. Sundays &amp; holidays)
                                        </div>
                                    </div>
                                </div>
                                <div className="col-12 col-md-4">
                                    <div className="card border-0 shadow-sm rounded-4 p-3 bg-white h-100">
                                        <div className="text-warning mb-2">
                                            <RotateCcw size={24} className="mx-auto" />
                                        </div>
                                        <div className="fw-bold text-navy small">Easy Exchanges</div>
                                        <div className="text-muted extra-small" style={{ fontSize: "0.75rem" }}>
                                            Hassle-free sizing exchanges at branches
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Order Summary Sidebar */}
                        <div className="col-12 col-lg-4">
                            <div className="card border-0 shadow-sm rounded-4 p-4 bg-white sticky-top" style={{ top: "100px" }}>
                                <h4 className="fw-bold text-navy mb-3 display-font">PRICE DETAILS</h4>

                                {hasUnsavedChanges && (
                                    <div className="d-flex align-items-center gap-2 mb-3">
                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={handleSaveAll}
                                            className="btn btn-success btn-sm rounded-pill fw-bold flex-grow-1 py-2 d-inline-flex align-items-center justify-content-center gap-1.5"
                                        >
                                            <Save size={15} />
                                            <span>{saving ? "Saving..." : "Save Changes"}</span>
                                        </button>
                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={() => setDraftQtys({})}
                                            className="btn btn-outline-secondary btn-sm rounded-pill py-2 px-2.5"
                                            title="Discard unsaved quantity edits"
                                        >
                                            <RotateCcw size={14} />
                                        </button>
                                    </div>
                                )}

                                <div className="d-flex justify-content-between py-2 border-bottom">
                                    <span className="text-muted">Price ({previewSummary.itemCount} {previewSummary.itemCount === 1 ? "item" : "items"})</span>
                                    <span className="fw-semibold text-navy">₹{Math.round(previewSummary.grandTotal).toLocaleString("en-IN")}</span>
                                </div>

                                <div className="d-flex justify-content-between py-2 border-bottom">
                                    <span className="text-muted">Net Base Amount</span>
                                    <span className="fw-semibold text-navy">₹{Math.round(previewSummary.subtotal).toLocaleString("en-IN")}</span>
                                </div>

                                <div className="d-flex justify-content-between py-2 border-bottom">
                                    <span className="text-muted">Taxes &amp; GST (Included)</span>
                                    <span className="fw-semibold text-success">
                                        {previewSummary.taxTotal > 0 ? `+₹${Math.round(previewSummary.taxTotal).toLocaleString("en-IN")}` : "Included"}
                                    </span>
                                </div>

                                <div className="d-flex justify-content-between py-2 border-bottom">
                                    <span className="text-muted">Branch Pickup Fee</span>
                                    <span className="text-success fw-bold">FREE</span>
                                </div>

                                <div className="d-flex justify-content-between py-3 my-2 border-bottom">
                                    <span className="fw-bold text-navy fs-5">Total Amount</span>
                                    <span className="fw-bold text-navy fs-5" style={{ color: "#062f38" }}>
                                        ₹{Math.round(previewSummary.grandTotal).toLocaleString("en-IN")}
                                    </span>
                                </div>

                                <div className="small text-success fw-semibold mb-4 d-flex align-items-center gap-1.5">
                                    <CheckCircle2 size={15} />
                                    <span>Inclusive of all taxes &amp; GST</span>
                                </div>

                                <button
                                    type="button"
                                    disabled={saving || previewSummary.itemCount <= 0}
                                    onClick={handleCheckout}
                                    className="btn btn-navy w-100 py-3 rounded-pill fw-bold d-flex align-items-center justify-content-center gap-2 shadow-sm text-uppercase"
                                    style={{ letterSpacing: "0.5px" }}
                                >
                                    <span>{hasUnsavedChanges ? "Save & Proceed to Checkout" : "Proceed to Checkout"}</span>
                                    <ArrowRight size={18} />
                                </button>

                                <div className="mt-3 text-center">
                                    <span className="small text-muted d-inline-flex align-items-center gap-1">
                                        <ShieldCheck size={14} className="text-success" />
                                        Safe &amp; Secure 256-bit Encrypted Checkout
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
