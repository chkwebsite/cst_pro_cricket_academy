"use client";

import Link from "next/link";
import {
    AlertTriangle,
    BarChart3,
    Building2,
    CheckCircle2,
    Edit,
    Layers,
    Package,
    Plus,
    RefreshCw,
    Search,
    SearchSlash,
    ShoppingBag,
    Sliders,
    XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useUser } from "../components/UserContext";
import Pagination from "../components/Pagination";

export default function ProductStockPage() {
    const { user } = useUser();
    const isSuperAdmin = Boolean(
        user?.isSuperAdmin ||
        Number(user?.role_id) === 1 ||
        String(user?.user_type || "").toLowerCase().includes("super")
    );

    const [stockList, setStockList] = useState([]);
    const [academySales, setAcademySales] = useState([]);
    const [activeSection, setActiveSection] = useState("inventory"); // "inventory" | "academy-sales"
    const [page, setPage] = useState(1);
    const [salesPage, setSalesPage] = useState(1);
    const PAGE_SIZE = 10;
    const [branches, setBranches] = useState([]);
    const [products, setProducts] = useState([]);
    const [academies, setAcademies] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);

    // Filters
    const [search, setSearch] = useState("");
    const [branchFilter, setBranchFilter] = useState("");
    const [academyFilter, setAcademyFilter] = useState("");
    const [monthFilter, setMonthFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [reloadCount, setReloadCount] = useState(0);

    // Edit Stock Modal state
    const [editingItem, setEditingItem] = useState(null);
    const [editMode, setEditMode] = useState("add"); // "add" | "set"
    const [quantityInput, setQuantityInput] = useState(10);
    const [lowStockInput, setLowStockInput] = useState(5);
    const [editNotes, setEditNotes] = useState("");
    const [saving, setSaving] = useState(false);

    // Add Stock Modal state
    const [showAddModal, setShowAddModal] = useState(false);
    const [newProductId, setNewProductId] = useState("");
    const [newMode, setNewMode] = useState("add");
    const [newQuantity, setNewQuantity] = useState(20);
    const [newLowStock, setNewLowStock] = useState(5);
    const [newNotes, setNewNotes] = useState("");
    const [adding, setAdding] = useState(false);

    useEffect(() => {
        if (!isSuperAdmin) return;
        (async () => {
            try {
                const responses = await Promise.all([
                    fetch("/api/branch"),
                    fetch("/api/products"),
                    fetch("/api/academies"),
                ]);
                const brJson = await responses[0].json();
                const prJson = await responses[1].json();
                const acJson = await responses[2].json();

                if (responses[0].ok && brJson.success) setBranches(brJson.data || []);
                if (responses[1].ok && prJson.success) setProducts(prJson.data || []);
                if (responses[2].ok && acJson.success) setAcademies(acJson.data || []);
            } catch {
                /* non-fatal */
            }
        })();
    }, [isSuperAdmin]);

    useEffect(() => {
        if (!isSuperAdmin) {
            setLoading(false);
            return;
        }
        let cancelled = false;

        async function fetchStock() {
            setLoading(true);
            setError(null);
            try {
                const params = new URLSearchParams();
                if (search.trim()) params.set("search", search.trim());
                if (branchFilter) params.set("branch_id", branchFilter);
                if (statusFilter) params.set("stock_status", statusFilter);
                if (academyFilter) params.set("academy_id", academyFilter);
                if (monthFilter) params.set("month", monthFilter);

                const res = await fetch(`/api/product-stock?${params.toString()}`);
                const json = await res.json();

                if (!res.ok || !json.success) throw new Error(json.message || "Failed to load stock.");

                if (!cancelled) {
                    setStockList(json.data || []);
                    setAcademySales(json.academySales || []);
                }
            } catch (err) {
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        fetchStock();
        return () => { cancelled = true; };
    }, [search, branchFilter, academyFilter, monthFilter, statusFilter, reloadCount, isSuperAdmin]);

    useEffect(() => {
        setPage(1);
        setSalesPage(1);
    }, [search, branchFilter, academyFilter, monthFilter, statusFilter]);

    const totalPages = Math.ceil(stockList.length / PAGE_SIZE) || 1;
    const pagedStock = stockList.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const totalSalesPages = Math.ceil(academySales.length / PAGE_SIZE) || 1;
    const pagedSales = academySales.slice((salesPage - 1) * PAGE_SIZE, salesPage * PAGE_SIZE);

    // KPI Metrics
    const totalSharedUnits = stockList.reduce((sum, s) => sum + Number(s.available_quantity ?? s.quantity ?? 0), 0);
    const inStockCount = stockList.filter((s) => s.stock_status === "In Stock").length;
    const lowStockCount = stockList.filter((s) => s.stock_status === "Low Stock").length;
    const outOfStockCount = stockList.filter((s) => s.stock_status === "Out of Stock").length;
    const totalAcademyUnitsSold = academySales.reduce((sum, s) => sum + Number(s.units_sold || 0), 0);

    const handleOpenEdit = (item, defaultMode = "add") => {
        setEditingItem(item);
        const cur = Number(item.quantity ?? 0);
        const modeToUse = cur === 0 ? "set" : defaultMode;
        setEditMode(modeToUse);
        setQuantityInput(modeToUse === "add" ? 10 : cur);
        setLowStockInput(item.low_stock_alert ?? 5);
        setEditNotes("");
    };

    const handleSaveStock = async (e) => {
        e.preventDefault();
        if (!editingItem) return;
        setSaving(true);

        try {
            const res = await fetch(`/api/product-stock/${editingItem.product_id || editingItem.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    product_id: editingItem.product_id || editingItem.id,
                    quantity: Number(quantityInput),
                    low_stock_alert: Number(lowStockInput),
                    mode: editMode,
                    notes: editNotes.trim() || undefined,
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.message || "Failed to update stock.");

            setNotice(json.message || `Stock updated for "${editingItem.product_name}".`);
            setTimeout(() => setNotice(null), 3500);
            setEditingItem(null);
            setReloadCount((c) => c + 1);
        } catch (err) {
            alert(err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleCreateStock = async (e) => {
        e.preventDefault();
        if (!newProductId) {
            alert("Please select a product.");
            return;
        }

        setAdding(true);
        try {
            const res = await fetch("/api/product-stock", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    product_id: Number(newProductId),
                    quantity: Number(newQuantity),
                    low_stock_alert: Number(newLowStock),
                    mode: newMode,
                    notes: newNotes.trim() || undefined,
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.message || "Failed to save stock.");

            setNotice(json.message || "Global stock updated successfully.");
            setTimeout(() => setNotice(null), 3500);
            setShowAddModal(false);
            setNewNotes("");
            setReloadCount((c) => c + 1);
        } catch (err) {
            alert(err.message);
        } finally {
            setAdding(false);
        }
    };

    if (user && !isSuperAdmin) {
        return (
            <div className="container-fluid py-4">
                <div className="bg-white rounded-4 shadow-sm border p-5 text-center">
                    <Layers size={44} className="text-danger mb-3" />
                    <h4 className="fw-bold text-dark">Super Admin Access Only</h4>
                    <p className="text-muted small mb-0">
                        Global Product Inventory &amp; Academy Sales Records are managed centrally by Super Admin.
                    </p>
                </div>
            </div>
        );
    }

    const editingCurrentQty = Number(editingItem?.quantity ?? 0);
    const editingParsedQty = Math.max(0, Number(quantityInput) || 0);
    const editingResultQty = editMode === "add" ? editingCurrentQty + editingParsedQty : editingParsedQty;

    const selectedAddProduct = stockList.find((s) => Number(s.product_id) === Number(newProductId));
    const addCurrentQty = Number(selectedAddProduct?.quantity ?? 0);
    const addParsedQty = Math.max(0, Number(newQuantity) || 0);
    const addResultQty = newMode === "add" ? addCurrentQty + addParsedQty : addParsedQty;

    return (
        <div className="container-fluid">
            {/* Header Banner */}
            <div className="bg-white rounded-4 shadow-sm p-4 mb-4 border">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                    <div className="d-flex align-items-center gap-2">
                        <div
                            className="rounded-3 d-inline-flex align-items-center justify-content-center p-2"
                            style={{ background: "#e1f5fe", color: "#0277bd" }}
                        >
                            <Layers size={24} />
                        </div>
                        <div>
                            <h3 className="mb-0 fw-bold text-dark">Global Inventory &amp; Academy Sales</h3>
                            <p className="text-muted small mb-0">
                                Single shared global stock pool across all academies &amp; branches, plus academy-wise product sales tracking.
                            </p>
                        </div>
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                        <Link
                            href="/next_panel/product-stock-ledger"
                            className="btn btn-outline-primary d-flex align-items-center gap-1"
                        >
                            <BarChart3 size={16} />
                            <span>Stock &amp; Sales Ledger</span>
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
                            className="btn btn-primary d-flex align-items-center gap-1 px-3"
                            onClick={() => setShowAddModal(true)}
                        >
                            <Plus size={18} />
                            <span>Add / Update Stock</span>
                        </button>
                    </div>
                </div>

                {/* KPI Metrics */}
                <div className="row g-3 mt-3 pt-3 border-top">
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Shared Global Units</div>
                                <div className="fs-4 fw-bold text-dark">{totalSharedUnits}</div>
                            </div>
                            <Package className="text-primary opacity-75" size={26} />
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">In Stock Products</div>
                                <div className="fs-4 fw-bold text-success">{inStockCount}</div>
                            </div>
                            <CheckCircle2 className="text-success opacity-75" size={26} />
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Low / Out of Stock</div>
                                <div className="fs-4 fw-bold text-warning">
                                    {lowStockCount} <span className="fs-6 text-danger">/ {outOfStockCount}</span>
                                </div>
                            </div>
                            <AlertTriangle className="text-warning opacity-75" size={26} />
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                            <div>
                                <div className="text-muted small fw-medium">Academy Units Sold</div>
                                <div className="fs-4 fw-bold text-dark">{totalAcademyUnitsSold}</div>
                            </div>
                            <ShoppingBag className="text-success opacity-75" size={26} />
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

            {/* View Tabs */}
            <ul className="nav nav-tabs mb-3">
                <li className="nav-item">
                    <button
                        type="button"
                        className={`nav-link ${activeSection === "inventory" ? "active" : ""}`}
                        onClick={() => setActiveSection("inventory")}
                    >
                        Global Product Stock ({stockList.length})
                    </button>
                </li>
                <li className="nav-item">
                    <button
                        type="button"
                        className={`nav-link ${activeSection === "academy-sales" ? "active" : ""}`}
                        onClick={() => setActiveSection("academy-sales")}
                    >
                        Academy-Wise Product Sales ({academySales.length})
                    </button>
                </li>
            </ul>

            {/* Filter Bar */}
            <div className="bg-white rounded-4 shadow-sm p-3 mb-3 border">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                    <div className="d-flex flex-wrap align-items-center gap-2 flex-grow-1">
                        <div className="input-group" style={{ maxWidth: "260px" }}>
                            <span className="input-group-text bg-light border-end-0">
                                <Search size={16} className="text-muted" />
                            </span>
                            <input
                                type="text"
                                className="form-control border-start-0"
                                placeholder="Search product, academy, branch..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>

                        {activeSection === "inventory" ? (
                            <select
                                className="form-select"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                style={{ maxWidth: "170px" }}
                            >
                                <option value="">All Stock Status</option>
                                <option value="In Stock">In Stock</option>
                                <option value="Low Stock">Low Stock</option>
                                <option value="Out of Stock">Out of Stock</option>
                            </select>
                        ) : (
                            <>
                                <select
                                    className="form-select"
                                    value={academyFilter}
                                    onChange={(e) => {
                                        setAcademyFilter(e.target.value);
                                        setBranchFilter("");
                                    }}
                                    style={{ maxWidth: "210px" }}
                                >
                                    <option value="">All Academies</option>
                                    {academies.map((ac) => (
                                        <option key={ac.id} value={ac.id}>{ac.academy_name}</option>
                                    ))}
                                </select>

                                <select
                                    className="form-select"
                                    value={branchFilter}
                                    onChange={(e) => setBranchFilter(e.target.value)}
                                    style={{ maxWidth: "200px" }}
                                >
                                    <option value="">All Branches</option>
                                    {branches
                                        .filter((b) => !academyFilter || Number(b.academy_id) === Number(academyFilter))
                                        .map((b) => (
                                            <option key={b.id} value={b.id}>{b.branch_name}</option>
                                        ))}
                                </select>

                                <input
                                    type="month"
                                    className="form-control"
                                    value={monthFilter}
                                    onChange={(e) => setMonthFilter(e.target.value)}
                                    style={{ maxWidth: "170px" }}
                                    aria-label="Filter sales by month"
                                />
                            </>
                        )}

                        {(search || branchFilter || academyFilter || monthFilter || statusFilter) && (
                            <button
                                type="button"
                                className="btn btn-outline-secondary d-flex align-items-center gap-1"
                                onClick={() => {
                                    setSearch("");
                                    setBranchFilter("");
                                    setAcademyFilter("");
                                    setMonthFilter("");
                                    setStatusFilter("");
                                }}
                            >
                                <SearchSlash size={16} />
                                <span>Reset</span>
                            </button>
                        )}
                    </div>
                    <div className="text-muted small">
                        Showing <strong>{activeSection === "inventory" ? stockList.length : academySales.length}</strong> records
                    </div>
                </div>
            </div>

            {activeSection === "inventory" ? (
                <div className="bg-white rounded-4 shadow-sm border overflow-hidden">
                    {loading ? (
                        <div className="text-center py-5">
                            <div className="spinner-border text-primary" role="status" />
                            <p className="text-muted small mt-2 mb-0">Loading shared global inventory...</p>
                        </div>
                    ) : stockList.length === 0 ? (
                        <div className="text-center py-5">
                            <Layers size={48} className="text-muted opacity-50 mb-2" />
                            <h5 className="fw-semibold text-secondary">No Products Found</h5>
                            <p className="text-muted small mb-0">
                                Create products on the Products page to manage global shared inventory here.
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="table-responsive">
                                <table className="table align-middle table-hover mb-0">
                                    <thead className="table-light text-secondary small text-uppercase">
                                        <tr>
                                            <th style={{ width: "50px" }} className="text-center">#</th>
                                            <th style={{ width: "160px" }} className="text-end pe-3">Actions</th>
                                            <th>Product</th>
                                            <th>Availability Scope</th>
                                            <th className="text-center">Total Added</th>
                                            <th className="text-center">Total Sold</th>
                                            <th className="text-center">Available Stock</th>
                                            <th className="text-center">Low Alert</th>
                                            <th className="text-center">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pagedStock.map((item, idx) => {
                                            const badgeClass =
                                                item.stock_status === "Out of Stock"
                                                    ? "bg-danger"
                                                    : item.stock_status === "Low Stock"
                                                    ? "bg-warning text-dark"
                                                    : "bg-success";

                                            return (
                                                <tr key={item.product_id || item.id}>
                                                    <td className="text-center text-muted small fw-medium">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                                                    <td className="text-end pe-3">
                                                        <div className="btn-group btn-group-sm">
                                                            <button
                                                                type="button"
                                                                className="btn btn-outline-success d-inline-flex align-items-center gap-1"
                                                                onClick={() => handleOpenEdit(item, "add")}
                                                                title="Add Stock Batch"
                                                            >
                                                                <Plus size={13} />
                                                                <span>Add</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn btn-outline-primary d-inline-flex align-items-center gap-1"
                                                                onClick={() => handleOpenEdit(item, "set")}
                                                                title="Set Exact Stock"
                                                            >
                                                                <Edit size={13} />
                                                                <span>Set</span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <div className="fw-bold text-dark">{item.product_name}</div>
                                                        <div className="small text-muted">
                                                            <span className="badge bg-primary-subtle text-primary border border-primary-subtle me-2">
                                                                {item.category_name || "Uncategorized"}
                                                            </span>
                                                            <span>Code: <code>{item.product_code || "—"}</code></span>
                                                            <span className="ms-2">₹{Number(item.sale_price ?? item.price).toLocaleString("en-IN")}</span>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className="badge bg-success-subtle text-success border border-success-subtle px-2 py-1 d-inline-flex align-items-center gap-1">
                                                            <Building2 size={12} />
                                                            <span>Shared All Academies ({item.branch_count || branches.length} branches)</span>
                                                        </span>
                                                    </td>
                                                    <td className="text-center fw-semibold text-success">+{item.total_added ?? 0}</td>
                                                    <td className="text-center fw-semibold text-primary">{item.total_sold ?? 0}</td>
                                                    <td className="text-center fw-bold fs-6" style={{ color: "#062f38" }}>
                                                        {item.available_quantity ?? item.quantity}
                                                    </td>
                                                    <td className="text-center text-secondary small">{item.low_stock_alert}</td>
                                                    <td className="text-center">
                                                        <span className={`badge ${badgeClass} px-2 py-1`}>
                                                            {item.stock_status}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <Pagination
                                page={page}
                                totalPages={totalPages}
                                total={stockList.length}
                                onPageChange={setPage}
                                pageSize={PAGE_SIZE}
                            />
                        </>
                    )}
                </div>
            ) : (
                <div className="bg-white rounded-4 shadow-sm border overflow-hidden">
                    {loading ? (
                        <div className="text-center py-5">
                            <div className="spinner-border text-primary" role="status" />
                            <p className="text-muted small mt-2 mb-0">Loading academy product sales...</p>
                        </div>
                    ) : academySales.length === 0 ? (
                        <div className="text-center py-5">
                            <ShoppingBag size={48} className="text-muted opacity-50 mb-2" />
                            <h5 className="fw-semibold text-secondary">No Academy Product Sales Recorded</h5>
                            <p className="text-muted small mb-0">
                                Orders placed across any academy or branch will appear here grouped by Academy, Branch, and Product.
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="table-responsive">
                                <table className="table align-middle table-hover mb-0">
                                    <thead className="table-light text-secondary small text-uppercase">
                                        <tr>
                                            <th style={{ width: "50px" }} className="text-center">#</th>
                                            <th>Academy</th>
                                            <th>Branch</th>
                                            <th>Product</th>
                                            <th>Category</th>
                                            <th className="text-center">Units Sold</th>
                                            <th className="text-center">Orders</th>
                                            <th className="text-end">Sales Amount</th>
                                            <th>Last Sold</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pagedSales.map((s, idx) => (
                                            <tr key={`${s.academy_id}-${s.branch_id}-${s.product_id}`}>
                                                <td className="text-center text-muted small fw-medium">{(salesPage - 1) * PAGE_SIZE + idx + 1}</td>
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
                                                    <div className="small text-muted">
                                                        <code>{s.product_code || `ID: ${s.product_id}`}</code>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                                                        {s.category_name || "Uncategorized"}
                                                    </span>
                                                </td>
                                                <td className="text-center">
                                                    <span className="badge bg-success-subtle text-success border border-success-subtle fw-bold px-2.5 py-1">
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
                            </div>
                            <Pagination
                                page={salesPage}
                                totalPages={totalSalesPages}
                                total={academySales.length}
                                onPageChange={setSalesPage}
                                pageSize={PAGE_SIZE}
                            />
                        </>
                    )}
                </div>
            )}

            {/* EDIT / ADD BATCH MODAL */}
            {editingItem && (
                <div
                    className="modal fade show d-block"
                    tabIndex="-1"
                    style={{ background: "rgba(0,0,0,0.5)" }}
                    onClick={() => setEditingItem(null)}
                >
                    <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-content border-0 rounded-4 shadow-lg overflow-hidden">
                            <form onSubmit={handleSaveStock}>
                                <div className="modal-header bg-light border-bottom">
                                    <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                                        <Sliders size={20} className="text-primary" />
                                        <span>{editMode === "add" ? "Add Stock Batch" : "Adjust Global Stock"}</span>
                                    </h5>
                                    <button type="button" className="btn-close" onClick={() => setEditingItem(null)} />
                                </div>

                                <div className="modal-body p-4">
                                    <div className="p-3 mb-3 bg-light rounded-3 border d-flex justify-content-between align-items-center gap-2">
                                        <div>
                                            <div className="fw-bold text-dark fs-6">{editingItem.product_name}</div>
                                            <div className="text-muted small">
                                                Current Shared Stock: <strong>{editingCurrentQty}</strong> → New Total: <strong>{editingResultQty}</strong>
                                            </div>
                                        </div>
                                        <span
                                            className={`badge ${
                                                editingResultQty <= 0
                                                    ? "bg-danger"
                                                    : editingResultQty <= Number(lowStockInput)
                                                    ? "bg-warning text-dark"
                                                    : "bg-success"
                                            } px-2.5 py-1.5`}
                                        >
                                            {editingResultQty <= 0
                                                ? "Out of Stock"
                                                : editingResultQty <= Number(lowStockInput)
                                                ? "Low Stock"
                                                : "In Stock"}
                                        </span>
                                    </div>

                                    <div className="mb-3">
                                        <label className="form-label small fw-semibold text-secondary">Update Mode</label>
                                        <select
                                            className="form-select"
                                            value={editMode}
                                            onChange={(e) => {
                                                const m = e.target.value;
                                                setEditMode(m);
                                                setQuantityInput(m === "add" ? 10 : editingCurrentQty);
                                            }}
                                        >
                                            <option value="add">Add Stock (+Qty to existing {editingCurrentQty})</option>
                                            <option value="set">Set Total Stock (=Exact Qty)</option>
                                        </select>
                                    </div>

                                    <div className="row g-2 mb-3">
                                        <div className="col-12 col-sm-6">
                                            <label className="form-label small fw-semibold text-secondary">
                                                {editMode === "add" ? "Quantity to Add (+)" : "Total Quantity"}{" "}
                                                <span className="text-danger ms-1">*</span>
                                            </label>
                                            <input
                                                type="number"
                                                min={editMode === "add" ? "1" : "0"}
                                                className="form-control"
                                                required
                                                value={quantityInput}
                                                onChange={(e) => setQuantityInput(e.target.value)}
                                            />
                                        </div>
                                        <div className="col-12 col-sm-6">
                                            <label className="form-label small fw-semibold text-secondary">Low Stock Alert</label>
                                            <input
                                                type="number"
                                                min="0"
                                                className="form-control"
                                                value={lowStockInput}
                                                onChange={(e) => setLowStockInput(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    <div className="mb-1">
                                        <label className="form-label small fw-semibold text-secondary">Ledger Note / Reference</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            placeholder="e.g. Jan supplier batch #2"
                                            value={editNotes}
                                            onChange={(e) => setEditNotes(e.target.value)}
                                        />
                                    </div>
                                </div>

                                <div className="modal-footer bg-light border-top">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary px-4"
                                        onClick={() => setEditingItem(null)}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="btn btn-primary px-4"
                                        disabled={saving}
                                    >
                                        {saving ? "Saving..." : editMode === "add" ? `Add +${editingParsedQty}` : "Save Stock"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* ADD / ALLOCATE STOCK MODAL */}
            {showAddModal && (
                <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content rounded-4 border-0 shadow">
                            <div className="modal-header border-bottom">
                                <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                                    <Plus className="text-primary" size={20} />
                                    Add / Update Global Product Stock
                                </h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => setShowAddModal(false)}
                                    disabled={adding}
                                />
                            </div>

                            <form onSubmit={handleCreateStock}>
                                <div className="modal-body p-4">
                                    <div className="mb-3">
                                        <label className="form-label small fw-semibold text-secondary">Product <span className="text-danger ms-1">*</span></label>
                                        <select
                                            className="form-select"
                                            required
                                            value={newProductId}
                                            onChange={(e) => setNewProductId(e.target.value)}
                                            disabled={adding}
                                        >
                                            <option value="">-- Select Product --</option>
                                            {products.map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.product_name} ({p.product_code || `ID: ${p.id}`}) — Cur: {p.total_stock ?? p.stock_quantity ?? 0}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="mb-3">
                                        <label className="form-label small fw-semibold text-secondary">Update Mode</label>
                                        <select
                                            className="form-select"
                                            value={newMode}
                                            onChange={(e) => setNewMode(e.target.value)}
                                            disabled={adding}
                                        >
                                            <option value="add">Add Stock (+Qty to existing {addCurrentQty})</option>
                                            <option value="set">Set Total Stock (=Exact Qty)</option>
                                        </select>
                                    </div>

                                    <div className="row g-2 align-items-end mb-3">
                                        <div className="col-12 col-sm-4">
                                            <label className="form-label small fw-semibold text-secondary">
                                                {newMode === "add" ? "Add Qty" : "Total Qty"} <span className="text-danger ms-1">*</span>
                                            </label>
                                            <input
                                                type="number"
                                                min={newMode === "add" ? "1" : "0"}
                                                className="form-control"
                                                required
                                                value={newQuantity}
                                                onChange={(e) => setNewQuantity(e.target.value)}
                                                disabled={adding}
                                            />
                                        </div>

                                        <div className="col-12 col-sm-4">
                                            <label className="form-label small fw-semibold text-secondary">Low Stock Alert</label>
                                            <input
                                                type="number"
                                                min="0"
                                                className="form-control"
                                                value={newLowStock}
                                                onChange={(e) => setNewLowStock(e.target.value)}
                                                disabled={adding}
                                            />
                                        </div>

                                        <div className="col-12 col-sm-4">
                                            <label className="form-label small fw-semibold text-secondary d-block">New Total: {addResultQty}</label>
                                            <span
                                                className={`badge w-100 py-2 ${
                                                    addResultQty <= 0
                                                        ? "bg-danger"
                                                        : addResultQty <= Number(newLowStock)
                                                        ? "bg-warning text-dark"
                                                        : "bg-success"
                                                }`}
                                            >
                                                {addResultQty <= 0
                                                    ? "Out of Stock"
                                                    : addResultQty <= Number(newLowStock)
                                                    ? "Low Stock"
                                                    : "In Stock"}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="mb-1">
                                        <label className="form-label small fw-semibold text-secondary">Batch Note</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            placeholder="e.g. Monthly stock replenishment"
                                            value={newNotes}
                                            onChange={(e) => setNewNotes(e.target.value)}
                                            disabled={adding}
                                        />
                                    </div>
                                </div>

                                <div className="modal-footer bg-light border-top">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary px-4"
                                        onClick={() => setShowAddModal(false)}
                                        disabled={adding}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="btn btn-primary px-4"
                                        disabled={adding}
                                    >
                                        {adding ? "Saving..." : newMode === "add" ? `Add +${addParsedQty} Stock` : "Save Stock"}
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
