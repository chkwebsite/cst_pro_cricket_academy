"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Minus, Package, Plus, RotateCcw, Save, ShoppingBag, Trash2, X } from "lucide-react";
import { useCart, makeCartItemKey } from "./CartContext";
import { useUser } from "@/app/next_panel/components/UserContext";

export default function CartDrawer() {
    const router = useRouter();
    const { isLoggedIn, user } = useUser();
    const {
        items,
        drawerOpen,
        setDrawerOpen,
        saveQuantities,
        removeFromCart,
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

    if (!isLoggedIn || !user || !drawerOpen) return null;

    const closeDrawer = () => {
        setDraftQtys({});
        setSavedNotice(false);
        setLimitNotice(null);
        clearStockError?.();
        setDrawerOpen(false);
    };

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

    const handleResetDrafts = () => {
        setDraftQtys({});
        setSavedNotice(false);
    };

    const handleCheckoutClick = async () => {
        if (hasUnsavedChanges) {
            setSaving(true);
            try {
                await saveQuantities(pendingUpdates);
                setDraftQtys({});
            } finally {
                setSaving(false);
            }
        }
        closeDrawer();
        router.push("/checkout");
    };

    return (
        <>
            {/* Backdrop */}
            <div
                className="position-fixed top-0 start-0 w-100 h-100 bg-dark bg-opacity-50"
                style={{ zIndex: 1060 }}
                onClick={closeDrawer}
            />

            {/* Offcanvas Drawer */}
            <div
                className="position-fixed top-0 end-0 h-100 bg-white shadow-lg d-flex flex-column"
                style={{
                    width: "100%",
                    maxWidth: "420px",
                    zIndex: 1065,
                }}
            >
                {/* Header */}
                <div className="p-3 border-bottom d-flex align-items-center justify-content-between" style={{ background: "#062f38", color: "#fff" }}>
                    <div className="d-flex align-items-center gap-2">
                        <ShoppingBag size={20} style={{ color: "#a4ff00" }} />
                        <h6 className="mb-0 fw-bold">Your Cart ({previewSummary.itemCount})</h6>
                    </div>
                    <button
                        type="button"
                        className="btn btn-link text-white p-0 text-decoration-none"
                        onClick={closeDrawer}
                        aria-label="Close cart"
                    >
                        <X size={22} />
                    </button>
                </div>

                {/* Items List */}
                <div className="flex-grow-1 overflow-y-auto overflow-x-hidden p-3">
                    {items.length === 0 ? (
                        <div className="text-center py-5 text-muted">
                            <ShoppingBag size={52} className="opacity-25 mb-3" />
                            <h6 className="fw-semibold text-secondary">Your Cart is Empty</h6>
                            <p className="small mb-4">Explore cricket bats, balls, kits and academy apparel in our store.</p>
                            <Link
                                href="/shop"
                                className="btn btn-outline-success btn-sm px-4"
                                onClick={closeDrawer}
                            >
                                Browse Pro Shop
                            </Link>
                        </div>
                    ) : (
                        <div className="d-flex flex-column gap-3">
                            {(limitNotice || stockError) && (
                                <div className="alert alert-warning py-2 px-2.5 small mb-0">
                                    {limitNotice || stockError}
                                </div>
                            )}
                            {effectiveItems.map(({ item, key, qty, isModified }) => {
                                const rawUnit = Number(item.sale_price ?? item.price ?? 0);
                                const unitPrice = !isNaN(rawUnit) ? Math.max(0, rawUnit) : 0;
                                const lineTotal = unitPrice * qty;
                                const { totalStock, maxQty } = getMaxQtyForEntry(key, item);
                                const atStockCap = maxQty !== null && qty >= maxQty;

                                return (
                                    <div
                                        key={key}
                                        className={`d-flex gap-2.5 p-2 rounded-3 border align-items-center ${
                                            isModified ? "bg-warning-subtle border-warning" : "bg-light"
                                        }`}
                                        style={{ minWidth: 0 }}
                                    >
                                        {/* Image */}
                                        <div
                                            className="rounded-3 bg-white border flex-shrink-0 d-flex align-items-center justify-content-center overflow-hidden"
                                            style={{ width: "58px", height: "58px" }}
                                        >
                                            {item.image ? (
                                                <img
                                                    src={item.image.trim()}
                                                    alt={item.product_name}
                                                    className="w-100 h-100 object-fit-cover"
                                                />
                                            ) : (
                                                <Package size={28} className="text-muted opacity-50" />
                                            )}
                                        </div>

                                        {/* Details */}
                                        <div className="flex-grow-1" style={{ minWidth: 0 }}>
                                            <div className="fw-bold text-dark text-truncate small">{item.product_name}</div>
                                            {(item.selected_size || item.selected_variant) && (
                                                <div className="d-flex flex-wrap gap-1 my-0.5">
                                                    {item.selected_size && (
                                                        <span className="badge bg-white text-secondary border" style={{ fontSize: "0.68rem" }}>
                                                            Size: {item.selected_size}
                                                        </span>
                                                    )}
                                                    {item.selected_variant && (
                                                        <span className="badge bg-white text-secondary border" style={{ fontSize: "0.68rem" }}>
                                                            {item.selected_variant}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            <div className="text-muted small">
                                                ₹{unitPrice.toLocaleString("en-IN")} each
                                            </div>

                                            {/* Quantity controls */}
                                            <div className="d-flex align-items-center flex-wrap gap-2 mt-1.5">
                                                <div className="btn-group btn-group-sm border rounded bg-white" role="group">
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-light border-0 py-0 px-2"
                                                        disabled={saving || qty <= 0}
                                                        onClick={() => adjustDraftQty(key, qty, -1, item)}
                                                        aria-label="Decrease quantity"
                                                    >
                                                        <Minus size={12} />
                                                    </button>
                                                    <span className="px-2 py-0 small fw-bold d-flex align-items-center">
                                                        {qty}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-light border-0 py-0 px-2"
                                                        disabled={saving || atStockCap}
                                                        onClick={() => adjustDraftQty(key, qty, 1, item)}
                                                        aria-label="Increase quantity"
                                                    >
                                                        <Plus size={12} />
                                                    </button>
                                                </div>

                                                {totalStock !== null && (
                                                    <span className="text-muted" style={{ fontSize: "0.7rem" }}>
                                                        {atStockCap ? `Max ${totalStock} stock` : `Stock: ${totalStock}`}
                                                    </span>
                                                )}

                                                {isModified && (
                                                    <button
                                                        type="button"
                                                        disabled={saving}
                                                        onClick={() => handleSaveSingle(key, qty)}
                                                        className="btn btn-success btn-sm py-0 px-2 fw-semibold d-inline-flex align-items-center gap-1"
                                                        style={{ fontSize: "0.75rem", height: "24px" }}
                                                    >
                                                        <Save size={11} />
                                                        <span>{qty === 0 ? "Save (Remove)" : "Save"}</span>
                                                    </button>
                                                )}

                                                <button
                                                    type="button"
                                                    className="btn btn-link text-danger p-0 ms-auto"
                                                    disabled={saving}
                                                    onClick={() => removeFromCart(key)}
                                                    title="Remove item"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Line Total */}
                                        <div className="text-end fw-bold text-dark small flex-shrink-0 text-nowrap">
                                            {qty === 0 ? (
                                                <span className="text-danger">Remove</span>
                                            ) : (
                                                `₹${lineTotal.toLocaleString("en-IN")}`
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer Summary */}
                {items.length > 0 && (
                    <div className="p-3 border-top bg-light">
                        {savedNotice && !hasUnsavedChanges && (
                            <div className="alert alert-success py-1.5 px-2.5 small d-flex align-items-center gap-1.5 mb-2">
                                <Check size={14} />
                                <span>Cart quantity changes saved.</span>
                            </div>
                        )}

                        {hasUnsavedChanges && (
                            <div className="d-flex align-items-center gap-2 mb-2.5">
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={handleSaveAll}
                                    className="btn btn-success btn-sm fw-bold flex-grow-1 py-2 d-flex align-items-center justify-content-center gap-1.5 shadow-sm"
                                >
                                    <Save size={15} />
                                    <span>{saving ? "Saving..." : "Save Changes"}</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={handleResetDrafts}
                                    className="btn btn-outline-secondary btn-sm py-2 px-2.5 d-flex align-items-center gap-1"
                                    title="Discard unsaved quantity edits"
                                >
                                    <RotateCcw size={14} />
                                </button>
                            </div>
                        )}

                        <div className="d-flex justify-content-between align-items-center mb-1 small">
                            <span className="text-muted">Item Subtotal (Net):</span>
                            <span className="fw-semibold text-dark">₹{Math.round(!isNaN(previewSummary.subtotal) ? previewSummary.subtotal : 0).toLocaleString("en-IN")}</span>
                        </div>
                        {previewSummary.taxTotal > 0 && (
                            <div className="d-flex justify-content-between align-items-center mb-1 small">
                                <span className="text-muted">Taxes &amp; GST (Included):</span>
                                <span className="fw-semibold text-success">+₹{Math.round(!isNaN(previewSummary.taxTotal) ? previewSummary.taxTotal : 0).toLocaleString("en-IN")}</span>
                            </div>
                        )}
                        <div className="d-flex justify-content-between align-items-center mb-2 small">
                            <span className="text-muted">Branch Pickup:</span>
                            <span className="fw-bold text-success">FREE</span>
                        </div>
                        <div className="d-flex justify-content-between align-items-center mb-1 fs-6">
                            <span className="fw-bold text-dark">Total Payable:</span>
                            <span className="fw-bold" style={{ color: "#062f38", fontSize: "1.2rem" }}>
                                ₹{Math.round(!isNaN(previewSummary.grandTotal) ? previewSummary.grandTotal : 0).toLocaleString("en-IN")}
                            </span>
                        </div>
                        <div className="extra-small text-muted text-end mb-3">
                            (Inclusive of all taxes)
                        </div>

                        <div className="d-grid gap-2">
                            <button
                                type="button"
                                disabled={saving || previewSummary.itemCount <= 0}
                                onClick={handleCheckoutClick}
                                className="btn fw-semibold py-2 d-flex align-items-center justify-content-center gap-2 shadow-sm text-white"
                                style={{ backgroundColor: "#063D43" }}
                            >
                                <span>{hasUnsavedChanges ? "Save & Proceed to Checkout" : "Proceed to Checkout"}</span>
                                <ArrowRight size={16} />
                            </button>
                            <Link
                                href="/cart"
                                className="btn btn-outline-secondary py-2 small fw-semibold"
                                onClick={closeDrawer}
                            >
                                View Cart Details
                            </Link>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
