"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRight,
    Bell,
    CheckCheck,
    ChevronDown,
    Clock,
    Globe,
    LogOut,
    Menu,
    RefreshCw,
    Shield,
    ShoppingBag,
    ShoppingCart,
    UserCircle,
    X,
} from "lucide-react";
import { logout } from "../../components/utils/auth";
import { useUser } from "./UserContext";
import { useCart } from "../../(website)/components/cart/CartContext";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import styles from "./Header.module.css";

const MOBILE_PAGE_TITLES = {
    dashboard: "Dashboard",
    "player-dashboard": "Player Portal",
    academies: "Academies",
    branches: "Branches",
    "age-groups": "Age Groups",
    programs: "Programs",
    batches: "Training Batches",
    "batch-coaches": "Batch Coaches",
    "batch-players": "Batch Players",
    "user-programs": "User Programs",
    "individual-training": "1:1 Training",
    "admission-players": "Admissions",
    staff: "Staff Directory",
    "staff-salary": "Staff Salary",
    "staff-salary-payments": "Salary Payroll",
    "staff-salary-transactions": "Salary Ledger",
    coaches: "Coaches",
    umpires: "Umpires",
    users: "Users & Access",
    attendance: "Attendance",
    "player-attendance": "Player Attendance",
    "player-program-fees": "Fee Collection",
    "player-fees-matrix": "12M Fee Matrix",
    "player-payments": "Fee Receipts",
    "fee-status": "Match & Tourney Fees",
    grounds: "Grounds",
    "external-grounds": "External Grounds",
    "external-ground-bookings": "External Ground Requests",
    "external-ground-history": "Booking History",
    "external-ground-reports": "Booking Reports",
    "ground-availability": "Availability",
    "ground-bookings": "Ground Bookings",
    "ground-booking-requests": "Booking Requests",
    "ground-payments": "Ground Payments",
    matches: "Matches",
    tournaments: "Tournaments",
    teams: "Teams",
    orders: "Orders",
    "my-orders": "My Orders",
    cart: "My Cart",
    account: "My Account",
    "academy-subscriptions": "Subscriptions",
    "message-center": "Message Center",
    "player-messages": "My Messages",
};

function formatSegmentTitle(seg) {
    return String(seg || "")
        .split("-")
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
}

function getMobileHeaderInfo(pathname) {
    const clean = String(pathname || "").replace(/\/+$/, "");
    const parts = clean.split("/").filter(Boolean); // ["next_panel", "staff", "new"]
    const section = parts[1] || "dashboard";
    const sub = parts[2] || "";
    const action = parts[3] || "";

    const baseTitle = MOBILE_PAGE_TITLES[section] || formatSegmentTitle(section);
    let title = baseTitle;
    let showBack = false;
    let backHref = "/next_panel/dashboard";

    if (parts.length >= 3) {
        showBack = true;
        backHref = `/next_panel/${section}`;
        if (sub === "new") {
            title = `New ${baseTitle.replace(/s$/, "")}`;
        } else if (action === "edit") {
            title = `Edit ${baseTitle.replace(/s$/, "")}`;
        } else if (sub === "center") {
            title = "Match Center";
        } else {
            title = `${baseTitle} Details`;
        }
    }

    return { title, showBack, backHref };
}

function formatNotifDate(val) {
    if (!val) return "";
    const s = String(val);
    const datePart = s.slice(0, 10);
    const [y, m, d] = datePart.split("-");
    const timePart = s.length >= 16 ? s.slice(11, 16) : "";
    const formatted = d && m && y ? `${d}/${m}/${y}` : datePart;
    return timePart ? `${formatted} • ${timePart}` : formatted;
}

