"use client";

import Link from "next/link";
import {
    ArrowDownRight,
    ArrowUpRight,
    BarChart3,
    Building2,
    Calendar,
    CheckCircle2,
    Layers,
    Package,
    Plus,
    RefreshCw,
    Search,
    SearchSlash,
    ShoppingBag,
    TrendingUp,
    XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useUser } from "../components/UserContext";
import Pagination from "../components/Pagination";

function formatEntryBadge(entryType, qtyChange) {
    const t = String(entryType || "").toUpperCase();
    if (t === "INITIAL") return { label: "Initial Stock", cls: "bg-success-subtle text-success border border-success-subtle" };
    if (t === "ADD_STOCK") return { label: "Restock Added", cls: "bg-success text-white" };
    if (t === "SALE") return { label: "Sold (Order)", cls: "bg-primary-subtle text-primary border border-primary-subtle" };
    if (t === "CANCEL_RESTORE") return { label: "Cancelled Restore", cls: "bg-info-subtle text-info border border-info-subtle" };
    return {
        label: Number(qtyChange) >= 0 ? "Adjustment (+)" : "Adjustment (-)",
        cls: "bg-warning-subtle text-dark border border-warning-subtle",
    };
}

export default function ProductStockLedgerPage() {
    const { user } = useUser();
    const isSuperAdmin = Boolean(
        user?.isSuperAdmin ||
        Number(user?.role_id) === 1 ||
        String(user?.user_type || "").toLowerCase().includes("super")
    );

    const [summary, setSummary] = useState({
        total_added: 0,
        total_sold: 0,
        current_global_stock: 0,
        total_sales_amount: 0,
    });
    const [monthlyProducts, setMonthlyProducts] = useState([]);
    const [academySales, setAcademySales] = useState([]);
    const [ledger, setLedger] = useState([]);
    const [products, setProducts] = useState([]);
    const [academies, setAcademies] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);

    // Filters
    const [month, setMonth] = useState("");
    const [productId, setProductId] = useState("");
    const [academyId, setAcademyId] = useState("");
    const [entryType, setEntryType] = useState("ALL");
    const [search, setSearch] = useState("");
    const [reloadCount, setReloadCount] = useState(0);
    const [activeTab, setActiveTab] = useState("monthly"); // "monthly" | "ledger" | "academy"
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 15;

    // Quick Restock Modal
    const [showAddModal, setShowAddModal] = useState(false);
    const [addProductId, setAddProductId] = useState("");
    const [addQty, setAddQty] = useState(20);
    const [addAlert, setAddAlert] = useState(5);
    const [addNotes, setAddNotes] = useState("");
    const [savingAdd, setSavingAdd] = useState(false);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const pid = new URLSearchParams(window.location.search).get("product_id");
        if (pid) {
            setProductId(pid);
            setAddProductId(pid);
        }
    }, []);

    useEffect(() => {
        if (!isSuperAdmin) return;
        (async () => {
            try {
                const [prRes, acRes] = await Promise.all([
                    fetch("/api/products"),
                    fetch("/api/academies"),
                ]);
                const prJson = await prRes.json();
                const acJson = await acRes.json();
                if (prRes.ok && prJson.success) setProducts(prJson.data || []);
                if (acRes.ok && acJson.success) setAcademies(acJson.data || []);
            } catch {
                /* optional */
            }
        })();
    }, [isSuperAdmin]);

    useEffect(() => {
        if (!isSuperAdmin) {
            setLoading(false);
            return;
        }
        let cancelled = false;

        async function loadData() {
            setLoading(true);
            setError(null);
            try {
                const params = new URLSearchParams();
                if (month) params.set("month", month);
                if (productId) params.set("product_id", productId);
                if (academyId) params.set("academy_id", academyId);
                if (entryType && entryType !== "ALL") params.set("entry_type", entryType);
                if (search.trim()) params.set("search", search.trim());

                const res = await fetch(`/api/product-stock-ledger?${params.toString()}`);
                const json = await res.json();
                if (!res.ok || !json.success) throw new Error(json.message || "Failed to load ledger.");

                if (!cancelled) {
                    setSummary(json.summary || {});
                    setMonthlyProducts(json.monthlyProducts || []);
                    setAcademySales(json.academySales || []);
                    setLedger(json.ledger || []);
                }
            } catch (err) {
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadData();
        return () => { cancelled = true; };
    }, [month, productId, academyId, entryType, search, reloadCount, isSuperAdmin]);

    useEffect(() => {
        setPage(1);
    }, [month, productId, academyId, entryType, search, activeTab]);

    const currentRows =
        activeTab === "monthly" ? monthlyProducts : activeTab === "academy" ? academySales : ledger;
    const totalPages = Math.ceil(currentRows.length / PAGE_SIZE) || 1;
    const pagedRows = currentRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const handleAddBatch = async (e) => {
        e.preventDefault();
        if (!addProductId) {
            alert("Please select a product.");
            return;
        }
        setSavingAdd(true);
        try {
            const res = await fetch("/api/product-stock", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    product_id: Number(addProductId),
                    quantity: Number(addQty),
                    low_stock_alert: Number(addAlert),
                    mode: "add",
                    notes: addNotes.trim() || undefined,
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.message || "Failed to add stock.");

            setNotice(json.message || "Stock batch recorded in ledger.");
            setTimeout(() => setNotice(null), 3500);
            setShowAddModal(false);
            setAddNotes("");
            setReloadCount((c) => c + 1);
        } catch (err) {
            alert(err.message);
        } finally {
            setSavingAdd(false);
        }
    };

    if (user && !isSuperAdmin) {
        return (
            <div className="container-fluid py-4">
                <div className="bg-white rounded-4 shadow-sm border p-5 text-center">
                    <BarChart3 size={44} className="text-danger mb-3" />
                    <h4 className="fw-bold text-dark">Super Admin Access Only</h4>
                    <p className="text-muted small mb-0">
                        Monthly Stock Additions &amp; Sales Ledger is accessible only to Super Admin.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="container-fluid">
            {/* Header */}
            <div className="bg-white rounded-4 shadow-sm p-4 mb-4 border">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                    <div className="d-flex align-items-center gap-2">
                        <div
                            className="rounded-3 d-inline-flex align-items-center justify-content-center p-2"
                            style={{ background: "#e8f5e9", color: "#063D43" }}
                        >
                            <BarChart3 size={24} />
                        </div>
                        <div>
                            <h3 className="mb-0 fw-bold text-dark">Monthly Stock &amp; Sales Ledger</h3>
                            <p className="text-muted small mb-0">
                                Track exact month-wise stock additions (+50, +20), current shared pool balance, and academy-wise product sales.
                            </p>
                        </div>
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                        <Link href="/next_panel/product-stock" className="btn btn-outline-secondary d-flex align-items-center gap-1">
                            <Layers size={16} />
                            <span>Inventory &amp; Sales</span>
                        </Link>
                        <button
                            type="button"
                            className="btn btn-outline-secondary d-flex align-items-center gap-1"
                            onClick={() => setReloadCount((c) => c + 1)}
                        >
                            <RefreshCw size={16} />
                            <span>Refresh</span>
                        </button>
                        <button
                            type="button"
                            className="btn btn-success d-flex align-items-center gap-1 px-3"
                            onClick={() => setShowAddModal(true)}
                        >
                            <Plus size={18} />
                            <span>Add Stock Batch</span>
                        </button>
                    </div>
                </div>

                {/* KPIs */}
                <div className="row g-3 mt-3 pt-3 border-top">
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Stock Added (Period)</div>
                                <div className="fs-4 fw-bold text-success">+{summary.total_added || 0}</div>
                            </div>
                            <ArrowUpRight className="text-success opacity-75" size={26} />
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Units Sold (Period)</div>
                                <div className="fs-4 fw-bold text-primary">{summary.total_sold || 0}</div>
                            </div>
                            <ArrowDownRight className="text-primary opacity-75" size={26} />
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Current Shared Stock</div>
                                <div className="fs-4 fw-bold text-dark">{summary.current_global_stock || 0}</div>
                            </div>
                            <Package className="text-dark opacity-75" size={26} />
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Period Sales Revenue</div>
                                <div className="fs-4 fw-bold text-success">
                                    ₹{Number(summary.total_sales_amount || 0).toLocaleString("en-IN")}
                                </div>
                            </div>
                            <TrendingUp className="text-success opacity-75" size={26} />
                        </div>
                    </div>
                </div>
            </div>

            {notice && (
                <div className="alert alert-success alert-dismissible fade show d-flex align-items-center gap-2" role="alert">
                    <CheckCircle2 size={18} />
                    <span>{notice}</span>
                    <button type="button" className="btn-close" onClick={() => setNotice(null)} aria-label="Close" />
                </div>
            )}

            {error && (
                <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
                    <XCircle size={18} />
                    <span>{error}</span>
                </div>
            )}

            {/* Tabs */}
            <ul className="nav nav-tabs mb-3">
                <li className="nav-item">
                    <button
                        type="button"
                        className={`nav-link ${activeTab === "monthly" ? "active" : ""}`}
                        onClick={() => setActiveTab("monthly")}
                    >
                        Monthly Product Summary ({monthlyProducts.length})
                    </button>
                </li>
                <li className="nav-item">
                    <button
                        type="button"
                        className={`nav-link ${activeTab === "ledger" ? "active" : ""}`}
                        onClick={() => setActiveTab("ledger")}
                    >
                        Stock &amp; Sales Timeline ({ledger.length})
                    </button>
                </li>
                <li className="nav-item">
                    <button
                        type="button"
                        className={`nav-link ${activeTab === "academy" ? "active" : ""}`}
                        onClick={() => setActiveTab("academy")}
                    >
                        Academy-Wise Sales ({academySales.length})
                    </button>
                </li>
            </ul>

            {/* Filters */}
            <div className="bg-white rounded-4 shadow-sm p-3 mb-3 border">
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <div className="input-group" style={{ maxWidth: "250px" }}>
                        <span className="input-group-text bg-light border-end-0">
                            <Search size={16} className="text-muted" />
                        </span>
                        <input
                            type="text"
                            className="form-control border-start-0"
                            placeholder="Search product, order, note..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>

                    <div className="input-group" style={{ maxWidth: "195px" }}>
                        <span className="input-group-text bg-light">
                            <Calendar size={15} className="text-muted" />
                        </span>
                        <input
                            type="month"
                            className="form-control"
                            value={month}
                            onChange={(e) => setMonth(e.target.value)}
                            aria-label="Select Month"
                        />
                    </div>

                    <select
                        className="form-select"
                        value={productId}
                        onChange={(e) => setProductId(e.target.value)}
                        style={{ maxWidth: "210px" }}
                    >
                        <option value="">All Products</option>
                        {products.map((p) => (
                            <option key={p.id} value={p.id}>{p.product_name}</option>
                        ))}
                    </select>

                    <select
                        className="form-select"
                        value={academyId}
                        onChange={(e) => setAcademyId(e.target.value)}
                        style={{ maxWidth: "200px" }}
                    >
                        <option value="">All Academies</option>
                        {academies.map((ac) => (
                            <option key={ac.id} value={ac.id}>{ac.academy_name}</option>
                        ))}
                    </select>

                    {activeTab === "ledger" && (
                        <select
                            className="form-select"
                            value={entryType}
                            onChange={(e) => setEntryType(e.target.value)}
                            style={{ maxWidth: "170px" }}
                        >
                            <option value="ALL">All Entries</option>
                            <option value="ADDED">Stock Added (+)</option>
                            <option value="SOLD">Sold (-)</option>
                            <option value="CANCEL_RESTORE">Cancel Restore (+)</option>
                        </select>
                    )}

                    {(month || productId || academyId || entryType !== "ALL" || search) && (
                        <button
                            type="button"
                            className="btn btn-outline-secondary d-flex align-items-center gap-1"
                            onClick={() => {
                                setMonth("");
                                setProductId("");
                                setAcademyId("");
                                setEntryType("ALL");
                                setSearch("");
                            }}
                        >
                            <SearchSlash size={16} />
                            <span>Reset</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Table Card */}
            <div className="bg-white rounded-4 shadow-sm border overflow-hidden">
                {loading ? (
                    <div className="text-center py-5">
                        <div className="spinner-border text-success" role="status" />
                        <p className="text-muted small mt-2 mb-0">Loading ledger...</p>
                    </div>
                ) : currentRows.length === 0 ? (
                    <div className="text-center py-5">
                        <BarChart3 size={48} className="text-muted opacity-50 mb-2" />
                        <h5 className="fw-semibold text-secondary">No Records Found</h5>
                        <p className="text-muted small mb-0">
                            Stock additions and product sales will appear here automatically.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="table-responsive">
                            {activeTab === "monthly" && (
                                <table className="table align-middle table-hover mb-0">
                                    <thead className="table-light text-secondary small text-uppercase">
                                        <tr>
                                            <th style={{ width: "50px" }} className="text-center">#</th>
                                            <th>Month</th>
                                            <th>Product</th>
                                            <th>Category</th>
                                            <th className="text-center">Added in Month</th>
                                            <th className="text-center">Batches</th>
                                            <th className="text-center">Sold in Month</th>
                                            <th className="text-end">Sales Amount</th>
                                            <th className="text-center">Current Stock</th>
                                            <th className="text-center">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pagedRows.map((r, idx) => (
                                            <tr key={`${r.stock_month}-${r.product_id}`}>
                                                <td className="text-center text-muted small">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                                                <td>
                                                    <span className="badge bg-light text-dark border font-monospace">
                                                        {r.stock_month}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="fw-bold text-dark">{r.product_name}</div>
                                                    <div className="small text-muted">
                                                        <code>{r.product_code || `ID: ${r.product_id}`}</code>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                                                        {r.category_name}
                                                    </span>
                                                </td>
                                                <td className="text-center fw-bold text-success">+{r.stock_added}</td>
                                                <td className="text-center text-muted">{r.restock_batches}</td>
                                                <td className="text-center fw-bold text-primary">{r.units_sold}</td>
                                                <td className="text-end fw-bold text-dark">
                                                    ₹{Number(r.sales_amount || 0).toLocaleString("en-IN")}
                                                </td>
                                                <td className="text-center fw-bold fs-6">{r.current_stock}</td>
                                                <td className="text-center">
                                                    <span
                                                        className={`badge ${
                                                            r.stock_status === "Out of Stock"
                                                                ? "bg-danger"
                                                                : r.stock_status === "Low Stock"
                                                                ? "bg-warning text-dark"
                                                                : "bg-success"
                                                        }`}
                                                    >
                                                        {r.stock_status}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}

                            {activeTab === "ledger" && (
                                <table className="table align-middle table-hover mb-0">
                                    <thead className="table-light text-secondary small text-uppercase">
                                        <tr>
                                            <th style={{ width: "50px" }} className="text-center">#</th>
                                            <th>Date &amp; Month</th>
                                            <th>Product</th>
                                            <th>Type</th>
                                            <th className="text-center">Qty Change</th>
                                            <th className="text-center">Prev → Balance</th>
                                            <th>Academy / Branch</th>
                                            <th>Order / Note</th>
                                            <th>Updated By</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pagedRows.map((l, idx) => {
                                            const badge = formatEntryBadge(l.entry_type, l.quantity_change);
                                            const delta = Number(l.quantity_change || 0);
                                            return (
                                                <tr key={l.id}>
                                                    <td className="text-center text-muted small">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                                                    <td>
                                                        <div className="small fw-semibold text-dark">
                                                            {l.created_at ? new Date(l.created_at).toLocaleString("en-IN") : "—"}
                                                        </div>
                                                        <span className="badge bg-light text-muted border font-monospace">{l.stock_month}</span>
                                                    </td>
                                                    <td>
                                                        <div className="fw-bold text-dark">{l.product_name}</div>
                                                        <div className="small text-muted">
                                                            {l.category_name} {l.product_code ? `• ${l.product_code}` : ""}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className={`badge ${badge.cls}`}>{badge.label}</span>
                                                    </td>
                                                    <td className={`text-center fw-bold ${delta >= 0 ? "text-success" : "text-danger"}`}>
                                                        {delta >= 0 ? `+${delta}` : delta}
                                                    </td>
                                                    <td className="text-center small">
                                                        <span className="text-muted">{l.previous_quantity}</span> →{" "}
                                                        <strong className="text-dark">{l.balance_after}</strong>
                                                    </td>
                                                    <td>
                                                        <div className="small fw-semibold text-dark">{l.academy_name || "Global Pool"}</div>
                                                        {l.branch_name && <div className="small text-muted">{l.branch_name}</div>}
                                                    </td>
                                                    <td className="small text-muted">
                                                        {l.order_no && <div className="fw-bold text-primary font-monospace">{l.order_no}</div>}
                                                        <div>{l.notes || "—"}</div>
                                                    </td>
                                                    <td className="small text-muted">{l.actor_name?.trim() || "System"}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            )}

                            {activeTab === "academy" && (
                                <table className="table align-middle table-hover mb-0">
                                    <thead className="table-light text-secondary small text-uppercase">
                                        <tr>
                                            <th style={{ width: "50px" }} className="text-center">#</th>
                                            <th>Academy</th>
                                            <th>Branch</th>
                                            <th>Product</th>
                                            <th className="text-center">Units Sold</th>
                                            <th className="text-center">Orders</th>
                                            <th className="text-end">Sales Amount</th>
                                            <th>Last Sold</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pagedRows.map((s, idx) => (
                                            <tr key={`${s.academy_id}-${s.branch_id}-${s.product_id}`}>
                                                <td className="text-center text-muted small">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                                                <td>
                                                    <div className="fw-bold text-dark d-flex align-items-center gap-1.5">
                                                        <Building2 size={14} className="text-success flex-shrink-0" />
                                                        <span>{s.academy_name}</span>
                                                    </div>
                                                </td>
                                                <td>
                                                    <div className="fw-semibold text-dark">{s.branch_name}</div>
                                                    {s.branch_city && <div className="small text-muted">{s.branch_city}</div>}
                                                </td>
                                                <td>
                                                    <div className="fw-bold text-dark">{s.product_name}</div>
                                                    <div className="small text-muted">{s.category_name}</div>
                                                </td>
                                                <td className="text-center">
                                                    <span className="badge bg-success-subtle text-success border border-success-subtle fw-bold">
                                                        {s.units_sold} units
                                                    </span>
                                                </td>
                                                <td className="text-center fw-semibold">{s.orders_count}</td>
                                                <td className="text-end fw-bold text-dark">
                                                    ₹{Number(s.sales_amount || 0).toLocaleString("en-IN")}
                                                </td>
                                                <td className="small text-muted">
                                                    {s.last_sold_at ? new Date(s.last_sold_at).toLocaleDateString("en-IN") : "—"}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                        <Pagination
                            page={page}
                            totalPages={totalPages}
                            total={currentRows.length}
                            onPageChange={setPage}
                            pageSize={PAGE_SIZE}
                        />
                    </>
                )}
            </div>

            {/* Quick Add Stock Batch Modal */}
            {showAddModal && (
                <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content rounded-4 border-0 shadow">
                            <div className="modal-header border-bottom">
                                <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                                    <ShoppingBag className="text-success" size={20} />
                                    Add Product Stock Batch
                                </h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => setShowAddModal(false)}
                                    disabled={savingAdd}
                                />
                            </div>

                            <form onSubmit={handleAddBatch}>
                                <div className="modal-body p-4">
                                    <div className="mb-3">
                                        <label className="form-label small fw-semibold text-secondary">Product <span className="text-danger ms-1">*</span></label>
                                        <select
                                            className="form-select"
                                            required
                                            value={addProductId}
                                            onChange={(e) => setAddProductId(e.target.value)}
                                            disabled={savingAdd}
                                        >
                                            <option value="">-- Select Product --</option>
                                            {products.map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.product_name} (Current: {p.total_stock ?? p.stock_quantity ?? 0})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="row g-2 mb-3">
                                        <div className="col-6">
                                            <label className="form-label small fw-semibold text-secondary">Quantity to Add (+) <span className="text-danger ms-1">*</span></label>
                                            <input
                                                type="number"
                                                min="1"
                                                className="form-control"
                                                required
                                                value={addQty}
                                                onChange={(e) => setAddQty(e.target.value)}
                                                disabled={savingAdd}
                                            />
                                        </div>
                                        <div className="col-6">
                                            <label className="form-label small fw-semibold text-secondary">Low Stock Alert</label>
                                            <input
                                                type="number"
                                                min="0"
                                                className="form-control"
                                                value={addAlert}
                                                onChange={(e) => setAddAlert(e.target.value)}
                                                disabled={savingAdd}
                                            />
                                        </div>
                                    </div>

                                    <div className="mb-1">
                                        <label className="form-label small fw-semibold text-secondary">Batch Note</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            placeholder="e.g. Restock batch after 10 days (+20)"
                                            value={addNotes}
                                            onChange={(e) => setAddNotes(e.target.value)}
                                            disabled={savingAdd}
                                        />
                                    </div>
                                </div>

                                <div className="modal-footer bg-light border-top">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary px-4"
                                        onClick={() => setShowAddModal(false)}
                                        disabled={savingAdd}
                                    >
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-success px-4" disabled={savingAdd}>
                                        {savingAdd ? "Saving..." : `Add +${addQty} Stock`}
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
