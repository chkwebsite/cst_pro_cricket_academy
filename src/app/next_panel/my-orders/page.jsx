"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    AlertCircle,
    Calendar,
    CheckCircle2,
    Clock,
    CreditCard,
    Eye,
    Package,
    RefreshCw,
    Search,
    ShoppingBag,
    ShoppingCart,
    Store,
    Truck,
    X,
} from "lucide-react";
import Link from "next/link";
import { useUser } from "../components/UserContext";
import { useCart } from "../../(website)/components/cart/CartContext";
import Pagination from "../components/Pagination";

const ORDER_STATUS_BADGE = {
    Pending: "bg-warning-subtle text-warning-emphasis border border-warning-subtle",
    Confirmed: "bg-info-subtle text-info-emphasis border border-info-subtle",
    CONFIRMED: "bg-info-subtle text-info-emphasis border border-info-subtle",
    Processing: "bg-primary-subtle text-primary border border-primary-subtle",
    Ready: "bg-success-subtle text-success border border-success-subtle",
    Dispatched: "bg-primary-subtle text-primary border border-primary-subtle",
    Delivered: "bg-success text-white",
    Cancelled: "bg-danger-subtle text-danger border border-danger-subtle",
    Returned: "bg-secondary-subtle text-secondary border border-secondary-subtle",
};

const PAYMENT_STATUS_BADGE = {
    PENDING: "bg-warning-subtle text-warning-emphasis border border-warning-subtle",
    Pending: "bg-warning-subtle text-warning-emphasis border border-warning-subtle",
    PENDING_VERIFICATION: "bg-info-subtle text-info-emphasis border border-info-subtle",
    Partial: "bg-info-subtle text-info-emphasis border border-info-subtle",
    PAID: "bg-success-subtle text-success border border-success-subtle",
    Paid: "bg-success-subtle text-success border border-success-subtle",
    Success: "bg-success-subtle text-success border border-success-subtle",
    REJECTED: "bg-danger-subtle text-danger border border-danger-subtle",
    Failed: "bg-danger-subtle text-danger border border-danger-subtle",
    Refunded: "bg-secondary-subtle text-secondary border border-secondary-subtle",
};

function formatCustomerPayStatus(s) {
    const up = String(s || "PENDING").toUpperCase();
    if (up === "PAID" || up === "SUCCESS") return "PAID / CONFIRMED";
    if (up === "PENDING_VERIFICATION") return "PENDING VERIFICATION";
    return s || "PENDING";
}

