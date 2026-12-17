"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
    Building2,
    Calendar,
    CheckCheck,
    LayoutGrid,
    MessageSquare,
    RefreshCw,
    Search,
    ShieldAlert,
    Table as TableIcon,
    User,
} from "lucide-react";
import { useUser } from "../components/UserContext";
import Pagination from "../components/Pagination";
import { getUserRole, ROLES } from "../../components/lib/rbac-rules";

function formatDisplayDate(val) {
    if (!val) return "—";
    const s = String(val);
    const datePart = s.slice(0, 10);
    const [y, m, d] = datePart.split("-");
    const timePart = s.length >= 16 ? s.slice(11, 16) : "";
    const formattedDate = d && m && y ? `${d}/${m}/${y}` : datePart;
    return timePart ? `${formattedDate} • ${timePart}` : formattedDate;
}

function PlayerMessagesContent() {
    const searchParams = useSearchParams();
    const highlightedId = searchParams.get("msg") ? Number(searchParams.get("msg")) : null;

    const { user } = useUser();
    const role = getUserRole(user);
    const userType = String(user?.user_type || "").toLowerCase();
    const isPlayer = Boolean(
        user?.isPlayer ||
        role === ROLES.PLAYER ||
        userType.includes("player") ||
        String(user?.user_type || "") === "7"
    );

    const [messages, setMessages] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [viewMode, setViewMode] = useState("cards"); // 'cards' | 'table'
    const [statusFilter, setStatusFilter] = useState("all"); // 'all' | 'unread' | 'read'
    const [dateFilter, setDateFilter] = useState("");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;

    const loadMessages = useCallback(async () => {
        if (!user || !isPlayer) return;
        setLoading(true);
        setError("");
        try {
            const res = await fetch("/api/player-notifications", { cache: "no-store" });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to load messages.");
            }
            setMessages(Array.isArray(json.data) ? json.data : []);
            setUnreadCount(Number(json.unreadCount || 0));
        } catch (err) {
            setError(err.message || "Failed to load messages.");
        } finally {
            setLoading(false);
        }
    }, [user, isPlayer]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadMessages();
        }, 0);
        const onUpdated = () => loadMessages();
        window.addEventListener("player-notifications-updated", onUpdated);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("player-notifications-updated", onUpdated);
        };
    }, [loadMessages]);

    const markRead = async (recipientId) => {
        setMessages((prev) =>
            prev.map((m) => (m.recipient_id === recipientId ? { ...m, is_read: true } : m))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
        try {
            await fetch("/api/player-notifications", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "mark_read", recipient_id: recipientId }),
            });
            window.dispatchEvent(new CustomEvent("player-notifications-updated"));
        } catch {
            // Reconciles on refresh
        }
    };

    const markAllRead = async () => {
        setMessages((prev) => prev.map((m) => ({ ...m, is_read: true })));
        setUnreadCount(0);
        try {
            await fetch("/api/player-notifications", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "mark_all_read" }),
            });
            window.dispatchEvent(new CustomEvent("player-notifications-updated"));
        } catch {
            // Reconciles on refresh
        }
    };

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return messages.filter((m) => {
            if (statusFilter === "unread" && m.is_read) return false;
            if (statusFilter === "read" && !m.is_read) return false;
            if (dateFilter && !String(m.date || "").startsWith(dateFilter)) return false;
            if (q) {
                const hay = `${m.message || ""} ${m.user_name || ""} ${m.branch_name || ""} ${m.academy_name || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [messages, statusFilter, dateFilter, search]);

    if (!user) {
        return (
            <div className="container-fluid py-5 text-center text-muted">
                Loading My Messages...
            </div>
        );
    }

    if (!isPlayer) {
        return (
            <div className="container-fluid py-5">
                <div className="bg-white rounded-4 shadow-sm p-5 text-center mx-auto" style={{ maxWidth: 520 }}>
                    <ShieldAlert size={42} className="text-danger mb-3" />
                    <h4 className="fw-bold mb-2">Player Portal Page</h4>
                    <p className="text-muted mb-0">
                        This inbox is for registered players. Admins can manage outgoing messages from Message Center.
                    </p>
                </div>
            </div>
        );
    }

    const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
    const safePage = Math.min(page, totalPages);
    const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    return (
        <div className="container-fluid pb-4">
            {/* Header Card */}
            <div className="bg-white rounded-4 shadow-sm p-4 mb-4">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                    <div>
                        <h3 className="mb-1 d-flex align-items-center gap-2 fw-bold" style={{ color: "#071E26" }}>
                            <MessageSquare size={24} style={{ color: "#00A88F" }} />
                            <span>My Messages</span>
                        </h3>
                        <p className="text-muted mb-0 small">
                            Messages & announcements sent to you by your academy and branch administrators.
                        </p>
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                        <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: "rgba(229, 30, 58, 0.12)", color: "#E51E3A", fontSize: "0.8rem" }}>
                            Unread: {unreadCount}
                        </span>
                        <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: "rgba(0, 168, 143, 0.12)", color: "#063D43", fontSize: "0.8rem" }}>
                            Total: {messages.length}
                        </span>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1"
                                onClick={markAllRead}
                            >
                                <CheckCheck size={14} />
                                <span>Mark All Read</span>
                            </button>
                        )}
                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                            onClick={loadMessages}
                            disabled={loading}
                        >
                            <RefreshCw size={14} className={loading ? "spin" : ""} />
                            <span>Refresh</span>
                        </button>
                    </div>
                </div>
            </div>

            {error && (
                <div className="alert alert-danger rounded-3 mb-3" role="alert">
                    {error}
                </div>
            )}

            {/* Filters + View Switcher */}
            <div className="bg-white rounded-4 shadow-sm p-4">
                <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
                    <div className="d-flex flex-wrap align-items-end gap-3 flex-grow-1">
                        <div style={{ minWidth: "150px" }}>
                            <label htmlFor="pm-status" className="form-label small fw-semibold text-muted mb-1">
                                Status
                            </label>
                            <select
                                id="pm-status"
                                className="form-select form-select-sm"
                                value={statusFilter}
                                onChange={(e) => {
                                    setStatusFilter(e.target.value);
                                    setPage(1);
                                }}
                            >
                                <option value="all">All Messages ({messages.length})</option>
                                <option value="unread">Unread ({unreadCount})</option>
                                <option value="read">Read ({Math.max(0, messages.length - unreadCount)})</option>
                            </select>
                        </div>

                        <div style={{ minWidth: "170px" }}>
                            <label htmlFor="pm-date" className="form-label small fw-semibold text-muted mb-1">
                                Date
                            </label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-light text-muted">
                                    <Calendar size={14} />
                                </span>
                                <input
                                    id="pm-date"
                                    type="date"
                                    className="form-control"
                                    value={dateFilter}
                                    onChange={(e) => {
                                        setDateFilter(e.target.value);
                                        setPage(1);
                                    }}
                                />
                            </div>
                        </div>

                        <div style={{ minWidth: "220px", flexGrow: 1, maxWidth: "320px" }}>
                            <label htmlFor="pm-search" className="form-label small fw-semibold text-muted mb-1">
                                Search
                            </label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-light text-muted">
                                    <Search size={14} />
                                </span>
                                <input
                                    id="pm-search"
                                    type="text"
                                    className="form-control"
                                    placeholder="Search message or sender..."
                                    value={search}
                                    onChange={(e) => {
                                        setSearch(e.target.value);
                                        setPage(1);
                                    }}
                                />
                            </div>
                        </div>

                        {(statusFilter !== "all" || dateFilter || search.trim()) && (
                            <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => {
                                    setStatusFilter("all");
                                    setDateFilter("");
                                    setSearch("");
                                    setPage(1);
                                }}
                            >
                                Clear
                            </button>
                        )}
                    </div>

                    {/* Card / Table Toggle */}
                    <div className="btn-group btn-group-sm" role="group" aria-label="View format">
                        <button
                            type="button"
                            className={`btn d-inline-flex align-items-center gap-1 ${viewMode === "cards" ? "btn-primary" : "btn-outline-secondary"}`}
                            style={viewMode === "cards" ? { backgroundColor: "#071E26", borderColor: "#071E26" } : undefined}
                            onClick={() => setViewMode("cards")}
                        >
                            <LayoutGrid size={14} />
                            <span>Cards</span>
                        </button>
                        <button
                            type="button"
                            className={`btn d-inline-flex align-items-center gap-1 ${viewMode === "table" ? "btn-primary" : "btn-outline-secondary"}`}
                            style={viewMode === "table" ? { backgroundColor: "#071E26", borderColor: "#071E26" } : undefined}
                            onClick={() => setViewMode("table")}
                        >
                            <TableIcon size={14} />
                            <span>Table</span>
                        </button>
                    </div>
                </div>

                {loading && messages.length === 0 ? (
                    <div className="text-center py-5 text-muted">Loading messages...</div>
                ) : paged.length === 0 ? (
                    <div className="text-center py-5 text-muted">
                        <MessageSquare size={36} className="mb-2 opacity-50" />
                        <p className="mb-0">No messages found for this filter.</p>
                    </div>
                ) : viewMode === "cards" ? (
                    <div className="row g-3">
                        {paged.map((item) => {
                            const isHighlighted = highlightedId && Number(item.recipient_id) === highlightedId;
                            return (
                                <div key={item.recipient_id} className="col-md-6">
                                    <div
                                        className="h-100 rounded-4 p-3 border d-flex flex-column justify-content-between"
                                        style={{
                                            backgroundColor: isHighlighted
                                                ? "rgba(0, 168, 143, 0.08)"
                                                : !item.is_read
                                                ? "#f8fafc"
                                                : "#ffffff",
                                            borderColor: isHighlighted
                                                ? "#00A88F"
                                                : !item.is_read
                                                ? "rgba(229, 30, 58, 0.35)"
                                                : "rgba(7, 30, 38, 0.1)",
                                            borderWidth: isHighlighted ? "2px" : "1px",
                                        }}
                                    >
                                        <div>
                                            <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
                                                <span className="small fw-bold d-inline-flex align-items-center gap-1" style={{ color: "#071E26" }}>
                                                    <User size={14} style={{ color: "#00A88F" }} />
                                                    <span>{item.user_name || "Admin"}</span>
                                                </span>
                                                {!item.is_read ? (
                                                    <span className="badge rounded-pill" style={{ backgroundColor: "rgba(229, 30, 58, 0.12)", color: "#E51E3A" }}>
                                                        New
                                                    </span>
                                                ) : (
                                                    <span className="badge rounded-pill bg-light text-secondary border">
                                                        Read
                                                    </span>
                                                )}
                                            </div>
                                            <p
                                                className="mb-3"
                                                style={{
                                                    whiteSpace: "pre-wrap",
                                                    wordBreak: "break-word",
                                                    color: "#1e293b",
                                                    fontSize: "0.94rem",
                                                    lineHeight: 1.5,
                                                }}
                                            >
                                                {item.message}
                                            </p>
                                        </div>

                                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top small text-muted">
                                            <span className="d-inline-flex align-items-center gap-1">
                                                <Building2 size={13} />
                                                <span>{item.branch_name || item.academy_name || "Academy"}</span>
                                            </span>
                                            <div className="d-flex align-items-center gap-2">
                                                <span>{formatDisplayDate(item.date)}</span>
                                                {!item.is_read && (
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-success py-0 px-2"
                                                        style={{ fontSize: "0.75rem" }}
                                                        onClick={() => markRead(item.recipient_id)}
                                                    >
                                                        Mark Read
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="table-responsive">
                        <table className="table table-hover align-middle mb-0">
                            <thead className="table-light">
                                <tr>
                                    <th>#</th>
                                    <th style={{ minWidth: 280 }}>Message</th>
                                    <th>Sent By</th>
                                    <th>Academy / Branch</th>
                                    <th style={{ minWidth: 150 }}>Date</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paged.map((item, idx) => {
                                    const isHighlighted = highlightedId && Number(item.recipient_id) === highlightedId;
                                    return (
                                        <tr
                                            key={item.recipient_id}
                                            style={{
                                                backgroundColor: isHighlighted
                                                    ? "rgba(0, 168, 143, 0.1)"
                                                    : !item.is_read
                                                    ? "rgba(229, 30, 58, 0.03)"
                                                    : undefined,
                                            }}
                                        >
                                            <td className="text-muted fw-semibold">
                                                {(safePage - 1) * PAGE_SIZE + idx + 1}
                                            </td>
                                            <td style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                                                {item.message}
                                            </td>
                                            <td className="small fw-semibold">{item.user_name || "Admin"}</td>
                                            <td className="small">
                                                {item.branch_name || item.academy_name || "Academy"}
                                            </td>
                                            <td className="small text-nowrap">{formatDisplayDate(item.date)}</td>
                                            <td>
                                                {!item.is_read ? (
                                                    <div className="d-flex align-items-center gap-2">
                                                        <span className="badge rounded-pill" style={{ backgroundColor: "rgba(229, 30, 58, 0.12)", color: "#E51E3A" }}>
                                                            New
                                                        </span>
                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-success py-0 px-2"
                                                            style={{ fontSize: "0.74rem" }}
                                                            onClick={() => markRead(item.recipient_id)}
                                                        >
                                                            Mark Read
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="badge rounded-pill bg-light text-secondary border">
                                                        Read
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {filtered.length > PAGE_SIZE && (
                    <div className="mt-3">
                        <Pagination
                            page={safePage}
                            totalPages={totalPages}
                            total={filtered.length}
                            pageSize={PAGE_SIZE}
                            onPageChange={setPage}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}

export default function PlayerMessagesPage() {
    return (
        <Suspense
            fallback={
                <div className="container-fluid py-5 text-center text-muted">
                    Loading My Messages...
                </div>
            }
        >
            <PlayerMessagesContent />
        </Suspense>
    );
}
