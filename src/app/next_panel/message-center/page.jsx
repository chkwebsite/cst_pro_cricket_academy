"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Building2,
    Calendar,
    CheckSquare,
    GitBranch,
    MessageSquare,
    RefreshCw,
    RotateCw,
    Search,
    Send,
    ShieldAlert,
    Square,
    Users,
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
    return timePart ? `${formattedDate} ${timePart}` : formattedDate;
}

export default function MessageCenterPage() {
    const { user } = useUser();
    const role = getUserRole(user);
    const isSuperAdmin = Boolean(user?.isSuperAdmin || role === ROLES.SUPER_ADMIN);
    const isAcademyAdmin = Boolean(user?.isAcademyAdmin || role === ROLES.ACADEMY_ADMIN);
    const isBranchAdmin = Boolean(user?.isBranchAdmin || role === ROLES.BRANCH_ADMIN);
    const isAllowed = isSuperAdmin || isAcademyAdmin || isBranchAdmin;

    const assignedAcademyId = user?.academy_id ? String(user.academy_id) : "";
    const assignedBranchId = user?.branch_id ? String(user.branch_id) : "";

    // Org dropdown options
    const [academies, setAcademies] = useState([]);
    const [branches, setBranches] = useState([]);

    // Compose form state
    const [recipientType, setRecipientType] = useState("players");
    const [composeAcademyId, setComposeAcademyId] = useState("");
    const [composeBranchId, setComposeBranchId] = useState("");
    const [players, setPlayers] = useState([]);
    const [adminRecipients, setAdminRecipients] = useState([]);
    const [playersLoading, setPlayersLoading] = useState(false);
    const [adminRecipientsLoading, setAdminRecipientsLoading] = useState(false);
    const [playerSearch, setPlayerSearch] = useState("");
    const [selectedPlayerIds, setSelectedPlayerIds] = useState([]);
    const [selectedAdminIds, setSelectedAdminIds] = useState([]);
    const [messageText, setMessageText] = useState("");
    const [sending, setSending] = useState(false);

    // Grid & filter state
    const [filterDate, setFilterDate] = useState("");
    const [filterAcademyId, setFilterAcademyId] = useState("");
    const [filterBranchId, setFilterBranchId] = useState("");
    const [gridSearch, setGridSearch] = useState("");
    const [messages, setMessages] = useState([]);
    const [messagesLoading, setMessagesLoading] = useState(true);
    const [resendingId, setResendingId] = useState(null);
    const [adminInbox, setAdminInbox] = useState([]);
    const [adminInboxLoading, setAdminInboxLoading] = useState(false);
    const [adminUnreadCount, setAdminUnreadCount] = useState(0);

    // Feedback banners
    const [error, setError] = useState("");
    const [successMsg, setSuccessMsg] = useState("");

    // Pagination
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;

    const effectiveComposeAcademyId = isSuperAdmin ? composeAcademyId : assignedAcademyId;
    const effectiveComposeBranchId = isBranchAdmin ? assignedBranchId : composeBranchId;
    const effectiveFilterAcademyId = isSuperAdmin ? filterAcademyId : assignedAcademyId;
    const effectiveFilterBranchId = isBranchAdmin ? assignedBranchId : filterBranchId;

    // Load academies and branches
    useEffect(() => {
        if (!user || !isAllowed) return;
        let cancelled = false;
        async function loadOrgOptions() {
            try {
                const branchUrl = !isSuperAdmin && assignedAcademyId
                    ? `/api/branch?academy_id=${assignedAcademyId}`
                    : "/api/branch";
                const [aRes, bRes] = await Promise.all([
                    fetch("/api/academies", { cache: "no-store" }),
                    fetch(branchUrl, { cache: "no-store" }),
                ]);
                const [aJson, bJson] = await Promise.all([aRes.json(), bRes.json()]);
                if (cancelled) return;
                if (aRes.ok && aJson.success) {
                    setAcademies(aJson.data || []);
                }
                if (bRes.ok && bJson.success) {
                    setBranches(bJson.data || []);
                }
            } catch {
                // Non-fatal
            }
        }
        loadOrgOptions();
        return () => {
            cancelled = true;
        };
    }, [user, isAllowed, isSuperAdmin, assignedAcademyId]);

    // Load registered players for compose selection
    const loadPlayers = useCallback(async () => {
        if (!user || !isAllowed) return;
        setPlayersLoading(true);
        try {
            const params = new URLSearchParams();
            params.set("status", "1");
            if (effectiveComposeAcademyId) params.set("academy_id", effectiveComposeAcademyId);
            if (effectiveComposeBranchId) params.set("branch_id", effectiveComposeBranchId);

            const res = await fetch(`/api/admission-players?${params.toString()}`, {
                cache: "no-store",
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to load registered players.");
            }
            const loaded = json.data || [];
            setPlayers(loaded);
            // Prune selected IDs that are no longer in the scoped player list
            const validIds = new Set(loaded.map((p) => Number(p.id)));
            setSelectedPlayerIds((prev) => prev.filter((id) => validIds.has(Number(id))));
        } catch (err) {
            setError(err.message || "Failed to load registered players.");
        } finally {
            setPlayersLoading(false);
        }
    }, [user, isAllowed, effectiveComposeAcademyId, effectiveComposeBranchId]);

    const loadAdminRecipients = useCallback(async () => {
        if (!user || !isSuperAdmin) return;
        setAdminRecipientsLoading(true);
        try {
            const res = await fetch("/api/message-center/admin-recipients", { cache: "no-store" });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to load academy and branch admins.");
            }
            const loaded = Array.isArray(json.data) ? json.data : [];
            setAdminRecipients(loaded);
            const validIds = new Set(loaded.map((recipient) => Number(recipient.id)));
            setSelectedAdminIds((prev) => prev.filter((id) => validIds.has(Number(id))));
        } catch (err) {
            setError(err.message || "Failed to load academy and branch admins.");
        } finally {
            setAdminRecipientsLoading(false);
        }
    }, [user, isSuperAdmin]);

    const loadAdminInbox = useCallback(async () => {
        if (!user || !isAllowed) return;
        setAdminInboxLoading(true);
        try {
            const res = await fetch("/api/player-notifications", { cache: "no-store" });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to load received messages.");
            }
            const received = Array.isArray(json.data) ? json.data : [];
            setAdminInbox(received);
            setAdminUnreadCount(Number(json.unreadCount || 0));
        } catch (err) {
            setError(err.message || "Failed to load received messages.");
        } finally {
            setAdminInboxLoading(false);
        }
    }, [user, isAllowed]);

    const markAdminMessageRead = async (recipientId) => {
        try {
            const res = await fetch("/api/player-notifications", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "mark_read", recipient_id: recipientId }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to mark the message as read.");
            }
            setAdminInbox((prev) =>
                prev.map((item) =>
                    item.recipient_id === recipientId ? { ...item, is_read: true } : item
                )
            );
            setAdminUnreadCount((prev) => Math.max(0, prev - 1));
            window.dispatchEvent(new CustomEvent("player-notifications-updated"));
        } catch (err) {
            setError(err.message || "Failed to mark the message as read.");
        }
    };

    const markAllAdminMessagesRead = async () => {
        try {
            const res = await fetch("/api/player-notifications", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "mark_all_read" }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to mark messages as read.");
            }
            setAdminInbox((prev) => prev.map((item) => ({ ...item, is_read: true })));
            setAdminUnreadCount(0);
            window.dispatchEvent(new CustomEvent("player-notifications-updated"));
        } catch (err) {
            setError(err.message || "Failed to mark messages as read.");
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            loadPlayers();
        }, 0);
        return () => clearTimeout(timer);
    }, [loadPlayers]);

    useEffect(() => {
        const timer = setTimeout(() => loadAdminRecipients(), 0);
        return () => clearTimeout(timer);
    }, [loadAdminRecipients]);

    useEffect(() => {
        const timer = setTimeout(() => loadAdminInbox(), 0);
        return () => clearTimeout(timer);
    }, [loadAdminInbox]);

    // Load sent messages for grid
    const loadMessages = useCallback(async () => {
        if (!user || !isAllowed) return;
        setMessagesLoading(true);
        try {
            const params = new URLSearchParams();
            if (filterDate) params.set("date", filterDate);
            if (effectiveFilterAcademyId) params.set("academy_id", effectiveFilterAcademyId);
            if (effectiveFilterBranchId) params.set("branch_id", effectiveFilterBranchId);
            if (gridSearch.trim()) params.set("search", gridSearch.trim());

            const qs = params.toString();
            const res = await fetch(`/api/message-center${qs ? `?${qs}` : ""}`, {
                cache: "no-store",
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to load sent messages.");
            }
            setMessages(json.data || []);
            setPage(1);
        } catch (err) {
            setError(err.message || "Failed to load messages.");
        } finally {
            setMessagesLoading(false);
        }
    }, [user, isAllowed, filterDate, effectiveFilterAcademyId, effectiveFilterBranchId, gridSearch]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadMessages();
        }, 0);
        return () => clearTimeout(timer);
    }, [loadMessages]);

    // Branch options scoped by selected academy
    const composeBranchOptions = useMemo(() => {
        const effectiveAcad = isSuperAdmin ? composeAcademyId : assignedAcademyId;
        return branches.filter((b) => !effectiveAcad || Number(b.academy_id) === Number(effectiveAcad));
    }, [branches, isSuperAdmin, composeAcademyId, assignedAcademyId]);

    const filterBranchOptions = useMemo(() => {
        const effectiveAcad = isSuperAdmin ? filterAcademyId : assignedAcademyId;
        return branches.filter((b) => !effectiveAcad || Number(b.academy_id) === Number(effectiveAcad));
    }, [branches, isSuperAdmin, filterAcademyId, assignedAcademyId]);

    // Client-side search on registered players list
    const visiblePlayers = useMemo(() => {
        const q = playerSearch.trim().toLowerCase();
        if (!q) return players;
        return players.filter((p) => {
            const fullName = `${p.first_name || ""} ${p.last_name || ""}`.trim().toLowerCase();
            return (
                fullName.includes(q) ||
                String(p.admission_no || "").toLowerCase().includes(q) ||
                String(p.phone || "").toLowerCase().includes(q) ||
                String(p.email || "").toLowerCase().includes(q) ||
                String(p.branch_name || "").toLowerCase().includes(q)
            );
        });
    }, [players, playerSearch]);

    const visibleAdmins = useMemo(() => {
        const q = playerSearch.trim().toLowerCase();
        if (!q) return adminRecipients;
        return adminRecipients.filter((recipient) => {
            const fullName = `${recipient.first_name || ""} ${recipient.last_name || ""}`.trim().toLowerCase();
            return (
                fullName.includes(q) ||
                String(recipient.email || "").toLowerCase().includes(q) ||
                String(recipient.admin_role || "").toLowerCase().includes(q) ||
                String(recipient.academy_name || "").toLowerCase().includes(q) ||
                String(recipient.branch_name || "").toLowerCase().includes(q)
            );
        });
    }, [adminRecipients, playerSearch]);

    const visibleRecipients = recipientType === "admins" ? visibleAdmins : visiblePlayers;
    const activeSelectedIds = recipientType === "admins" ? selectedAdminIds : selectedPlayerIds;
    const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);

    const allVisibleSelected =
        visibleRecipients.length > 0 &&
        visibleRecipients.every((recipient) => selectedSet.has(Number(recipient.id)));

    const toggleRecipient = (recipientId) => {
        const id = Number(recipientId);
        const setSelected = recipientType === "admins" ? setSelectedAdminIds : setSelectedPlayerIds;
        setSelected((prev) =>
            prev.includes(id) ? prev.filter((selectedId) => selectedId !== id) : [...prev, id]
        );
    };

    const toggleSelectAllVisible = () => {
        const visibleIds = visibleRecipients.map((recipient) => Number(recipient.id));
        const setSelected = recipientType === "admins" ? setSelectedAdminIds : setSelectedPlayerIds;
        if (allVisibleSelected) {
            const visSet = new Set(visibleIds);
            setSelected((prev) => prev.filter((id) => !visSet.has(id)));
        } else {
            setSelected((prev) => Array.from(new Set([...prev, ...visibleIds])));
        }
    };

    const handleSendMessage = async (e) => {
        e.preventDefault();
        setError("");
        setSuccessMsg("");

        const trimmed = messageText.trim();
        if (activeSelectedIds.length === 0) {
            setError(recipientType === "admins"
                ? "Please select at least one academy or branch admin."
                : "Please select at least one registered player to send the message.");
            return;
        }
        if (!trimmed) {
            setError("Please enter a message before sending.");
            return;
        }

        setSending(true);
        try {
            const payload = {
                message: trimmed,
                ...(recipientType === "admins"
                    ? { recipient_type: "admin", recipient_user_ids: selectedAdminIds }
                    : {
                        player_ids: selectedPlayerIds,
                        academy_id: (isSuperAdmin ? composeAcademyId : assignedAcademyId) || null,
                        branch_id: (isBranchAdmin ? assignedBranchId : composeBranchId) || null,
                    }),
            };

            const res = await fetch("/api/message-center", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to send message.");
            }

            setMessageText("");
            if (recipientType === "admins") {
                setSelectedAdminIds([]);
            } else {
                setSelectedPlayerIds([]);
            }
            setSuccessMsg(json.message || "Message sent successfully.");
            await loadMessages();
        } catch (err) {
            setError(err.message || "Failed to send message.");
        } finally {
            setSending(false);
        }
    };

    const handleResend = async (row) => {
        setError("");
        setSuccessMsg("");
        setResendingId(row.id);
        try {
            const res = await fetch(`/api/message-center/${row.id}/resend`, {
                method: "POST",
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to resend message.");
            }
            setSuccessMsg(json.message || "Message resent successfully.");
            await loadMessages();
        } catch (err) {
            setError(err.message || "Failed to resend message.");
        } finally {
            setResendingId(null);
        }
    };

    const clearFilters = () => {
        setFilterDate("");
        setGridSearch("");
        if (isSuperAdmin) {
            setFilterAcademyId("");
            setFilterBranchId("");
        } else if (isAcademyAdmin) {
            setFilterBranchId("");
        }
    };

    if (!user) {
        return (
            <div className="container-fluid py-5 text-center text-muted">
                Loading Message Center...
            </div>
        );
    }

    if (!isAllowed) {
        return (
            <div className="container-fluid py-5">
                <div className="bg-white rounded-4 shadow-sm p-5 text-center mx-auto" style={{ maxWidth: 520 }}>
                    <ShieldAlert size={42} className="text-danger mb-3" />
                    <h4 className="fw-bold mb-2">Access Restricted</h4>
                    <p className="text-muted mb-0">
                        Only Super Admin, Academy Admin, and Branch Admin can access the Message Center.
                    </p>
                </div>
            </div>
        );
    }

    const totalPages = Math.ceil(messages.length / PAGE_SIZE) || 1;
    const pagedMessages = messages.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return (
        <div className="container-fluid pb-4">
            {/* Page Header */}
            <div className="bg-white rounded-4 shadow-sm p-4 mb-4">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                    <div>
                        <h3 className="mb-1 d-flex align-items-center gap-2 fw-bold" style={{ color: "#071E26" }}>
                            <MessageSquare size={24} style={{ color: "#00A88F" }} />
                            <span>Message Center</span>
                        </h3>
                        <p className="text-muted mb-0 small">
                            Send announcements to registered players or, as Super Admin, academy and branch admins.
                        </p>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                        <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: "rgba(0, 168, 143, 0.12)", color: "#063D43", fontSize: "0.82rem" }}>
                            Total Sent: {messages.length}
                        </span>
                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1"
                            onClick={() => {
                                loadPlayers();
                                loadAdminRecipients();
                                loadAdminInbox();
                                loadMessages();
                            }}
                            disabled={messagesLoading}
                        >
                            <RefreshCw size={14} className={messagesLoading ? "spin" : ""} />
                            <span>Refresh</span>
                        </button>
                    </div>
                </div>
            </div>

            {error && (
                <div className="alert alert-danger alert-dismissible fade show rounded-3 mb-3" role="alert">
                    {error}
                    <button type="button" className="btn-close" aria-label="Close" onClick={() => setError("")} />
                </div>
            )}
            {successMsg && (
                <div className="alert alert-success alert-dismissible fade show rounded-3 mb-3" role="alert">
                    {successMsg}
                    <button type="button" className="btn-close" aria-label="Close" onClick={() => setSuccessMsg("")} />
                </div>
            )}

            <div className="bg-white rounded-4 shadow-sm p-4 mb-4">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                    <div>
                        <h5 className="mb-1 fw-bold">Received Admin Messages</h5>
                        <span className="small text-muted">
                            {adminUnreadCount} unread of {adminInbox.length}
                        </span>
                    </div>
                    <div className="d-flex gap-2">
                        {adminUnreadCount > 0 && (
                            <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                onClick={markAllAdminMessagesRead}
                            >
                                Mark all read
                            </button>
                        )}
                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={loadAdminInbox}
                            disabled={adminInboxLoading}
                        >
                            <RefreshCw size={14} className={adminInboxLoading ? "spin" : ""} />
                            <span className="ms-1">Refresh</span>
                        </button>
                    </div>
                </div>
                {adminInboxLoading && adminInbox.length === 0 ? (
                    <div className="text-center text-muted py-3">Loading received messages...</div>
                ) : adminInbox.length === 0 ? (
                    <div className="text-center text-muted py-3">No messages have been sent to you.</div>
                ) : (
                    <div className="d-flex flex-column gap-2">
                        {adminInbox.map((item) => (
                            <div
                                key={item.recipient_id}
                                className={`border rounded-3 p-3 ${item.is_read ? "bg-light" : "border-primary-subtle"}`}
                            >
                                <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
                                    <div className="small text-muted">
                                        From <strong>{item.user_name || "Super Admin"}</strong>
                                        <span className="mx-2">·</span>
                                        {formatDisplayDate(item.date)}
                                    </div>
                                    {!item.is_read && (
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-link p-0 text-decoration-none"
                                            onClick={() => markAdminMessageRead(item.recipient_id)}
                                        >
                                            Mark read
                                        </button>
                                    )}
                                </div>
                                <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                                    {item.message}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Compose & Select Recipients Card */}
            <div className="bg-white rounded-4 shadow-sm p-4 mb-4">
                <form onSubmit={handleSendMessage}>
                    <div className="row g-4">
                        {/* Left: Recipient Selector */}
                        <div className="col-lg-7">
                            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                                <h5 className="mb-0 fw-bold d-flex align-items-center gap-2" style={{ color: "#071E26" }}>
                                    <Users size={18} style={{ color: "#00A88F" }} />
                                    <span>Select {recipientType === "admins" ? "Academy & Branch Admins" : "Registered Players"}</span>
                                </h5>
                                <span
                                    className="badge rounded-pill px-3 py-1"
                                    style={{
                                        backgroundColor: activeSelectedIds.length > 0 ? "#071E26" : "#e2e8f0",
                                        color: activeSelectedIds.length > 0 ? "#ffffff" : "#475569",
                                    }}
                                >
                                    {activeSelectedIds.length} Selected
                                </span>
                            </div>

                            {isSuperAdmin && (
                                <div className="btn-group btn-group-sm mb-3" role="group" aria-label="Select message recipients">
                                    <button
                                        type="button"
                                        className={`btn ${recipientType === "players" ? "btn-primary" : "btn-outline-primary"}`}
                                        onClick={() => setRecipientType("players")}
                                    >
                                        Players
                                    </button>
                                    <button
                                        type="button"
                                        className={`btn ${recipientType === "admins" ? "btn-primary" : "btn-outline-primary"}`}
                                        onClick={() => setRecipientType("admins")}
                                    >
                                        Academy & Branch Admins
                                    </button>
                                </div>
                            )}

                            {/* Recipient scope & search */}
                            <div className="row g-2 mb-3">
                                {recipientType === "players" && isSuperAdmin && (
                                    <div className="col-md-4">
                                        <select
                                            className="form-select form-select-sm"
                                            value={composeAcademyId}
                                            onChange={(e) => {
                                                setComposeAcademyId(e.target.value);
                                                setComposeBranchId("");
                                            }}
                                            aria-label="Filter players by academy"
                                        >
                                            <option value="">All Academies</option>
                                            {academies.map((a) => (
                                                <option key={a.id} value={a.id}>
                                                    {a.academy_name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                {recipientType === "players" && !isBranchAdmin && (
                                    <div className={isSuperAdmin ? "col-md-4" : "col-md-5"}>
                                        <select
                                            className="form-select form-select-sm"
                                            value={composeBranchId}
                                            onChange={(e) => setComposeBranchId(e.target.value)}
                                            aria-label="Filter players by branch"
                                        >
                                            <option value="">All Branches</option>
                                            {composeBranchOptions.map((b) => (
                                                <option key={b.id} value={b.id}>
                                                    {b.branch_name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                <div className={recipientType === "admins" || isBranchAdmin ? "col-12" : isSuperAdmin ? "col-md-4" : "col-md-7"}>
                                    <div className="input-group input-group-sm">
                                        <span className="input-group-text bg-light">
                                            <Search size={14} />
                                        </span>
                                        <input
                                            type="text"
                                            className="form-control"
                                            placeholder={recipientType === "admins"
                                                ? "Search admin, academy, branch, email..."
                                                : "Search player name, adm no, phone..."}
                                            value={playerSearch}
                                            onChange={(e) => setPlayerSearch(e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="d-flex justify-content-between align-items-center mb-2">
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                                    onClick={toggleSelectAllVisible}
                                    disabled={visibleRecipients.length === 0}
                                >
                                    {allVisibleSelected ? <CheckSquare size={14} /> : <Square size={14} />}
                                    <span>{allVisibleSelected ? "Unselect Visible" : `Select All (${visibleRecipients.length})`}</span>
                                </button>
                                {activeSelectedIds.length > 0 && (
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-link text-danger text-decoration-none p-0"
                                        onClick={() => {
                                            if (recipientType === "admins") setSelectedAdminIds([]);
                                            else setSelectedPlayerIds([]);
                                        }}
                                    >
                                        Clear Selection
                                    </button>
                                )}
                            </div>

                            <div
                                className="border rounded-3 overflow-auto"
                                style={{ maxHeight: "260px", backgroundColor: "#fafbfc" }}
                            >
                                {(recipientType === "admins" ? adminRecipientsLoading : playersLoading) ? (
                                    <div className="p-4 text-center text-muted small">
                                        {recipientType === "admins" ? "Loading academy and branch admins..." : "Loading registered players..."}
                                    </div>
                                ) : visibleRecipients.length === 0 ? (
                                    <div className="p-4 text-center text-muted small">
                                        {recipientType === "admins"
                                            ? "No academy or branch admins found."
                                            : "No registered players found for this filter."}
                                    </div>
                                ) : (
                                    <table className="table table-sm table-hover align-middle mb-0">
                                        <thead className="table-light sticky-top">
                                            <tr>
                                                <th style={{ width: 40 }} className="text-center">
                                                    <input
                                                        type="checkbox"
                                                        className="form-check-input"
                                                        checked={allVisibleSelected}
                                                        onChange={toggleSelectAllVisible}
                                                        aria-label="Select all visible players"
                                                    />
                                                </th>
                                                {recipientType === "admins" ? (
                                                    <>
                                                        <th>Admin</th>
                                                        <th>Role</th>
                                                        <th>Academy</th>
                                                        <th>Branch</th>
                                                    </>
                                                ) : (
                                                    <>
                                                        <th>Player</th>
                                                        <th>Admission No</th>
                                                        <th>Branch</th>
                                                        <th>Phone</th>
                                                    </>
                                                )}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {recipientType === "admins" ? visibleAdmins.map((recipient) => {
                                                const id = Number(recipient.id);
                                                const checked = selectedSet.has(id);
                                                const fullName =
                                                    `${recipient.first_name || ""} ${recipient.last_name || ""}`.trim() ||
                                                    `Admin #${recipient.id}`;
                                                return (
                                                    <tr
                                                        key={recipient.id}
                                                        onClick={() => toggleRecipient(id)}
                                                        style={{
                                                            cursor: "pointer",
                                                            backgroundColor: checked ? "rgba(0, 168, 143, 0.08)" : undefined,
                                                        }}
                                                    >
                                                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                                                            <input
                                                                type="checkbox"
                                                                className="form-check-input"
                                                                checked={checked}
                                                                onChange={() => toggleRecipient(id)}
                                                                aria-label={`Select ${fullName}`}
                                                            />
                                                        </td>
                                                        <td className="fw-semibold">
                                                            {fullName}
                                                            <span className="d-block small text-muted">{recipient.email || recipient.phone || "—"}</span>
                                                        </td>
                                                        <td className="small">{recipient.admin_role}</td>
                                                        <td className="small">{recipient.academy_name || "—"}</td>
                                                        <td className="small">{recipient.branch_name || "—"}</td>
                                                    </tr>
                                                );
                                            }) : visiblePlayers.map((p) => {
                                                const pid = Number(p.id);
                                                const checked = selectedSet.has(pid);
                                                const fullName =
                                                    `${p.first_name || ""} ${p.last_name || ""}`.trim() ||
                                                    `Player #${p.id}`;
                                                return (
                                                    <tr
                                                        key={p.id}
                                                        onClick={() => toggleRecipient(pid)}
                                                        style={{
                                                            cursor: "pointer",
                                                            backgroundColor: checked ? "rgba(0, 168, 143, 0.08)" : undefined,
                                                        }}
                                                    >
                                                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                                                            <input
                                                                type="checkbox"
                                                                className="form-check-input"
                                                                checked={checked}
                                                                onChange={() => toggleRecipient(pid)}
                                                                aria-label={`Select ${fullName}`}
                                                            />
                                                        </td>
                                                        <td className="fw-semibold">{fullName}</td>
                                                        <td className="small text-muted">{p.admission_no || "—"}</td>
                                                        <td className="small">{p.branch_name || "—"}</td>
                                                        <td className="small text-muted">{p.phone || "—"}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        </div>

                        {/* Right: Message Input */}
                        <div className="col-lg-5 d-flex flex-column justify-content-between">
                            <div>
                                <label htmlFor="message-center-textarea" className="form-label fw-bold" style={{ color: "#071E26" }}>
                                    Message Content <span className="text-danger">*</span>
                                </label>
                                <textarea
                                    id="message-center-textarea"
                                    className="form-control mb-2"
                                    rows={7}
                                    maxLength={2000}
                                    placeholder="Type your message here (e.g., Practice timing update, tournament schedule, fee reminder)..."
                                    value={messageText}
                                    onChange={(e) => setMessageText(e.target.value)}
                                />
                                <div className="d-flex justify-content-between align-items-center small text-muted mb-3">
                                    <span>
                                        {recipientType === "admins"
                                            ? "Selected admins will receive this in their message inbox and notification bell."
                                            : "Selected players will see this in their header notification bell."}
                                    </span>
                                    <span>{messageText.length}/2000</span>
                                </div>
                            </div>

                            <button
                                type="submit"
                                className="btn btn-primary w-100 py-2 fw-semibold d-inline-flex align-items-center justify-content-center gap-2"
                                disabled={sending || activeSelectedIds.length === 0 || !messageText.trim()}
                                style={{ backgroundColor: "#071E26", borderColor: "#071E26" }}
                            >
                                <Send size={16} />
                                <span>
                                    {sending
                                        ? "Sending Message..."
                                        : `Send Message (${activeSelectedIds.length} ${recipientType === "admins"
                                            ? `Admin${activeSelectedIds.length === 1 ? "" : "s"}`
                                            : `Player${activeSelectedIds.length === 1 ? "" : "s"}`})`}
                                </span>
                            </button>
                        </div>
                    </div>
                </form>
            </div>

            {/* Filters + Sent Messages Grid */}
            <div className="bg-white rounded-4 shadow-sm p-4">
                <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
                    <div className="d-flex flex-wrap align-items-end gap-3 flex-grow-1">
                        {/* Date Filter */}
                        <div style={{ minWidth: "170px" }}>
                            <label htmlFor="mc-filter-date" className="form-label small fw-semibold text-muted mb-1">
                                Date
                            </label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-light text-muted">
                                    <Calendar size={14} />
                                </span>
                                <input
                                    id="mc-filter-date"
                                    type="date"
                                    className="form-control"
                                    value={filterDate}
                                    onChange={(e) => setFilterDate(e.target.value)}
                                />
                            </div>
                        </div>

                        {/* Academy Filter */}
                        <div style={{ minWidth: "200px" }}>
                            <label htmlFor="mc-filter-academy" className="form-label small fw-semibold text-muted mb-1">
                                Academy
                            </label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-light text-muted">
                                    <Building2 size={14} />
                                </span>
                                <select
                                    id="mc-filter-academy"
                                    className="form-select"
                                    value={isSuperAdmin ? filterAcademyId : assignedAcademyId}
                                    disabled={!isSuperAdmin}
                                    onChange={(e) => {
                                        setFilterAcademyId(e.target.value);
                                        setFilterBranchId("");
                                    }}
                                >
                                    {isSuperAdmin ? (
                                        <>
                                            <option value="">All Academies</option>
                                            {academies.map((a) => (
                                                <option key={a.id} value={a.id}>
                                                    {a.academy_name}
                                                </option>
                                            ))}
                                        </>
                                    ) : (
                                        <option value={assignedAcademyId}>
                                            {academies.find((a) => Number(a.id) === Number(assignedAcademyId))?.academy_name ||
                                                user?.academy_name ||
                                                "Assigned Academy"}
                                        </option>
                                    )}
                                </select>
                            </div>
                        </div>

                        {/* Branch Filter */}
                        <div style={{ minWidth: "200px" }}>
                            <label htmlFor="mc-filter-branch" className="form-label small fw-semibold text-muted mb-1">
                                Branch
                            </label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-light text-muted">
                                    <GitBranch size={14} />
                                </span>
                                <select
                                    id="mc-filter-branch"
                                    className="form-select"
                                    value={isBranchAdmin ? assignedBranchId : filterBranchId}
                                    disabled={isBranchAdmin}
                                    onChange={(e) => setFilterBranchId(e.target.value)}
                                >
                                    {isBranchAdmin ? (
                                        <option value={assignedBranchId}>
                                            {branches.find((b) => Number(b.id) === Number(assignedBranchId))?.branch_name ||
                                                user?.branch_name ||
                                                "Assigned Branch"}
                                        </option>
                                    ) : (
                                        <>
                                            <option value="">All Branches</option>
                                            {filterBranchOptions.map((b) => (
                                                <option key={b.id} value={b.id}>
                                                    {b.branch_name}
                                                </option>
                                            ))}
                                        </>
                                    )}
                                </select>
                            </div>
                        </div>

                        {/* Search Filter */}
                        <div style={{ minWidth: "220px", flexGrow: 1, maxWidth: "300px" }}>
                            <label htmlFor="mc-filter-search" className="form-label small fw-semibold text-muted mb-1">
                                Search
                            </label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-light text-muted">
                                    <Search size={14} />
                                </span>
                                <input
                                    id="mc-filter-search"
                                    type="text"
                                    className="form-control"
                                    placeholder="Message, sender, player..."
                                    value={gridSearch}
                                    onChange={(e) => setGridSearch(e.target.value)}
                                />
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={clearFilters}
                    >
                        Clear Filters
                    </button>
                </div>

                {/* Sent Messages Table (No Edit / No Delete — Only Resend) */}
                <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                            <tr>
                                <th>ID</th>
                                <th style={{ minWidth: 260 }}>Message</th>
                                <th style={{ minWidth: 140 }}>Date</th>
                                <th>Academy</th>
                                <th>Branch</th>
                                <th>Sent By</th>
                                <th style={{ minWidth: 180 }}>Recipients</th>
                                <th className="text-end">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {messagesLoading ? (
                                <tr>
                                    <td colSpan={8} className="text-center py-4 text-muted">
                                        Loading sent messages...
                                    </td>
                                </tr>
                            ) : pagedMessages.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="text-center py-4 text-muted">
                                        No messages found for the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                pagedMessages.map((row) => {
                                    const recipientNames = (row.recipients || [])
                                        .map((r) => r.recipient_type === "admin"
                                            ? `${r.player_name}${r.admin_role ? ` (${r.admin_role})` : ""}`
                                            : r.player_name || r.admission_no)
                                        .filter(Boolean);
                                    const adminAudience = row.recipients?.some((recipient) => recipient.recipient_type === "admin");
                                    const previewNames =
                                        recipientNames.length <= 2
                                            ? recipientNames.join(", ")
                                            : `${recipientNames.slice(0, 2).join(", ")} +${recipientNames.length - 2} more`;

                                    return (
                                        <tr key={row.id}>
                                            <td className="fw-semibold text-muted">#{row.id}</td>
                                            <td>
                                                <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                                                    {row.message}
                                                </div>
                                                {row.resend_of_id && (
                                                    <span className="badge bg-info-subtle text-info-emphasis mt-1">
                                                        Resent from #{row.resend_of_id}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="small text-nowrap">{formatDisplayDate(row.date)}</td>
                                            <td className="small">{row.academy_name || "All / N/A"}</td>
                                            <td className="small">{row.branch_name || "All Branches"}</td>
                                            <td className="small fw-semibold">{row.user_name || "Admin"}</td>
                                            <td>
                                                <div className="d-flex flex-column gap-1">
                                                    <span className="badge bg-light text-dark border align-self-start">
                                                        {row.recipient_count || 0} {adminAudience ? "Admin" : "Player"}
                                                        {Number(row.recipient_count) === 1 ? "" : "s"} ({row.read_count || 0} read)
                                                    </span>
                                                    {previewNames && (
                                                        <span className="small text-muted" title={recipientNames.join(", ")}>
                                                            {previewNames}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="text-end">
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                                                    onClick={() => handleResend(row)}
                                                    disabled={resendingId === row.id}
                                                >
                                                    <RotateCw size={14} className={resendingId === row.id ? "spin" : ""} />
                                                    <span>{resendingId === row.id ? "Resending..." : "Resend"}</span>
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {messages.length > PAGE_SIZE && (
                    <div className="mt-3">
                        <Pagination
                            page={page}
                            totalPages={totalPages}
                            total={messages.length}
                            pageSize={PAGE_SIZE}
                            onPageChange={setPage}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}