function formatCurrency(val) {
    const num = Number(val || 0);
    return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function formatDate(val) {
    if (!val) return "—";
    const d = typeof val === "string" ? new Date(val.includes("T") ? val : `${val}T00:00:00`) : new Date(val);
    if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function MyOrdersPage() {
    const { user } = useUser();
    const { itemCount: cartItemCount } = useCart();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [paymentFilter, setPaymentFilter] = useState("");
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;

    const [selectedOrder, setSelectedOrder] = useState(null);
    const [orderItems, setOrderItems] = useState([]);
    const [orderPayments, setOrderPayments] = useState([]);
    const [orderHistory, setOrderHistory] = useState([]);
    const [loadingDetails, setLoadingDetails] = useState(false);

    const fetchOrders = useCallback(async () => {
        if (!user?.id) return;
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            params.set("scope", "mine");
            params.set("my_orders", "1");
            if (search.trim()) params.set("search", search.trim());
            if (statusFilter) params.set("order_status", statusFilter);
            if (paymentFilter) params.set("payment_status", paymentFilter);

            const res = await fetch(`/api/orders?${params.toString()}`);
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to load your orders.");
            }
            setOrders(Array.isArray(json.data) ? json.data : []);
        } catch (err) {
            setError(err.message || "Unable to load your orders.");
        } finally {
            setLoading(false);
        }
    }, [user?.id, search, statusFilter, paymentFilter]);

    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    useEffect(() => {
        setPage(1);
    }, [search, statusFilter, paymentFilter]);

    const openDetails = async (order) => {
        setSelectedOrder(order);
        setLoadingDetails(true);
        setOrderItems([]);
        setOrderPayments([]);
        setOrderHistory([]);
        try {
            const [itemsRes, payRes, histRes] = await Promise.all([
                fetch(`/api/order-items?order_id=${order.id}`),
                fetch(`/api/order-payments?order_id=${order.id}`),
                fetch(`/api/order-status-history?order_id=${order.id}`),
            ]);
            const [itemsJson, payJson, histJson] = await Promise.all([
                itemsRes.json().catch(() => ({ data: [] })),
                payRes.json().catch(() => ({ data: [] })),
                histRes.json().catch(() => ({ data: [] })),
            ]);
            if (itemsJson.success && Array.isArray(itemsJson.data)) setOrderItems(itemsJson.data);
            if (payJson.success && Array.isArray(payJson.data)) setOrderPayments(payJson.data);
            if (histJson.success && Array.isArray(histJson.data)) setOrderHistory(histJson.data);
        } catch (_) {
            /* non-fatal detail load */
        } finally {
            setLoadingDetails(false);
        }
    };

    const stats = useMemo(() => {
        const total = orders.length;
        const active = orders.filter((o) => ["Pending", "Confirmed", "Processing", "Ready", "Dispatched"].includes(o.order_status)).length;
        const delivered = orders.filter((o) => o.order_status === "Delivered").length;
        const spent = orders.filter((o) => o.order_status !== "Cancelled").reduce((sum, o) => sum + Number(o.grand_total || 0), 0);
        return { total, active, delivered, spent };
    }, [orders]);

    const totalPages = Math.ceil(orders.length / PAGE_SIZE) || 1;
    const pagedOrders = orders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return (
        <div className="container-fluid py-3 px-3 px-md-4">
            {/* Hero Banner */}
            <div
                className="rounded-4 p-4 mb-4 text-white shadow-sm d-flex flex-wrap align-items-center justify-content-between gap-3"
                style={{ background: "linear-gradient(135deg, #071E26 0%, #063D43 60%, #00A88F 100%)" }}
            >
                <div>
                    <div className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill mb-2 small fw-semibold" style={{ background: "rgba(255,255,255,0.14)" }}>
                        <ShoppingBag size={14} /> CST Pro Store &amp; Kits
                    </div>
                    <h3 className="fw-bold mb-1">My Orders</h3>
                    <p className="mb-0 small opacity-75">
                        Track your gear, training kit, and academy store orders, payments, and delivery status.
                    </p>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <Link
                        href="/next_panel/cart"
                        className="btn btn-outline-light btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-2"
                    >
                        <ShoppingCart size={14} />
                        My Cart ({cartItemCount})
                    </Link>
                    <Link
                        href="/shop"
                        className="btn btn-outline-light btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-2"
                    >
                        <Store size={14} />
                        Pro Shop
                    </Link>
                    <button
                        type="button"
                        className="btn btn-light btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-2"
                        onClick={fetchOrders}
                        disabled={loading}
                    >
                        <RefreshCw size={14} className={loading ? "spin" : ""} />
                        Refresh Orders
                    </button>
                </div>
            </div>

            {/* KPI Strip */}
            <div className="row g-3 mb-4">
                <div className="col-6 col-md-3">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-white">
                        <div className="card-body p-3">
                            <span className="text-muted small fw-semibold text-uppercase">Total Orders</span>
                            <div className="fs-4 fw-bold mt-1" style={{ color: "#071E26" }}>{stats.total}</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-md-3">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-white">
                        <div className="card-body p-3">
                            <span className="text-muted small fw-semibold text-uppercase">In Progress</span>
                            <div className="fs-4 fw-bold mt-1" style={{ color: "#063D43" }}>{stats.active}</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-md-3">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-white">
                        <div className="card-body p-3">
                            <span className="text-muted small fw-semibold text-uppercase">Delivered</span>
                            <div className="fs-4 fw-bold mt-1" style={{ color: "#00A88F" }}>{stats.delivered}</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-md-3">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-white">
                        <div className="card-body p-3">
                            <span className="text-muted small fw-semibold text-uppercase">Total Value</span>
                            <div className="fs-4 fw-bold mt-1" style={{ color: "#071E26" }}>{formatCurrency(stats.spent)}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="card border-0 shadow-sm rounded-4 mb-4 bg-white">
                <div className="card-body p-3">
                    <div className="row g-2 align-items-center">
                        <div className="col-12 col-md">
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-light border-end-0">
                                    <Search size={14} className="text-muted" />
                                </span>
                                <input
                                    type="text"
                                    className="form-control border-start-0"
                                    placeholder="Search order number or item..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="col-6 col-md-3">
                            <select
                                className="form-select form-select-sm"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                            >
                                <option value="">All Order Statuses</option>
                                {["Pending", "Confirmed", "Processing", "Ready", "Dispatched", "Delivered", "Cancelled", "Returned"].map((st) => (
                                    <option key={st} value={st}>{st}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-6 col-md-3">
                            <select
                                className="form-select form-select-sm"
                                value={paymentFilter}
                                onChange={(e) => setPaymentFilter(e.target.value)}
                            >
                                <option value="">All Payment Statuses</option>
                                {["PENDING_VERIFICATION", "PENDING", "PAID", "REJECTED", "Partial", "Failed", "Refunded"].map((ps) => (
                                    <option key={ps} value={ps}>{ps}</option>
                                ))}
                            </select>
                        </div>
                        {(search || statusFilter || paymentFilter) && (
                            <div className="col-12 col-md-auto text-end">
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger w-100"
                                    onClick={() => {
                                        setSearch("");
                                        setStatusFilter("");
                                        setPaymentFilter("");
                                    }}
                                >
                                    Clear
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {error && (
                <div className="alert alert-danger rounded-4 d-flex align-items-center gap-2 mb-4">
                    <AlertCircle size={18} />
                    <span>{error}</span>
                </div>
            )}

            {/* Orders Table / Responsive Cards */}
            <div className="card border-0 shadow-sm rounded-4 bg-white overflow-hidden">
                <div className="card-body p-0">
                    {loading ? (
                        <div className="text-center py-5">
                            <div className="spinner-border text-primary spinner-border-sm me-2" />
                            <span className="text-muted">Loading your orders...</span>
                        </div>
                    ) : pagedOrders.length === 0 ? (
                        <div className="text-center py-5 px-3">
                            <Package size={40} className="text-muted opacity-50 mb-2" />
                            <h5 className="fw-bold text-dark">No orders found</h5>
                            <p className="text-muted small mb-0">
                                Your pro store and academy kit purchases will appear here once placed.
                            </p>
                        </div>
                    ) : (
                        <div className="table-responsive">
                            <table className="table table-hover align-middle mb-0 table-mobile-cards">
                                <thead className="table-light">
                                    <tr>
                                        <th>Order ID</th>
                                        <th>Items / Kit Details</th>
                                        <th>Order Date</th>
                                        <th>Amount</th>
                                        <th>Payment</th>
                                        <th>Order Status</th>
                                        <th className="text-end">Details</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagedOrders.map((o) => (
                                        <tr key={o.id}>
                                            <td data-label="Order ID" className="fw-bold text-dark">
                                                #{o.order_no || `ORD-${o.id}`}
                                            </td>
                                            <td data-label="Items / Kit">
                                                <div className="fw-semibold text-dark text-truncate" style={{ maxWidth: "260px" }}>
                                                    {o.item_summary || o.academy_name || "Store Order"}
                                                </div>
                                                <small className="text-muted">
                                                    {o.item_count ? `${o.item_count} item(s)` : ""}
                                                    {o.fulfillment_type ? ` • ${o.fulfillment_type}` : ""}
                                                </small>
                                            </td>
                                            <td data-label="Order Date">
                                                <div>{formatDate(o.created_at)}</div>
                                                {o.estimated_delivery_date && (
                                                    <small className="text-muted">Est: {formatDate(o.estimated_delivery_date)}</small>
                                                )}
                                            </td>
                                            <td data-label="Amount" className="fw-bold" style={{ color: "#071E26" }}>
                                                {formatCurrency(o.grand_total)}
                                            </td>
                                            <td data-label="Payment">
                                                <span className={`badge rounded-pill ${PAYMENT_STATUS_BADGE[o.payment_status] || "bg-light text-dark border"}`}>
                                                    {formatCustomerPayStatus(o.payment_status)}
                                                </span>
                                                {(o.transaction_reference || o.utr_number) && (
                                                    <div className="extra-small text-muted font-monospace mt-1">
                                                        UTR: {o.transaction_reference || o.utr_number}
                                                    </div>
                                                )}
                                            </td>
                                            <td data-label="Status">
                                                <span className={`badge rounded-pill ${ORDER_STATUS_BADGE[o.order_status] || "bg-light text-dark border"}`}>
                                                    {o.order_status || "Pending"}
                                                </span>
                                            </td>
                                            <td data-label="Actions" className="text-end">
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-primary rounded-pill px-3 d-inline-flex align-items-center gap-1"
                                                    onClick={() => openDetails(o)}
                                                >
                                                    <Eye size={14} /> View
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
                {orders.length > PAGE_SIZE && (
                    <div className="card-footer bg-white border-top py-3 px-4">
                        <Pagination
                            currentPage={page}
                            totalPages={totalPages}
                            totalItems={orders.length}
                            itemsPerPage={PAGE_SIZE}
                            onPageChange={setPage}
                        />
                    </div>
                )}
            </div>

            {/* Order Detail Modal */}
            {selectedOrder && (
                <div className="modal fade show d-block" style={{ backgroundColor: "rgba(7,30,38,0.55)" }} role="dialog">
                    <div className="modal-dialog modal-lg modal-dialog-scrollable modal-dialog-centered">
                        <div className="modal-content border-0 rounded-4 shadow">
                            <div className="modal-header text-white border-0" style={{ background: "linear-gradient(135deg, #071E26, #063D43)" }}>
                                <div>
                                    <h5 className="modal-title fw-bold mb-0">
                                        Order #{selectedOrder.order_no || `ORD-${selectedOrder.id}`}
                                    </h5>
                                    <small className="opacity-75">
                                        Placed on {formatDate(selectedOrder.created_at)} • {selectedOrder.fulfillment_type || "Delivery"}
                                    </small>
                                </div>
                                <button
                                    type="button"
                                    className="btn-close btn-close-white"
                                    onClick={() => setSelectedOrder(null)}
                                    aria-label="Close"
                                />
                            </div>
                            <div className="modal-body p-4">
                                <div className="row g-3 mb-4">
                                    <div className="col-sm-4">
                                        <div className="p-3 rounded-3 bg-light border h-100">
                                            <div className="text-muted small fw-semibold">Grand Total</div>
                                            <div className="fs-5 fw-bold text-dark mt-1">{formatCurrency(selectedOrder.grand_total)}</div>
                                        </div>
                                    </div>
                                    <div className="col-sm-4">
                                        <div className="p-3 rounded-3 bg-light border h-100">
                                            <div className="text-muted small fw-semibold">Payment Status</div>
                                            <div className="mt-2">
                                                <span className={`badge rounded-pill ${PAYMENT_STATUS_BADGE[selectedOrder.payment_status] || "bg-secondary text-white"}`}>
                                                    {formatCustomerPayStatus(selectedOrder.payment_status)}
                                                </span>
                                            </div>
                                            {(selectedOrder.transaction_reference || selectedOrder.utr_number) && (
                                                <div className="small text-muted mt-1">
                                                    UTR: <code>{selectedOrder.transaction_reference || selectedOrder.utr_number}</code>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="col-sm-4">
                                        <div className="p-3 rounded-3 bg-light border h-100">
                                            <div className="text-muted small fw-semibold">Order Status</div>
                                            <div className="mt-2">
                                                <span className={`badge rounded-pill ${ORDER_STATUS_BADGE[selectedOrder.order_status] || "bg-secondary text-white"}`}>
                                                    {selectedOrder.order_status || "Pending"}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {String(selectedOrder.payment_status || "").toUpperCase() === "REJECTED" && (
                                    <div className="alert alert-danger rounded-3 mb-3 small">
                                        <strong>Payment Rejected:</strong> {selectedOrder.rejection_reason || "Please contact Super Admin / branch support."}
                                    </div>
                                )}

                                <div className="p-3 rounded-3 bg-light border mb-4 small d-flex flex-wrap justify-content-between gap-2">
                                    <div>
                                        <strong>Collection Branch:</strong> {selectedOrder.branch_name || "Academy Branch"} ({selectedOrder.academy_name || "CST"})
                                    </div>
                                    <div>
                                        <strong>Estimated Delivery ({selectedOrder.estimated_delivery_label || "3–5 Working Days"}):</strong>{" "}
                                        {selectedOrder.estimated_delivery_min_date && selectedOrder.estimated_delivery_max_date
                                            ? `${formatDate(selectedOrder.estimated_delivery_min_date)} – ${formatDate(selectedOrder.estimated_delivery_max_date)}`
                                            : formatDate(selectedOrder.estimated_delivery_date)}
                                    </div>
                                </div>

                                {loadingDetails ? (
                                    <div className="text-center py-4 text-muted">Loading order details...</div>
                                ) : (
                                    <>
                                        <h6 className="fw-bold text-dark mb-2 d-flex align-items-center gap-2">
                                            <Package size={16} style={{ color: "#00A88F" }} /> Items Purchased ({orderItems.length})
                                        </h6>
                                        <div className="table-responsive mb-4">
                                            <table className="table table-sm table-bordered align-middle mb-0">
                                                <thead className="table-light">
                                                    <tr>
                                                        <th>Item</th>
                                                        <th className="text-center">Qty</th>
                                                        <th className="text-end">Unit Price</th>
                                                        <th className="text-end">Line Total</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {orderItems.length === 0 ? (
                                                        <tr>
                                                            <td colSpan="4" className="text-center text-muted py-3">No line items recorded.</td>
                                                        </tr>
                                                    ) : (
                                                        orderItems.map((it) => (
                                                            <tr key={it.id}>
                                                                <td className="fw-semibold">{it.product_name || "Item"}</td>
                                                                <td className="text-center">{it.quantity || 1}</td>
                                                                <td className="text-end">{formatCurrency(it.unit_price)}</td>
                                                                <td className="text-end fw-bold">{formatCurrency(it.line_total)}</td>
                                                            </tr>
                                                        ))
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>

                                        {orderPayments.length > 0 && (
                                            <div className="mb-4">
                                                <h6 className="fw-bold text-dark mb-2 d-flex align-items-center gap-2">
                                                    <CreditCard size={16} style={{ color: "#00A88F" }} /> Payment Records
                                                </h6>
                                                <div className="list-group list-group-flush border rounded-3">
                                                    {orderPayments.map((p) => (
                                                        <div key={p.id} className="list-group-item d-flex justify-content-between align-items-center">
                                                            <div>
                                                                <div className="fw-semibold">{formatCurrency(p.amount)} • {p.payment_method || "Online"}</div>
                                                                <small className="text-muted">Ref: {p.transaction_reference || "—"} • {formatDate(p.created_at)}</small>
                                                            </div>
                                                            <span className={`badge rounded-pill ${PAYMENT_STATUS_BADGE[p.payment_status] || "bg-success-subtle text-success"}`}>
                                                                {p.payment_status || "Paid"}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {orderHistory.length > 0 && (
                                            <div>
                                                <h6 className="fw-bold text-dark mb-2 d-flex align-items-center gap-2">
                                                    <Truck size={16} style={{ color: "#00A88F" }} /> Status Timeline
                                                </h6>
                                                <div className="list-group list-group-flush border rounded-3">
                                                    {orderHistory.map((h) => (
                                                        <div key={h.id} className="list-group-item d-flex justify-content-between align-items-center">
                                                            <div>
                                                                <span className="fw-semibold text-dark">{h.new_status || h.status}</span>
                                                                {(h.remarks || h.notes) && <div className="small text-muted">{h.remarks || h.notes}</div>}
                                                            </div>
                                                            <small className="text-muted">{formatDate(h.created_at)}</small>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                            <div className="modal-footer border-0 pt-0">
                                <button type="button" className="btn btn-secondary btn-sm rounded-pill px-4" onClick={() => setSelectedOrder(null)}>
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