function getDisplayName(user) {
    return [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "User";
}

export default function Header({ onToggleSidebar, isMobileOpen = false }) {
    const router = useRouter();
    const pathname = usePathname();
    const menuRef = useRef(null);
    const notifRef = useRef(null);
    const playerNotifRef = useRef(null);
    const { user } = useUser();
    const { itemCount: cartItemCount } = useCart();
    const [isOpen, setIsOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [notifItems, setNotifItems] = useState([]);
    const [notifLoading, setNotifLoading] = useState(false);
    const [playerNotifOpen, setPlayerNotifOpen] = useState(false);
    const [playerNotifs, setPlayerNotifs] = useState([]);
    const [playerUnreadCount, setPlayerUnreadCount] = useState(0);
    const [playerNotifLoading, setPlayerNotifLoading] = useState(false);

    const displayName = getDisplayName(user);
    const imageUrl = normalizeUploadUrl(user?.profile_image, "users");
    const userRole = user?.user_type || "Admin";
    const isSuperAdmin = Boolean(
        user?.isSuperAdmin ||
        userRole.toLowerCase().includes("super")
    );
    const isPlayer = Boolean(
        user?.isPlayer ||
        String(user?.role || "").toUpperCase() === "PLAYER" ||
        userRole.toLowerCase().includes("player") ||
        String(user?.user_type || "") === "7"
    );
    const isMessageCenterAdmin = Boolean(
        user?.isSuperAdmin ||
        user?.isAcademyAdmin ||
        user?.isBranchAdmin ||
        ["SUPER_ADMIN", "ACADEMY_ADMIN", "BRANCH_ADMIN"].includes(String(user?.role || "").toUpperCase()) ||
        ["superadmin", "academyadmin", "branchadmin"].includes(userRole.toLowerCase().replace(/[^a-z0-9]/g, ""))
    );
    const hasMessageNotifications = isPlayer || isMessageCenterAdmin;
    const messageInboxHref = isPlayer ? "/next_panel/player-messages" : "/next_panel/message-center";

    const fetchSubscriptionAlerts = useCallback(async () => {
        const res = await fetch("/api/academy-subscriptions");
        const json = await res.json();
        if (!res.ok || !json.success || !Array.isArray(json.data)) return null;
        return json.data
            .filter(
                (item) =>
                    item.subscription_status === "expired" ||
                    item.subscription_status === "grace_period"
            )
            .sort((a, b) => {
                if (a.subscription_status !== b.subscription_status) {
                    return a.subscription_status === "expired" ? -1 : 1;
                }
                return Number(a.grace_days_remaining || 0) - Number(b.grace_days_remaining || 0);
            });
    }, []);

    const loadSubscriptionAlerts = useCallback(async () => {
        if (!isSuperAdmin) return;
        setNotifLoading(true);
        try {
            const alerts = await fetchSubscriptionAlerts();
            if (alerts) setNotifItems(alerts);
        } catch {
            // Silent fail so header remains responsive
        } finally {
            setNotifLoading(false);
        }
    }, [isSuperAdmin, fetchSubscriptionAlerts]);

    useEffect(() => {
        if (!isSuperAdmin) return;
        let cancelled = false;
        (async () => {
            try {
                const alerts = await fetchSubscriptionAlerts();
                if (!cancelled && alerts) {
                    setNotifItems(alerts);
                }
            } catch {
                // Silent fail
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [isSuperAdmin, fetchSubscriptionAlerts]);

    const fetchPlayerNotifications = useCallback(async () => {
        const [msgRes, sysRes] = await Promise.allSettled([
            fetch("/api/player-notifications", { cache: "no-store" }),
            fetch("/api/notifications?limit=25", { cache: "no-store" }),
        ]);

        let msgItems = [];
        let msgUnread = 0;
        if (msgRes.status === "fulfilled" && msgRes.value.ok) {
            const json = await msgRes.value.json().catch(() => ({}));
            if (json?.success) {
                msgItems = (Array.isArray(json.data) ? json.data : []).map((item) => ({
                    ...item,
                    _source: "message",
                    _key: `msg-${item.recipient_id}`,
                    _sortTime: new Date(item.date || item.created_at || 0).getTime() || 0,
                }));
                msgUnread = Number(json.unreadCount || 0);
            }
        }

        let sysItems = [];
        let sysUnread = 0;
        if (sysRes.status === "fulfilled" && sysRes.value.ok) {
            const sysJson = await sysRes.value.json().catch(() => ({}));
            sysItems = (Array.isArray(sysJson.data) ? sysJson.data : []).map((item) => ({
                ...item,
                recipient_id: `sys-${item.id}`,
                system_id: item.id,
                user_name: item.title || "External Ground Alert",
                date: item.created_at,
                is_read: Number(item.is_read) === 1,
                _source: "system",
                _key: `sys-${item.id}`,
                _sortTime: new Date(item.created_at || 0).getTime() || 0,
            }));
            sysUnread = Number(sysJson.unreadCount || 0);
        }

        const combined = [...sysItems, ...msgItems].sort((a, b) => {
            if (Boolean(a.is_read) !== Boolean(b.is_read)) {
                return a.is_read ? 1 : -1;
            }
            return b._sortTime - a._sortTime;
        });

        return {
            items: combined,
            unreadCount: msgUnread + sysUnread,
        };
    }, []);

    const loadPlayerNotifications = useCallback(async () => {
        if (!hasMessageNotifications) return;
        setPlayerNotifLoading(true);
        try {
            const result = await fetchPlayerNotifications();
            if (result) {
                setPlayerNotifs(result.items);
                setPlayerUnreadCount(result.unreadCount);
            }
        } catch {
            // Silent fail so header remains responsive
        } finally {
            setPlayerNotifLoading(false);
        }
    }, [hasMessageNotifications, fetchPlayerNotifications]);

    const markPlayerNotificationRead = useCallback(async (itemOrId) => {
        const isSystem = typeof itemOrId === "object" && itemOrId?._source === "system";
        const keyToMatch = typeof itemOrId === "object" ? itemOrId.recipient_id : itemOrId;
        setPlayerNotifs((prev) =>
            prev.map((item) =>
                item.recipient_id === keyToMatch ? { ...item, is_read: true } : item
            )
        );
        setPlayerUnreadCount((prev) => Math.max(0, prev - 1));
        try {
            if (isSystem) {
                await fetch("/api/notifications", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "mark_read", notification_id: itemOrId.system_id }),
                });
            } else {
                await fetch("/api/player-notifications", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "mark_read", recipient_id: keyToMatch }),
                });
            }
            window.dispatchEvent(new CustomEvent("player-notifications-updated"));
        } catch {
            // Ignore network error; next refresh reconciles
        }
    }, []);

    const markAllPlayerNotificationsRead = useCallback(async () => {
        setPlayerNotifs((prev) => prev.map((item) => ({ ...item, is_read: true })));
        setPlayerUnreadCount(0);
        try {
            await Promise.allSettled([
                fetch("/api/player-notifications", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "mark_all_read" }),
                }),
                fetch("/api/notifications", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "mark_all_read" }),
                }),
            ]);
            window.dispatchEvent(new CustomEvent("player-notifications-updated"));
        } catch {
            // Ignore network error
        }
    }, []);

    useEffect(() => {
        if (!hasMessageNotifications) return;
        let cancelled = false;
        const refresh = async () => {
            try {
                const result = await fetchPlayerNotifications();
                if (!cancelled && result) {
                    setPlayerNotifs(result.items);
                    setPlayerUnreadCount(result.unreadCount);
                }
            } catch {
                // Silent fail
            }
        };
        refresh();
        const interval = setInterval(refresh, 60000);
        window.addEventListener("focus", refresh);
        window.addEventListener("player-notifications-updated", refresh);
        return () => {
            cancelled = true;
            clearInterval(interval);
            window.removeEventListener("focus", refresh);
            window.removeEventListener("player-notifications-updated", refresh);
        };
    }, [hasMessageNotifications, pathname, fetchPlayerNotifications]);

    useEffect(() => {
        function closeOnOutsideClick(event) {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setIsOpen(false);
            }
            if (notifRef.current && !notifRef.current.contains(event.target)) {
                setNotifOpen(false);
            }
            if (playerNotifRef.current && !playerNotifRef.current.contains(event.target)) {
                setPlayerNotifOpen(false);
            }
        }

        function closeOnEscape(event) {
            if (event.key === "Escape") {
                setIsOpen(false);
                setNotifOpen(false);
                setPlayerNotifOpen(false);
            }
        }

        document.addEventListener("mousedown", closeOnOutsideClick);
        document.addEventListener("keydown", closeOnEscape);
        return () => {
            document.removeEventListener("mousedown", closeOnOutsideClick);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, []);
    const academyTitle = isSuperAdmin
        ? "CST SPORTS"
        : (user?.academy_name || "CST SPORTS");
    const portalTagTitle = isSuperAdmin
        ? "Super Admin Portal"
        : (user?.branch_name ? `${user.branch_name} • Management Panel` : "Management Panel");
    const mobileHeader = getMobileHeaderInfo(pathname);

    return (
        <header className={styles.header}>
            <div className={styles.leftSection}>
                {/* Mobile Nested Back Button (< 768px on sub-routes) */}
                {mobileHeader.showBack ? (
                    <button
                        type="button"
                        className={styles.mobileBackBtn}
                        onClick={() => router.push(mobileHeader.backHref)}
                        aria-label="Go back"
                        title="Back"
                    >
                        <ArrowLeft size={20} />
                    </button>
                ) : (
                    <button
                        type="button"
                        className={styles.hamburgerBtn}
                        onClick={onToggleSidebar}
                        aria-label={isMobileOpen ? "Close navigation" : "Open navigation"}
                        aria-expanded={isMobileOpen}
                    >
                        {isMobileOpen ? <X size={22} /> : <Menu size={22} />}
                    </button>
                )}

                {/* Logo visible on Tablet (768px-991px) */}
                <Link href="/next_panel/dashboard" className={styles.headerBrand} title={academyTitle}>
                    <img
                        src="/images/website/CSTCricketAcademyLogo.png"
                        alt={academyTitle}
                        className={styles.headerLogo}
                    />
                </Link>

                {/* Native App Title on Phones (< 768px) */}
                <div className={styles.mobileAppTitleWrap}>
                    <span className={styles.mobileAppTitle}>{mobileHeader.title}</span>
                    <span className={styles.mobileAppSubtitle}>{academyTitle}</span>
                </div>

                <div className={styles.headerTagline}>
                    <span className={styles.academyName}>{academyTitle}</span>
                    <span className={styles.portalTag}>{portalTagTitle}</span>
                </div>
            </div>

            <div className={styles.rightSection}>
                {/* Quick Link to Public Website */}
                <Link
                    href="/"
                    target="_blank"
                    className={styles.websiteBtn}
                    title="Open public website in a new tab"
                >
                    <Globe size={15} />
                    <span className={styles.websiteBtnText}>Visit Website</span>
                </Link>

                {/* Quick Link to My Cart with Live Item Count */}
                <Link
                    href="/next_panel/cart"
                    className={styles.notifButton}
                    title={`My Cart (${cartItemCount})`}
                    aria-label={`My Cart (${cartItemCount} items)`}
                >
                    <ShoppingCart size={18} />
                    {cartItemCount > 0 && (
                        <span className={styles.notifBadge}>
                            {cartItemCount > 99 ? "99+" : cartItemCount}
                        </span>
                    )}
                </Link>

                {/* Super Admin Subscription Alerts Notification */}
                {isSuperAdmin && (
                    <div className={styles.notifMenu} ref={notifRef}>
                        <button
                            type="button"
                            className={styles.notifButton}
                            onClick={() => {
                                const nextOpen = !notifOpen;
                                setNotifOpen(nextOpen);
                                setIsOpen(false);
                                if (nextOpen) loadSubscriptionAlerts();
                            }}
                            aria-expanded={notifOpen}
                            aria-label="Subscription expiry and grace period notifications"
                            title="Subscription Notifications"
                        >
                            <Bell size={18} />
                            {notifItems.length > 0 && (
                                <span className={styles.notifBadge}>
                                    {notifItems.length > 99 ? "99+" : notifItems.length}
                                </span>
                            )}
                        </button>

                        {notifOpen && (
                            <div className={styles.notifDropdown} role="menu" aria-label="Subscription notifications">
                                <div className={styles.notifHeader}>
                                    <div className={styles.notifTitleWrap}>
                                        <span className={styles.notifTitle}>Subscription Alerts</span>
                                        <span className={styles.notifCountPill}>{notifItems.length}</span>
                                    </div>
                                    <button
                                        type="button"
                                        className={styles.notifRefreshBtn}
                                        onClick={loadSubscriptionAlerts}
                                        disabled={notifLoading}
                                        title="Refresh alerts"
                                        aria-label="Refresh subscription alerts"
                                    >
                                        <RefreshCw size={14} className={notifLoading ? "spin" : ""} />
                                    </button>
                                </div>

                                <div className={styles.notifBody}>
                                    {notifLoading && notifItems.length === 0 ? (
                                        <div className={styles.notifEmpty}>Loading alerts...</div>
                                    ) : notifItems.length === 0 ? (
                                        <div className={styles.notifEmpty}>
                                            No expired or grace-period academy subscriptions.
                                        </div>
                                    ) : (
                                        notifItems.map((item) => {
                                            const isExpired = item.subscription_status === "expired";
                                            const daysLeft = Number(item.grace_days_remaining || 0);
                                            return (
                                                <button
                                                    key={item.academy_id}
                                                    type="button"
                                                    className={styles.notifItem}
                                                    onClick={() => {
                                                        setNotifOpen(false);
                                                        router.push("/next_panel/academy-subscriptions");
                                                    }}
                                                    role="menuitem"
                                                >
                                                    <div className={styles.notifItemTop}>
                                                        <span className={styles.notifAcademyName}>
                                                            {item.academy_name}
                                                        </span>
                                                        <span
                                                            className={`${styles.notifStatusPill} ${
                                                                isExpired ? styles.notifExpired : styles.notifGrace
                                                            }`}
                                                        >
                                                            {isExpired ? (
                                                                <>
                                                                    <AlertTriangle size={11} /> Expired
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Clock size={11} /> Grace ({daysLeft}d)
                                                                </>
                                                            )}
                                                        </span>
                                                    </div>
                                                    <div className={styles.notifItemMeta}>
                                                        <span>
                                                            {item.academy_code ? `${item.academy_code} • ` : ""}
                                                            {item.plan_name || "Subscription"}
                                                        </span>
                                                        <span>
                                                            {isExpired
                                                                ? `Ended: ${item.subscription_end_date || "-"}`
                                                                : `Grace ends: ${item.grace_end_date || "-"}`}
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })
                                    )}
                                </div>

                                <Link
                                    href="/next_panel/academy-subscriptions"
                                    className={styles.notifFooterLink}
                                    onClick={() => setNotifOpen(false)}
                                >
                                    <span>Manage Academy Subscriptions</span>
                                    <ArrowRight size={14} />
                                </Link>
                            </div>
                        )}
                    </div>
                )}

                {/* Player and admin message notifications */}
                {hasMessageNotifications && (
                    <div className={styles.notifMenu} ref={playerNotifRef}>
                        <button
                            type="button"
                            className={styles.notifButton}
                            onClick={() => {
                                const nextOpen = !playerNotifOpen;
                                setPlayerNotifOpen(nextOpen);
                                setIsOpen(false);
                                if (nextOpen) loadPlayerNotifications();
                            }}
                            aria-expanded={playerNotifOpen}
                            aria-label="Message notifications"
                            title="Notifications"
                        >
                            <Bell size={18} />
                            {playerUnreadCount > 0 && (
                                <span className={styles.notifBadge}>
                                    {playerUnreadCount > 99 ? "99+" : playerUnreadCount}
                                </span>
                            )}
                        </button>

                        {playerNotifOpen && (
                            <div className={styles.notifDropdown} role="menu" aria-label="Message notifications">
                                <div className={styles.notifHeader}>
                                    <div className={styles.notifTitleWrap}>
                                        <span className={styles.notifTitle}>Notifications</span>
                                        <span className={styles.notifCountPill}>
                                            {playerUnreadCount > 0 ? `${playerUnreadCount} new` : playerNotifs.length}
                                        </span>
                                    </div>
                                    <div className={styles.notifHeaderActions}>
                                        {playerUnreadCount > 0 && (
                                            <button
                                                type="button"
                                                className={styles.notifMarkAllBtn}
                                                onClick={markAllPlayerNotificationsRead}
                                                title="Mark all as read"
                                            >
                                                <CheckCheck size={13} />
                                                <span>Mark all read</span>
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            className={styles.notifRefreshBtn}
                                            onClick={loadPlayerNotifications}
                                            disabled={playerNotifLoading}
                                            title="Refresh notifications"
                                            aria-label="Refresh notifications"
                                        >
                                            <RefreshCw size={14} className={playerNotifLoading ? "spin" : ""} />
                                        </button>
                                    </div>
                                </div>

                                <div className={styles.notifBody}>
                                    {(() => {
                                        const unreadList = playerNotifs.filter((item) => !item.is_read);
                                        if (playerNotifLoading && playerNotifs.length === 0) {
                                            return <div className={styles.notifEmpty}>Loading notifications...</div>;
                                        }
                                        if (unreadList.length === 0) {
                                            return (
                                                <div className={styles.notifEmpty}>
                                                    No unread notifications. View all messages below.
                                                </div>
                                            );
                                        }
                                        return unreadList.map((item) => (
                                            <button
                                                key={item._key || item.recipient_id}
                                                type="button"
                                                className={`${styles.notifItem} ${styles.playerNotifUnread}`}
                                                onClick={() => {
                                                    markPlayerNotificationRead(item);
                                                    setPlayerNotifOpen(false);
                                                    if (item._source === "system" && item.action_url) {
                                                        router.push(item.action_url);
                                                    } else {
                                                        router.push(`${messageInboxHref}?msg=${item.recipient_id}`);
                                                    }
                                                }}
                                                role="menuitem"
                                            >
                                                <div className={styles.notifItemTop}>
                                                    <span className={styles.playerNotifSender}>
                                                        <span className={styles.playerUnreadDot} />
                                                        {item._source === "system" ? (item.title || "Booking Alert") : `From: ${item.user_name || "Admin"}`}
                                                    </span>
                                                    <span className={styles.playerNewPill}>New</span>
                                                </div>
                                                <div className={styles.playerNotifMessage}>
                                                    {item.message}
                                                </div>
                                                <div className={styles.notifItemMeta}>
                                                    <span>
                                                        {item._source === "system"
                                                            ? (item.notification_type === "external_ground_booking_request" ? "External Ground Request" : "Ground Booking Update")
                                                            : (item.branch_name || item.academy_name || "Academy")}
                                                    </span>
                                                    <span>{formatNotifDate(item.date)}</span>
                                                </div>
                                            </button>
                                        ));
                                    })()}
                                </div>

                                <Link
                                    href={messageInboxHref}
                                    className={styles.notifFooterLink}
                                    onClick={() => setPlayerNotifOpen(false)}
                                >
                                    <span>View All Messages ({playerNotifs.length})</span>
                                    <ArrowRight size={14} />
                                </Link>
                            </div>
                        )}
                    </div>
                )}

                {/* User Menu */}
                <div className={styles.userMenu} ref={menuRef}>
                    <button
                        type="button"
                        className={styles.userButton}
                        onClick={() => setIsOpen((open) => !open)}
                        aria-expanded={isOpen}
                        aria-label="Open user menu"
                    >
                        {imageUrl ? (
                            <Image className={styles.avatar} src={imageUrl} width={32} height={32} alt="" unoptimized />
                        ) : (
                            <div className={styles.avatarFallback}>
                                <UserCircle size={32} strokeWidth={1.8} />
                            </div>
                        )}
                        <div className={styles.userMeta}>
                            <span className={styles.userName}>{displayName}</span>
                            <span className={styles.userRoleBadge}>{userRole}</span>
                            {user?.academy_name && !isSuperAdmin && (
                                <span className={styles.userAcademyText} title={user.academy_name}>
                                    {user.academy_name}
                                </span>
                            )}
                        </div>
                        <ChevronDown size={15} className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ""}`} />
                    </button>

                    {isOpen && (
                        <div className={styles.dropdown} role="menu">
                            <div className={styles.userSummary}>
                                {imageUrl ? (
                                    <Image className={styles.largeAvatar} src={imageUrl} width={42} height={42} alt="" unoptimized />
                                ) : (
                                    <div className={styles.largeAvatarFallback}>
                                        <UserCircle size={42} strokeWidth={1.5} />
                                    </div>
                                )}
                                <div className={styles.userDetails}>
                                    <strong className={styles.detailName}>{displayName}</strong>
                                    <span className={styles.detailEmail}>{user?.email || user?.appointment_no || "Signed-in user"}</span>
                                    <span className={styles.detailRole}>
                                        <Shield size={12} className="inline me-1" />
                                        {userRole}
                                    </span>
                                    {user?.academy_name && (
                                        <span className={styles.detailAcademy} title={user.academy_name}>
                                            {isSuperAdmin
                                                ? "🌐 All Academies (Super Admin)"
                                                : `🏫 ${user.academy_name}${user?.branch_name ? ` (${user.branch_name})` : ""}`}
                                        </span>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    className={styles.closeButton}
                                    onClick={() => setIsOpen(false)}
                                    aria-label="Close user menu"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <div className={styles.divider} />

                            <Link
                                href="/next_panel/account"
                                className={styles.dropdownLink}
                                onClick={() => setIsOpen(false)}
                            >
                                <UserCircle size={15} />
                                <span>My Account</span>
                            </Link>

                            <Link
                                href="/next_panel/cart"
                                className={styles.dropdownLink}
                                onClick={() => setIsOpen(false)}
                            >
                                <ShoppingCart size={15} />
                                <span>My Cart ({cartItemCount})</span>
                            </Link>

                            <Link
                                href="/next_panel/my-orders"
                                className={styles.dropdownLink}
                                onClick={() => setIsOpen(false)}
                            >
                                <ShoppingBag size={15} />
                                <span>My Orders</span>
                            </Link>

                            <Link
                                href="/"
                                target="_blank"
                                className={styles.dropdownLink}
                                onClick={() => setIsOpen(false)}
                            >
                                <Globe size={15} />
                                <span>Preview Public Website</span>
                            </Link>

                            <div className={styles.divider} />

                            <button
                                type="button"
                                className={styles.logoutButton}
                                onClick={() => logout(router)}
                                role="menuitem"
                            >
                                <LogOut size={16} />
                                <span>Sign Out</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
