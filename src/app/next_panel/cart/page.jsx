"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowRight,
    Check,
    CheckCircle2,
    Minus,
    Package,
    Plus,
    RotateCcw,
    Save,
    ShieldCheck,
    ShoppingBag,
    ShoppingCart,
    Store,
    Trash2,
    Truck,
} from "lucide-react";
import { makeCartItemKey, useCart } from "../../(website)/components/cart/CartContext";

function formatCurrency(val) {
    const num = Number(val || 0);
    return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function PanelCartPage() {
    const router = useRouter();
    const {
        items,
        loading,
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

    return (
        <div className="container-fluid py-3 px-3 px-md-4">
            {/* Hero Banner */}
            <div
                className="rounded-4 p-4 mb-4 text-white shadow-sm d-flex flex-wrap align-items-center justify-content-between gap-3"
                style={{ background: "linear-gradient(135deg, #071E26 0%, #063D43 60%, #00A88F 100%)" }}
            >
                <div>
                    <div
                        className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill mb-2 small fw-semibold"
                        style={{ background: "rgba(255,255,255,0.14)" }}
                    >
                        <ShoppingCart size={14} /> My Shopping Cart ({previewSummary.itemCount} {previewSummary.itemCount === 1 ? "item" : "items"})
                    </div>
                    <h3 className="fw-bold mb-1">My Cart</h3>
                    <p className="mb-0 small opacity-75">
                        Review your selected cricket gear, adjust quantities or variants, save changes, and proceed to checkout.
                    </p>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <Link
                        href="/shop"
                        className="btn btn-light btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-2"
                    >
                        <Store size={14} /> Browse Pro Shop
                    </Link>
                    <Link
                        href="/next_panel/my-orders"
                        className="btn btn-outline-light btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-2"
                    >
                        <ShoppingBag size={14} /> My Orders
                    </Link>
                    {items.length > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setDraftQtys({});
                                clearCart();
                            }}
                            className="btn btn-danger btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-2"
                        >
                            <Trash2 size={14} /> Clear Cart
                        </button>
                    )}
                </div>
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

            {loading && items.length === 0 ? (
                <div className="card border-0 shadow-sm rounded-4 bg-white p-5 text-center">
                    <div className="spinner-border text-primary spinner-border-sm me-2" />
                    <span className="text-muted">Loading your cart items...</span>
                </div>
            ) : items.length === 0 ? (
                <div className="card border-0 shadow-sm rounded-4 bg-white p-5 text-center">
                    <div
                        className="rounded-circle d-inline-flex align-items-center justify-content-center mx-auto mb-3"
                        style={{
                            width: "84px",
                            height: "84px",
                            background: "rgba(7, 30, 38, 0.06)",
                            color: "#071E26",
                        }}
                    >
                        <ShoppingCart size={38} strokeWidth={1.6} />
                    </div>
                    <h4 className="fw-bold text-dark mb-2">Your Cart Is Empty</h4>
                    <p className="text-muted small mx-auto mb-4" style={{ maxWidth: "430px" }}>
                        You haven&apos;t added any bats, balls, pads, gloves, or academy jerseys to your cart yet.
                    </p>
                    <div className="d-flex flex-wrap justify-content-center gap-2">
                        <Link
                            href="/shop"
                            className="btn rounded-pill px-4 py-2 fw-semibold text-white d-inline-flex align-items-center gap-2"
                            style={{ backgroundColor: "#071E26" }}
                        >
                            <Store size={16} /> Explore CST Pro Shop
                        </Link>
                        <Link
                            href="/next_panel/my-orders"
                            className="btn btn-outline-secondary rounded-pill px-4 py-2 fw-semibold d-inline-flex align-items-center gap-2"
                        >
                            <Package size={16} /> View My Orders
                        </Link>
                    </div>
                </div>
            ) : (
                <div className="row g-4">
                    {/* Cart Items */}
                    <div className="col-12 col-lg-8">
                        <div className="card border-0 shadow-sm rounded-4 bg-white overflow-hidden">
                            <div className="card-header bg-white border-bottom py-3 px-4 d-flex justify-content-between align-items-center">
                                <span className="fw-bold text-dark">
                                    Cart Items ({previewSummary.itemCount})
                                </span>
                                <span className="small text-muted">Subtotal</span>
                            </div>

                            <div>
                                {effectiveItems.map(({ item, key, qty, isModified }) => {
                                    const rawUnit = Number(item.sale_price ?? item.price ?? 0);
                                    const unitPrice = !isNaN(rawUnit) ? Math.max(0, rawUnit) : 0;
                                    const lineTotal = unitPrice * qty;
                                    const { totalStock, maxQty } = getMaxQtyForEntry(key, item);
                                    const atStockCap = maxQty !== null && qty >= maxQty;
                                    const sizeList = String(item.available_sizes || "")
                                        .split(",")
                                        .map((s) => s.trim())
                                        .filter(Boolean);
                                    const variantList = String(item.available_colors || "")
                                        .split(",")
                                        .map((s) => s.trim())
                                        .filter(Boolean);

                                    return (
                                        <div
                                            key={key}
                                            className={`p-3 p-md-4 border-bottom d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 ${
                                                isModified ? "bg-warning-subtle" : ""
                                            }`}
                                        >
                                            <div className="d-flex align-items-center gap-3 min-w-0">
                                                <div
                                                    className="rounded-3 overflow-hidden bg-light border flex-shrink-0 d-flex align-items-center justify-content-center"
                                                    style={{ width: "76px", height: "76px" }}
                                                >
                                                    {item.image ? (
                                                        <img
                                                            src={item.image}
                                                            alt={item.product_name}
                                                            className="w-100 h-100 object-fit-cover"
                                                        />
                                                    ) : (
                                                        <ShoppingBag size={26} className="text-muted" />
                                                    )}
                                                </div>

                                                <div className="min-w-0">
                                                    <Link
                                                        href={`/shop/${item.slug || `product-${item.product_id}`}`}
                                                        className="text-decoration-none fw-bold text-dark d-block mb-1"
                                                    >
                                                        {item.product_name}
                                                    </Link>
                                                    {item.product_code && (
                                                        <div className="small text-muted mb-1">
                                                            SKU: <span className="fw-semibold">{item.product_code}</span>
                                                        </div>
                                                    )}
                                                    {(sizeList.length > 0 || variantList.length > 0 || item.selected_size || item.selected_variant) && (
                                                        <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                                            {sizeList.length > 0 ? (
                                                                <select
                                                                    className="form-select form-select-sm w-auto"
                                                                    value={item.selected_size || ""}
                                                                    onChange={(e) => updateVariant(key, { selected_size: e.target.value })}
                                                                    aria-label="Select size"
                                                                >
                                                                    {sizeList.map((sz) => (
                                                                        <option key={sz} value={sz}>Size: {sz}</option>
                                                                    ))}
                                                                </select>
                                                            ) : item.selected_size ? (
                                                                <span className="badge bg-light text-dark border">
                                                                    Size: {item.selected_size}
                                                                </span>
                                                            ) : null}
                                                            {variantList.length > 0 ? (
                                                                <select
                                                                    className="form-select form-select-sm w-auto"
                                                                    value={item.selected_variant || ""}
                                                                    onChange={(e) => updateVariant(key, { selected_variant: e.target.value })}
                                                                    aria-label="Select variant"
                                                                >
                                                                    {variantList.map((cl) => (
                                                                        <option key={cl} value={cl}>{cl}</option>
                                                                    ))}
                                                                </select>
                                                            ) : item.selected_variant ? (
                                                                <span className="badge bg-light text-dark border">
                                                                    {item.selected_variant}
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                    )}
                                                    <div className="small fw-semibold text-secondary">
                                                        Unit Price: {formatCurrency(unitPrice)}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="d-flex align-items-center flex-wrap justify-content-between justify-content-sm-end gap-2.5 flex-shrink-0">
                                                <div className="d-flex flex-column align-items-end gap-1">
                                                    <div className="d-flex align-items-center border rounded-pill bg-light px-1 py-0.5">
                                                        <button
                                                            type="button"
                                                            disabled={saving || qty <= 0}
                                                            onClick={() => adjustDraftQty(key, qty, -1, item)}
                                                            className="btn btn-sm btn-link text-dark p-1 text-decoration-none"
                                                            aria-label="Decrease quantity"
                                                        >
                                                            <Minus size={14} />
                                                        </button>
                                                        <span className="px-2 fw-bold text-dark" style={{ fontSize: "0.9rem" }}>
                                                            {qty}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            disabled={saving || atStockCap}
                                                            onClick={() => adjustDraftQty(key, qty, 1, item)}
                                                            className="btn btn-sm btn-link text-dark p-1 text-decoration-none"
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
                                                        onClick={() => handleSaveSingle(key, qty)}
                                                        className="btn btn-success btn-sm rounded-pill px-2.5 fw-semibold d-inline-flex align-items-center gap-1"
                                                    >
                                                        <Save size={13} />
                                                        <span>{qty === 0 ? "Save (Remove)" : "Save"}</span>
                                                    </button>
                                                )}

                                                <div className="fw-bold text-dark text-end" style={{ minWidth: "74px" }}>
                                                    {qty === 0 ? (
                                                        <span className="text-danger small">Remove</span>
                                                    ) : (
                                                        formatCurrency(lineTotal)
                                                    )}
                                                </div>

                                                <button
                                                    type="button"
                                                    disabled={saving}
                                                    onClick={() => removeFromCart(key)}
                                                    className="btn btn-sm btn-outline-danger rounded-circle p-1.5"
                                                    title="Remove item"
                                                    aria-label="Remove item"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Summary Column */}
                    <div className="col-12 col-lg-4">
                        <div className="card border-0 shadow-sm rounded-4 bg-white p-4">
                            <h5 className="fw-bold text-dark mb-3">Order Summary</h5>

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

                            <div className="d-flex justify-content-between small mb-2">
                                <span className="text-muted">Items ({previewSummary.itemCount})</span>
                                <span className="fw-semibold text-dark">{formatCurrency(previewSummary.grandTotal)}</span>
                            </div>
                            <div className="d-flex justify-content-between small mb-2">
                                <span className="text-muted">Net Base Amount</span>
                                <span className="fw-semibold text-dark">{formatCurrency(previewSummary.subtotal)}</span>
                            </div>
                            <div className="d-flex justify-content-between small mb-2">
                                <span className="text-muted">Taxes &amp; GST (Included)</span>
                                <span className="fw-semibold text-success">
                                    {previewSummary.taxTotal > 0 ? `+${formatCurrency(previewSummary.taxTotal)}` : "Included"}
                                </span>
                            </div>
                            <div className="d-flex justify-content-between small mb-3">
                                <span className="text-muted">Academy Branch Collection</span>
                                <span className="fw-semibold text-success">FREE</span>
                            </div>

                            <hr className="my-2" />

                            <div className="d-flex justify-content-between align-items-center my-3">
                                <span className="fw-bold text-dark">Total Payable</span>
                                <span className="fs-5 fw-bold" style={{ color: "#00A88F" }}>
                                    {formatCurrency(previewSummary.grandTotal)}
                                </span>
                            </div>

                            <div className="p-3 rounded-3 bg-light border small mb-3">
                                <div className="fw-semibold text-dark d-flex align-items-center gap-2 mb-1">
                                    <Truck size={15} style={{ color: "#00A88F" }} />
                                    Estimated Delivery: 3–5 Working Days
                                </div>
                                <div className="text-muted">
                                    Pay at your Academy Branch counter (Cash/UPI) or via official Super Admin UPI QR during checkout.
                                </div>
                            </div>

                            <button
                                type="button"
                                disabled={saving || previewSummary.itemCount <= 0}
                                onClick={handleCheckout}
                                className="btn w-100 rounded-pill py-2.5 fw-bold text-white d-inline-flex align-items-center justify-content-center gap-2 shadow-sm mb-2"
                                style={{ backgroundColor: "#071E26" }}
                            >
                                <span>{hasUnsavedChanges ? "Save & Proceed to Checkout" : "Proceed to Checkout"}</span>
                                <ArrowRight size={16} />
                            </button>

                            <div className="d-flex align-items-center justify-content-center gap-2 text-muted small mt-2">
                                <ShieldCheck size={14} className="text-success" />
                                <span>Verified CST Sports Inventory</span>
                                <CheckCircle2 size={14} className="text-success" />
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
