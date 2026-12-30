"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
    Activity,
    Banknote,
    Calendar,
    CalendarCheck,
    ChevronDown,
    ChevronRight,
    Circle,
    CreditCard,
    DollarSign,
    Film,
    FolderTree,
    Image,
    Images,
    Layers,
    LayoutDashboard,
    Mail,
    Menu,
    MessageSquare,
    Package,
    Receipt,
    Settings,
    ShieldCheck,
    Key,
    ShoppingBag,
    ShoppingCart,
    Store,
    UserCheck,
    UserCircle,
    Users,
    Video,
    X,
    RefreshCw,
    Swords,
    Award,
    Trophy,
    MapPin,
    ClipboardList,
    History,
    BarChart3,
    QrCode,
} from "lucide-react";
import styles from "./Sidebar.module.css";
import Header from "./Header";
import MobileBottomNav from "./MobileBottomNav";
import { useUser } from "./UserContext";
import { useCart } from "../../(website)/components/cart/CartContext";
import { getUserRole, ROLES } from "../../components/lib/rbac-rules";
import PageLoader, { PageProgressBar, PageLoadingContext } from "./PageLoader";
import GracePeriodModal from "./GracePeriodModal";

const iconMap = {
    "player-dashboard": LayoutDashboard,
    "my-orders": ShoppingBag,
    "my-cart": ShoppingCart,
    cart: ShoppingCart,
    storefront: Store,
    shop: Store,
    orders: ShoppingBag,
    account: UserCircle,
    "user-circle": UserCircle,
    "shopping-bag": ShoppingBag,
    "shopping-cart": ShoppingCart,
    "layout-dashboard": LayoutDashboard,
    dashboard: LayoutDashboard,
    settings: Settings,
    users: Users,
    "public-users": Users,
    "store-management": ShoppingBag,
    products: Package,
    package: Package,
    "product-categories": FolderTree,
    "product-images": Images,
    "product-stock": Layers,
    "product-stock-ledger": BarChart3,
    "bar-chart-3": BarChart3,
    "order-payments": CreditCard,
    "umpire-payments": CreditCard,
    "credit-card": CreditCard,
    "match-fee-status": CreditCard,
    "fee-status": CreditCard,
    shield: ShieldCheck,
    key: Key,
    "password-resets": Key,
    calendar: Calendar,
    "calendar-check": CalendarCheck,
    attendance: CalendarCheck,
    "staff-user-management": Users,
    "user-weekly-off": Calendar,
    "staff-salary": CreditCard,
    "staff-salary-payments": Banknote,
    "staff-salary-transactions": Receipt,
    banknote: Banknote,
    receipt: Receipt,
    "financial-summary": DollarSign,
    "dollar-sign": DollarSign,
    "ground-booking-requests": CalendarCheck,
    "ground-bookings": CalendarCheck,
    "ground-availability": Calendar,
    layers: Layers,
    batches: Layers,
    umpires: UserCheck,
    whistle: UserCheck,
    "user-check": UserCheck,
    swords: Swords,
    matches: Swords,
    award: Award,
    trophy: Trophy,
    tournaments: Trophy,
    "tournament-management": Trophy,
    "tournament-teams": ShieldCheck,
    "tournament-matches": Swords,
    "tournament-standings": Layers,
    "tournament-results": Award,
    "batch-coaches": UserCheck,
    "batch-players": Users,
    "individual-training": Activity,
    gallery: Images,
    "gallery-management": Images,
    "gallery-categories": FolderTree,
    "gallery-albums": Film,
    "gallery-images": Image,
    "gallery-videos": Video,
    subscriptions: Award,
    "subscription-plans": Layers,
    "academy-subscriptions": ShieldCheck,
    "subscription-payments": CreditCard,
    "subscription-history": Calendar,
    "subscription-reports": DollarSign,
    "qr-code": QrCode,
    "saas-qr-management": QrCode,
    "qr-receive-amount": QrCode,
    "message-center": MessageSquare,
    "demo-leads": Mail,
    "login-logs": ShieldCheck,
    "external-ground-management": MapPin,
    "external-grounds": MapPin,
    "external-ground-bookings": ClipboardList,
    "external-ground-history": History,
    "external-ground-reports": BarChart3,
};

function normalizePath(value) {
    if (!value || value === "/") return "/";
    const path = value.startsWith("/") ? value : `/${value}`;
    return path.length > 1 ? path.replace(/\/$/, "") : path;
}

function normalizeMenuPath(value) {
    const path = normalizePath(value);
    if (path === "/" || path === "/shop") return path;
    return path.startsWith("/next_panel/") ? path : `/next_panel${path}`;
}

function buildTree(menus) {
    const byId = new Map(menus.map((menu) => [menu.id, { ...menu, children: [] }]));
    const roots = [];

    byId.forEach((menu) => {
        if (menu.parent_id && byId.has(menu.parent_id)) {
            byId.get(menu.parent_id).children.push(menu);
        } else {
            roots.push(menu);
        }
    });

    return roots;
}

function hasVisibleMenu(menu) {
    return Boolean(menu.menu_url) || menu.children.some(hasVisibleMenu);
}

function MenuIcon({ name }) {
    const Icon = iconMap[String(name || "").toLowerCase()] || Circle;
    return <Icon size={17} strokeWidth={1.8} aria-hidden="true" />;
}

function MenuNode({ menu, siblingMenus, pathname, openMenus, setOpenMenus, closeSidebar, onNavigate, isReadOnlyPlayer, cartItemCount = 0 }) {
    const menuPath = normalizePath(menu.menu_url);
    const hasChildren = menu.children.length > 0;
    const isActive = menuPath !== "/" && (pathname === menuPath || pathname.startsWith(`${menuPath}/`));
    const hasOpenSibling = siblingMenus.some((sibling) => sibling.id !== menu.id && openMenus.has(sibling.id));
    const isOpen = openMenus.has(menu.id) || (isActive && !hasOpenSibling);
    const isCartItem = menuPath === "/next_panel/cart" || String(menu.menu_key || "").toLowerCase() === "my-cart";

    const isRestrictedForPlayer = Boolean(
        isReadOnlyPlayer &&
        menuPath &&
        menuPath !== "/next_panel/player-dashboard" &&
        menuPath !== "next_panel/player-dashboard"
    );

    function toggleMenu() {
        if (isRestrictedForPlayer) {
            alert("Contact to Academy Administrator");
            return;
        }
        setOpenMenus((current) => {
            const next = new Set(current);
            if (next.has(menu.id)) next.delete(menu.id);
            else {
                siblingMenus.forEach((sibling) => {
                    if (sibling.id !== menu.id) next.delete(sibling.id);
                });
                next.add(menu.id);
            }
            return next;
        });
    }

    return (
        <li className={styles.menuItem}>
            {hasChildren ? (
                <button
                    type="button"
                    className={`${styles.menuButton} ${isActive ? styles.active : ""}`}
                    onClick={toggleMenu}
                    aria-expanded={isOpen}
                    title={menu.menu_title || menu.menu_name}
                >
                    <span className={styles.menuLabel}>
                        <MenuIcon name={menu.menu_icon} />
                        <span>{menu.menu_title || menu.menu_name}</span>
                    </span>
                    {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
            ) : (
                <Link
                    href={isRestrictedForPlayer ? "#" : menuPath}
                    className={`${styles.menuButton} ${isActive ? styles.active : ""}`}
                    title={menu.menu_title || menu.menu_name}
                    onClick={(e) => {
                        if (isRestrictedForPlayer) {
                            e.preventDefault();
                            alert("Contact to Academy Administrator");
                            return;
                        }
                        closeSidebar();
                        if (onNavigate && menuPath !== pathname) {
                            onNavigate(menuPath);
                        }
                    }}
                >
                    <span className={styles.menuLabel}>
                        <MenuIcon name={menu.menu_icon} />
                        <span>{menu.menu_title || menu.menu_name}</span>
                    </span>
                    {isCartItem && (
                        <span
                            className={`${styles.menuBadge} ${
                                isActive ? styles.menuBadgeActive : cartItemCount === 0 ? styles.menuBadgeZero : ""
                            }`}
                            aria-label={`${cartItemCount} items in cart`}
                        >
                            {cartItemCount}
                        </span>
                    )}
                </Link>
            )}

            {hasChildren && isOpen && (
                <ul className={styles.submenu}>
                    {menu.children.map((child) => (
                        <MenuNode
                            key={child.id}
                            menu={child}
                            siblingMenus={menu.children}
                            pathname={pathname}
                            openMenus={openMenus}
                            setOpenMenus={setOpenMenus}
                            closeSidebar={closeSidebar}
                            onNavigate={onNavigate}
                            isReadOnlyPlayer={isReadOnlyPlayer}
                            cartItemCount={cartItemCount}
                        />
                    ))}
                </ul>
            )}
        </li>
    );
}

export default function Sidebar({ children }) {
    const pathname = usePathname();
    const { user } = useUser();
    const { itemCount: cartItemCount } = useCart();
    const [menus, setMenus] = useState([]);
    const [menusLoading, setMenusLoading] = useState(true);
    const [menuReloadKey, setMenuReloadKey] = useState(0);
    const [openMenus, setOpenMenus] = useState(new Set());
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [error, setError] = useState("");

    // Page route transition & manual loading states
    const [isRouteLoading, setIsRouteLoading] = useState(false);
    const [isManualLoading, setIsManualLoading] = useState(false);
    const isPageLoading = isRouteLoading || isManualLoading;

    const handleNavigate = (targetPath) => {
        if (targetPath && targetPath !== pathname) {
            setIsRouteLoading(true);
        }
    };

    const handleRetryMenus = () => {
        setMenuReloadKey((k) => k + 1);
    };

    // When pathname changes, route transition has completed
    useEffect(() => {
        const timer = setTimeout(() => {
            setIsRouteLoading(false);
            setIsManualLoading(false);
        }, 150);
        return () => clearTimeout(timer);
    }, [pathname]);

    // Safety timeout so page loader NEVER gets stuck indefinitely
    useEffect(() => {
        if (!isPageLoading) return;
        const safetyTimer = setTimeout(() => {
            setIsRouteLoading(false);
            setIsManualLoading(false);
        }, 2500);
        return () => clearTimeout(safetyTimer);
    }, [isPageLoading]);

    // Safety timeout so menu skeleton loader NEVER gets stuck
    useEffect(() => {
        if (!menusLoading) return;
        const menuSafetyTimer = setTimeout(() => {
            setMenusLoading(false);
        }, 3000);
        return () => clearTimeout(menuSafetyTimer);
    }, [menusLoading]);

    // Intercept clicks on links pointing to /next_panel and browser history navigation
    useEffect(() => {
        function handleLinkClick(e) {
            const anchor = e.target.closest("a");
            if (!anchor) return;
            const href = anchor.getAttribute("href");
            if (
                href &&
                href.startsWith("/next_panel") &&
                !anchor.target &&
                !e.ctrlKey &&
                !e.metaKey &&
                !e.shiftKey
            ) {
                try {
                    const url = new URL(anchor.href, window.location.origin);
                    if (url.pathname !== window.location.pathname) {
                        setIsRouteLoading(true);
                    }
                } catch (_) {}
            }
        }

        function handlePopState() {
            setIsRouteLoading(true);
        }

        document.addEventListener("click", handleLinkClick);
        window.addEventListener("popstate", handlePopState);

        return () => {
            document.removeEventListener("click", handleLinkClick);
            window.removeEventListener("popstate", handlePopState);
        };
    }, []);

    const currentUserType = String(user?.user_type || user?.role || "").toLowerCase().trim();
    const isPlayer = currentUserType.includes("player") || currentUserType === "7" || getUserRole(user) === ROLES.PLAYER;
    const isSuperAdmin = currentUserType === "super admin" || currentUserType === "superadmin" || currentUserType.includes("super");

    // Prevent body scroll when mobile sidebar drawer is open
    useEffect(() => {
        if (isMobileOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [isMobileOpen]);

    // Close mobile sidebar on route change
    const [prevPathname, setPrevPathname] = useState(pathname);
    if (prevPathname !== pathname) {
        setPrevPathname(pathname);
        setIsMobileOpen(false);
    }

    useEffect(() => {
        let cancelled = false;

        async function loadMenus() {
            setMenusLoading(true);
            setError("");
            try {
                const response = await fetch(
                    "/api/menu?limit=100&is_sidebar=1&is_active=1&status=1&is_deleted=0",
                    { cache: "no-store" }
                );
                const result = await response.json();

                if (!response.ok || !result.success) {
                    throw new Error(result.message || "Unable to load navigation");
                }

                const allMenus = (result.data || []).map((menu) => ({
                    ...menu,
                    menu_url: normalizeMenuPath(menu.menu_url),
                    parent_id: menu.parent_id == null ? null : Number(menu.parent_id),
                }));

                const session = JSON.parse(sessionStorage.getItem("auth_session") || "null");
                const permissions = session?.permissions || JSON.parse(
                    sessionStorage.getItem("auth_permissions") || "[]"
                );
                const userType = String(session?.user?.user_type || user?.user_type || "").toLowerCase().trim();
                const userIsSuperAdmin =
                    userType === "super admin" ||
                    userType === "superadmin" ||
                    userType.includes("super") ||
                    (Array.isArray(permissions) && (
                        permissions.includes("*") ||
                        permissions.some((p) => p === "*" || p?.permission_name === "*" || p?.menu_url === "*")
                    ));
                const effectiveUser = session?.user || user;
                const role = getUserRole(effectiveUser);
                const userIsPlayer = role === ROLES.PLAYER || userType.includes("player") || userType === "7";

                let filtered = [];

                if (role === ROLES.SUPER_ADMIN || userIsSuperAdmin) {
                    // Super admin has all admin menus (excluding player-only views and student enquiry menus)
                    filtered = allMenus.filter((m) => {
                        const key = String(m.menu_key || "").toLowerCase();
                        const url = String(m.menu_url || "").toLowerCase();
                        const name = String(m.menu_name || m.menu_title || "").toLowerCase();
                        if (
                            key === "player-messages" ||
                            url.includes("/player-messages") ||
                            key === "student-enquiries" ||
                            key === "student-enquiries-flowup" ||
                            url.includes("/student-enquiries") ||
                            name === "student enquiries" ||
                            name === "enquiry follow-ups"
                        ) {
                            return false;
                        }
                        return true;
                    });
                    if (!filtered.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/demo-leads" || m.menu_key === "demo-leads")) {
                        filtered.push({
                            id: 99971,
                            parent_id: null,
                            menu_key: "demo-leads",
                            menu_name: "Demo Enquiries",
                            menu_title: "Demo Enquiries",
                            menu_url: "/next_panel/demo-leads",
                            menu_icon: "demo-leads",
                            menu_order: 8,
                        });
                    }
                    if (!filtered.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/login-logs" || m.menu_key === "login-logs")) {
                        filtered.push({
                            id: 99972,
                            parent_id: null,
                            menu_key: "login-logs",
                            menu_name: "Login Audit Logs",
                            menu_title: "Login Audit Logs",
                            menu_url: "/next_panel/login-logs",
                            menu_icon: "login-logs",
                            menu_order: 9,
                        });
                    }
                    if (!filtered.some((m) => m.menu_key === "external-ground-management" || normalizeMenuPath(m.menu_url) === "/next_panel/external-grounds")) {
                        filtered.push(
                            {
                                id: 99980,
                                parent_id: null,
                                menu_key: "external-ground-management",
                                menu_name: "External Ground Management",
                                menu_title: "External Ground Management",
                                menu_url: null,
                                menu_icon: "external-ground-management",
                                menu_order: 5,
                            },
                            {
                                id: 99981,
                                parent_id: 99980,
                                menu_key: "external-grounds",
                                menu_name: "External Ground Master",
                                menu_title: "External Ground Master",
                                menu_url: "/next_panel/external-grounds",
                                menu_icon: "external-grounds",
                                menu_order: 1,
                            },
                            {
                                id: 99982,
                                parent_id: 99980,
                                menu_key: "external-ground-bookings",
                                menu_name: "Booking Requests",
                                menu_title: "Booking Requests",
                                menu_url: "/next_panel/external-ground-bookings",
                                menu_icon: "external-ground-bookings",
                                menu_order: 2,
                            },
                            {
                                id: 99983,
                                parent_id: 99980,
                                menu_key: "external-ground-history",
                                menu_name: "Booking History",
                                menu_title: "Booking History",
                                menu_url: "/next_panel/external-ground-history",
                                menu_icon: "external-ground-history",
                                menu_order: 3,
                            },
                            {
                                id: 99984,
                                parent_id: 99980,
                                menu_key: "external-ground-reports",
                                menu_name: "Booking Reports",
                                menu_title: "Booking Reports",
                                menu_url: "/next_panel/external-ground-reports",
                                menu_icon: "external-ground-reports",
                                menu_order: 4,
                            }
                        );
                    }
                    const subsParent = filtered.find((m) => m.menu_key === "subscriptions" || String(m.menu_title || "").toLowerCase().includes("saas subscription"));
                    if (
                        subsParent &&
                        !filtered.some(
                            (m) =>
                                normalizeMenuPath(m.menu_url) === "/next_panel/saas-subscriptions/qr-management" ||
                                m.menu_key === "saas-qr-management"
                        )
                    ) {
                        filtered.push({
                            id: 99985,
                            parent_id: subsParent.id,
                            menu_key: "saas-qr-management",
                            menu_name: "QR Code Management",
                            menu_title: "QR Code Management",
                            menu_url: "/next_panel/saas-subscriptions/qr-management",
                            menu_icon: "qr-code",
                            menu_order: 6,
                        });
                    }
                } else if (role === ROLES.ACADEMY_ADMIN) {
                    // Academy Admin: Full operational modules, strictly excluding System Menus, external Academies master, Super Admin Enquiries & Super-Admin-only SaaS controls
                    const systemKeys = new Set(["Menus", "Menu", "Menu-p", "Permissions", "Roles", "User roles", "Permissions_in", "Academies", "player-messages", "Student Enquiries", "Enquiry Follow-ups", "Student Enquiries Flowup", "student-enquiries", "student-enquiries-flowup", "saas-qr-management", "subscription-reports", "subscription-history"]);
                    filtered = allMenus.filter((m) => {
                        if (systemKeys.has(m.menu_key) || systemKeys.has(m.menu_name)) return false;
                        if ([3, 10].includes(m.parent_id)) return false;
                        if (m.menu_url && (
                            m.menu_url.includes("/menu") ||
                            m.menu_url.includes("/permissions") ||
                            m.menu_url.includes("/academies") ||
                            m.menu_url.includes("/player-dashboard") ||
                            m.menu_url.includes("/player-messages") ||
                            m.menu_url.includes("/student-enquiries") ||
                            m.menu_url.includes("/demo-leads") ||
                            m.menu_url.includes("/saas-subscriptions") ||
                            m.menu_url.includes("/subscription-reports") ||
                            m.menu_url.includes("/subscription-history")
                        )) return false;
                        return true;
                    });
                    if (!filtered.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/message-center" || m.menu_key === "message-center")) {
                        filtered.push({
                            id: 99970,
                            parent_id: null,
                            menu_key: "message-center",
                            menu_name: "Message Center",
                            menu_title: "Message Center",
                            menu_url: "/next_panel/message-center",
                            menu_icon: "message-center",
                            menu_order: 9,
                        });
                    }
                    if (!filtered.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/login-logs" || m.menu_key === "login-logs")) {
                        filtered.push({
                            id: 99972,
                            parent_id: null,
                            menu_key: "login-logs",
                            menu_name: "Login Audit Logs",
                            menu_title: "Login Audit Logs",
                            menu_url: "/next_panel/login-logs",
                            menu_icon: "login-logs",
                            menu_order: 10,
                        });
                    }
                } else if (role === ROLES.BRANCH_ADMIN) {
                    // Branch Admin: Branch-level operations only, excluding Academy & Branch configuration, System Menus, Super Admin Enquiries & Super-Admin-only SaaS controls
                    const branchExcludedKeys = new Set(["Menus", "Menu", "Menu-p", "Permissions", "Roles", "User roles", "Permissions_in", "Academies", "Branches", "player-messages", "Student Enquiries", "Enquiry Follow-ups", "Student Enquiries Flowup", "student-enquiries", "student-enquiries-flowup", "saas-qr-management", "subscription-reports", "subscription-history"]);
                    filtered = allMenus.filter((m) => {
                        if (branchExcludedKeys.has(m.menu_key) || branchExcludedKeys.has(m.menu_name)) return false;
                        if ([3, 10].includes(m.parent_id) || m.id === 7) return false;
                        if (m.menu_url && (
                            m.menu_url.includes("/menu") ||
                            m.menu_url.includes("/permissions") ||
                            m.menu_url.includes("/academies") ||
                            m.menu_url.includes("/branches") ||
                            m.menu_url.includes("/player-dashboard") ||
                            m.menu_url.includes("/player-messages") ||
                            m.menu_url.includes("/student-enquiries") ||
                            m.menu_url.includes("/demo-leads") ||
                            m.menu_url.includes("/saas-subscriptions") ||
                            m.menu_url.includes("/subscription-reports") ||
                            m.menu_url.includes("/subscription-history")
                        )) return false;
                        return true;
                    });
                    if (!filtered.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/message-center" || m.menu_key === "message-center")) {
                        filtered.push({
                            id: 99970,
                            parent_id: null,
                            menu_key: "message-center",
                            menu_name: "Message Center",
                            menu_title: "Message Center",
                            menu_url: "/next_panel/message-center",
                            menu_icon: "message-center",
                            menu_order: 9,
                        });
                    }
                    if (!filtered.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/login-logs" || m.menu_key === "login-logs")) {
                        filtered.push({
                            id: 99972,
                            parent_id: null,
                            menu_key: "login-logs",
                            menu_name: "Login Audit Logs",
                            menu_title: "Login Audit Logs",
                            menu_url: "/next_panel/login-logs",
                            menu_icon: "login-logs",
                            menu_order: 10,
                        });
                    }
                } else if (role === ROLES.ACCOUNTANT) {
                    // Accountant: ONLY accounts and finance related modules + Attendance + Dashboard
                    const accountantUrls = new Set([
                        "/next_panel/dashboard",
                        "/next_panel/attendance",
                        "/next_panel/fee-status",
                        "/next_panel/fee-payments",
                        "/next_panel/player-attendance",
                        "/next_panel/player-program-fees",
                        "/next_panel/player-payments",
                        "/next_panel/player-fees-matrix",
                        "/next_panel/ground-payments",
                        "/next_panel/umpire-payments",
                        "/next_panel/financial-summary",
                        "/next_panel/cart",
                        "/next_panel/my-orders",
                        "/next_panel/orders",
                        "/next_panel/order-payments",
                    ]);
                    filtered = allMenus.filter((m) => {
                        if (m.id === 34 || m.menu_key === "accounts") return true;
                        if (m.id === 54 || m.menu_key === "Product_Master") return false;
                        return accountantUrls.has(m.menu_url);
                    });
                } else if (role === ROLES.COACH) {
                    // Coach: Dashboard, My Batches, Batch Players, All Assigned Batch Player Fees, Attendance, My Orders, Account
                    const coachUrls = new Set([
                        "/next_panel/dashboard",
                        "/next_panel/batches",
                        "/next_panel/batch-players",
                        "/next_panel/player-program-fees",
                        "/next_panel/player-fees-matrix",
                        "/next_panel/fee-status",
                        "/next_panel/player-attendance",
                        "/next_panel/attendance",
                        "/next_panel/cart",
                        "/next_panel/my-orders",
                        "/next_panel/account",
                    ]);
                    const coachItems = allMenus
                        .filter((m) => coachUrls.has(normalizeMenuPath(m.menu_url)) || coachUrls.has(m.menu_url))
                        .map((m) => {
                            const url = normalizeMenuPath(m.menu_url) || m.menu_url;
                            if (url === "/next_panel/dashboard") {
                                return { ...m, parent_id: null, menu_url: url, menu_name: "Dashboard", menu_title: "Dashboard", menu_icon: "layout-dashboard", menu_order: 0 };
                            }
                            if (url === "/next_panel/batches") {
                                return { ...m, parent_id: null, menu_url: url, menu_name: "My Batches", menu_title: "My Batches", menu_icon: "layers", menu_order: 1 };
                            }
                            if (url === "/next_panel/batch-players") {
                                return { ...m, parent_id: null, menu_url: url, menu_name: "Batch Players", menu_title: "Batch Players", menu_icon: "users", menu_order: 2 };
                            }
                            if (url === "/next_panel/player-program-fees") {
                                return { ...m, parent_id: null, menu_url: url, menu_name: "Monthly & Program Fees", menu_title: "Monthly & Program Fees", menu_icon: "receipt", menu_order: 3 };
                            }
                            if (url === "/next_panel/player-fees-matrix") {
                                return { ...m, parent_id: null, menu_url: url, menu_name: "12-Month Fee Matrix", menu_title: "12-Month Fee Matrix", menu_icon: "calendar", menu_order: 4 };
                            }
                            if (url === "/next_panel/fee-status") {
                                return { ...m, parent_id: null, menu_url: url, menu_name: "Fee Status", menu_title: "Fee Status", menu_icon: "fee-status", menu_order: 5 };
                            }
                            if (url === "/next_panel/player-attendance") {
                                return { ...m, parent_id: null, menu_url: url, menu_name: "Player Attendance", menu_title: "Player Attendance", menu_icon: "calendar-check", menu_order: 6 };
                            }
                            if (url === "/next_panel/attendance") {
                                return { ...m, parent_id: null, menu_url: url, menu_name: "My Attendance", menu_title: "My Attendance", menu_icon: "calendar-check", menu_order: 7 };
                            }
                            if (url === "/next_panel/my-orders") {
                                return { ...m, parent_id: null, menu_key: "my-orders", menu_url: url, menu_name: "My Orders", menu_title: "My Orders", menu_icon: "shopping-bag", menu_order: 9 };
                            }
                            if (url === "/next_panel/account") {
                                return { ...m, parent_id: null, menu_url: url, menu_name: "Account", menu_title: "Account", menu_icon: "account", menu_order: 11 };
                            }
                            return { ...m, parent_id: null, menu_url: url };
                        });

                    const requiredCoachMenus = [
                        { id: 99990, menu_key: "dashboard", menu_name: "Dashboard", menu_url: "/next_panel/dashboard", menu_icon: "layout-dashboard", menu_order: 0 },
                        { id: 99981, menu_key: "batches", menu_name: "My Batches", menu_url: "/next_panel/batches", menu_icon: "layers", menu_order: 1 },
                        { id: 99982, menu_key: "batch-players", menu_name: "Batch Players", menu_url: "/next_panel/batch-players", menu_icon: "users", menu_order: 2 },
                        { id: 99983, menu_key: "player-program-fees", menu_name: "Monthly & Program Fees", menu_url: "/next_panel/player-program-fees", menu_icon: "receipt", menu_order: 3 },
                        { id: 99984, menu_key: "player-fees-matrix", menu_name: "12-Month Fee Matrix", menu_url: "/next_panel/player-fees-matrix", menu_icon: "calendar", menu_order: 4 },
                        { id: 99985, menu_key: "fee-status", menu_name: "Fee Status", menu_url: "/next_panel/fee-status", menu_icon: "fee-status", menu_order: 5 },
                        { id: 99986, menu_key: "player-attendance", menu_name: "Player Attendance", menu_url: "/next_panel/player-attendance", menu_icon: "calendar-check", menu_order: 6 },
                        { id: 99987, menu_key: "attendance", menu_name: "My Attendance", menu_url: "/next_panel/attendance", menu_icon: "calendar-check", menu_order: 7 },
                        { id: 99979, menu_key: "my-cart", menu_name: "My Cart", menu_url: "/next_panel/cart", menu_icon: "shopping-cart", menu_order: 8 },
                        { id: 99988, menu_key: "my-orders", menu_name: "My Orders", menu_url: "/next_panel/my-orders", menu_icon: "shopping-bag", menu_order: 9 },
                        { id: 99978, menu_key: "shop", menu_name: "Pro Shop", menu_url: "/shop", menu_icon: "storefront", menu_order: 10 },
                        { id: 99989, menu_key: "account", menu_name: "Account", menu_url: "/next_panel/account", menu_icon: "account", menu_order: 11 },
                    ];

                    const presentCoachUrls = new Set(coachItems.map((m) => normalizeMenuPath(m.menu_url)));
                    requiredCoachMenus.forEach((reqItem) => {
                        if (!presentCoachUrls.has(reqItem.menu_url)) {
                            coachItems.push({ ...reqItem, parent_id: null, menu_title: reqItem.menu_name });
                            presentCoachUrls.add(reqItem.menu_url);
                        }
                    });

                    filtered = coachItems.sort((a, b) => (Number(a.menu_order) || 99) - (Number(b.menu_order) || 99));
                } else if (userIsPlayer) {
                    // PLAYER SPECIFIC MENU RULES:
                    // 1. "Player Dashboard" is shown at the top. General "Dashboard" (/next_panel/dashboard) is removed.
                    // 2. Ground/Slot Booking and administrative management menus MUST NOT be shown.
                    // 3. Permitted player menus: Player Dashboard, My Attendance, My Fee Status, My Program Fees, My Orders, Account.
                    const playerAllowedUrls = new Set([
                        "/next_panel/player-dashboard",
                        "/next_panel/attendance",
                        "/next_panel/fee-status",
                        "/next_panel/player-program-fees",
                        "/next_panel/player-messages",
                        "/next_panel/cart",
                        "/next_panel/orders",
                        "/next_panel/my-orders",
                        "/next_panel/account",
                    ]);

                    (Array.isArray(permissions) ? permissions : []).forEach((p) => {
                        const url = typeof p === "string" ? normalizeMenuPath(p) : normalizeMenuPath(p?.menu_url);
                        if (
                            url &&
                            url !== "/" &&
                            url !== "/next_panel/dashboard" &&
                            !url.includes("product") &&
                            !url.includes("stock") &&
                            !url.includes("order-payments") &&
                            !url.includes("ground") &&
                            !url.includes("slot")
                        ) {
                            playerAllowedUrls.add(url);
                        }
                    });

                    const playerItems = allMenus
                        .filter((m) => {
                            // Strictly remove general dashboard and all Ground/Slot pages for player
                            if (
                                m.menu_url === "/next_panel/dashboard" ||
                                m.menu_key === "dashboard"
                            ) return false;
                            const rawKey = String(m.menu_key || "").toLowerCase();
                            const rawUrl = String(m.menu_url || "").toLowerCase();
                            if (rawKey.includes("ground") || rawKey.includes("slot") || rawUrl.includes("ground") || rawUrl.includes("slot")) {
                                return false;
                            }
                            if (m.id === 54 || m.menu_key === "Product_Master" || m.menu_key === "store-management") return false;
                            if (["product-categories", "products", "product-images", "product-stock", "order-payments"].includes(m.menu_key)) return false;
                            const normUrl = normalizeMenuPath(m.menu_url);
                            return playerAllowedUrls.has(normUrl) || playerAllowedUrls.has(m.menu_url) || m.menu_key === "player-dashboard";
                        })
                        .map((m) => {
                            // Present player items cleanly at top level
                            const normUrl = normalizeMenuPath(m.menu_url);
                            if (normUrl === "/next_panel/player-dashboard" || m.menu_key === "player-dashboard") {
                                return {
                                    ...m,
                                    parent_id: null,
                                    menu_url: "/next_panel/player-dashboard",
                                    menu_name: "Player Dashboard",
                                    menu_title: "Player Dashboard",
                                    menu_icon: "player-dashboard",
                                    menu_order: 0,
                                };
                            }
                            if (normUrl === "/next_panel/attendance" || m.menu_key === "attendance") {
                                return {
                                    ...m,
                                    parent_id: null,
                                    menu_url: "/next_panel/attendance",
                                    menu_name: "My Attendance",
                                    menu_title: "My Attendance",
                                    menu_icon: "calendar-check",
                                    menu_order: 1,
                                };
                            }
                            if (normUrl === "/next_panel/fee-status" || m.menu_key === "match-fee-status" || m.menu_key === "fee-status") {
                                return {
                                    ...m,
                                    parent_id: null,
                                    menu_url: "/next_panel/fee-status",
                                    menu_name: "My Fee Status",
                                    menu_title: "My Fee Status",
                                    menu_icon: "fee-status",
                                    menu_order: 2,
                                };
                            }
                            if (normUrl === "/next_panel/player-program-fees" || m.menu_key === "player-program-fees") {
                                return {
                                    ...m,
                                    parent_id: null,
                                    menu_url: "/next_panel/player-program-fees",
                                    menu_name: "My Program Fees",
                                    menu_title: "My Program Fees",
                                    menu_icon: "receipt",
                                    menu_order: 3,
                                };
                            }
                            if (normUrl === "/next_panel/player-messages" || m.menu_key === "player-messages") {
                                return {
                                    ...m,
                                    parent_id: null,
                                    menu_url: "/next_panel/player-messages",
                                    menu_name: "My Messages",
                                    menu_title: "My Messages",
                                    menu_icon: "message-center",
                                    menu_order: 4,
                                };
                            }
                            if (normUrl === "/next_panel/cart" || m.menu_key === "my-cart" || m.menu_key === "cart") {
                                return {
                                    ...m,
                                    parent_id: null,
                                    menu_key: "my-cart",
                                    menu_url: "/next_panel/cart",
                                    menu_name: "My Cart",
                                    menu_title: "My Cart",
                                    menu_icon: "shopping-cart",
                                    menu_order: 5,
                                };
                            }
                            if (normUrl === "/next_panel/orders" || m.menu_key === "orders" || normUrl === "/next_panel/my-orders") {
                                return {
                                    ...m,
                                    parent_id: null,
                                    menu_key: "my-orders",
                                    menu_url: "/next_panel/my-orders",
                                    menu_name: "My Orders",
                                    menu_title: "My Orders",
                                    menu_icon: "shopping-bag",
                                    menu_order: 6,
                                };
                            }
                            if (normUrl === "/next_panel/account" || m.menu_key === "account") {
                                return {
                                    ...m,
                                    parent_id: null,
                                    menu_url: "/next_panel/account",
                                    menu_name: "Account",
                                    menu_title: "Account",
                                    menu_icon: "account",
                                    menu_order: 8,
                                };
                            }
                            return {
                                ...m,
                                parent_id: null,
                                menu_url: normUrl,
                            };
                        });

                    if (!playerItems.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/player-dashboard" || m.menu_key === "player-dashboard")) {
                        playerItems.unshift({
                            id: 99991,
                            parent_id: null,
                            menu_key: "player-dashboard",
                            menu_name: "Player Dashboard",
                            menu_title: "Player Dashboard",
                            menu_url: "/next_panel/player-dashboard",
                            menu_icon: "player-dashboard",
                            menu_order: 0,
                        });
                    }

                    if (!playerItems.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/attendance")) {
                        playerItems.push({
                            id: 99997,
                            parent_id: null,
                            menu_key: "attendance",
                            menu_name: "My Attendance",
                            menu_title: "My Attendance",
                            menu_url: "/next_panel/attendance",
                            menu_icon: "calendar-check",
                            menu_order: 1,
                        });
                    }

                    if (!playerItems.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/fee-status")) {
                        playerItems.push({
                            id: 99996,
                            parent_id: null,
                            menu_key: "fee-status",
                            menu_name: "My Fee Status",
                            menu_title: "My Fee Status",
                            menu_url: "/next_panel/fee-status",
                            menu_icon: "fee-status",
                            menu_order: 2,
                        });
                    }

                    if (!playerItems.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/player-program-fees")) {
                        playerItems.push({
                            id: 99994,
                            parent_id: null,
                            menu_key: "player-program-fees",
                            menu_name: "My Program Fees",
                            menu_title: "My Program Fees",
                            menu_url: "/next_panel/player-program-fees",
                            menu_icon: "receipt",
                            menu_order: 3,
                        });
                    }

                    if (!playerItems.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/player-messages")) {
                        playerItems.push({
                            id: 99995,
                            parent_id: null,
                            menu_key: "player-messages",
                            menu_name: "My Messages",
                            menu_title: "My Messages",
                            menu_url: "/next_panel/player-messages",
                            menu_icon: "message-center",
                            menu_order: 4,
                        });
                    }

                    if (!playerItems.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/cart")) {
                        playerItems.push({
                            id: 99993,
                            parent_id: null,
                            menu_key: "my-cart",
                            menu_name: "My Cart",
                            menu_title: "My Cart",
                            menu_url: "/next_panel/cart",
                            menu_icon: "shopping-cart",
                            menu_order: 5,
                        });
                    }

                    if (!playerItems.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/my-orders")) {
                        playerItems.push({
                            id: 99998,
                            parent_id: null,
                            menu_key: "my-orders",
                            menu_name: "My Orders",
                            menu_title: "My Orders",
                            menu_url: "/next_panel/my-orders",
                            menu_icon: "shopping-bag",
                            menu_order: 6,
                        });
                    }

                    if (!playerItems.some((m) => normalizePath(m.menu_url) === "/shop")) {
                        playerItems.push({
                            id: 99992,
                            parent_id: null,
                            menu_key: "shop",
                            menu_name: "Pro Shop",
                            menu_title: "Pro Shop",
                            menu_url: "/shop",
                            menu_icon: "storefront",
                            menu_order: 7,
                        });
                    }

                    if (!playerItems.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/account")) {
                        playerItems.push({
                            id: 99999,
                            parent_id: null,
                            menu_key: "account",
                            menu_name: "Account",
                            menu_title: "Account",
                            menu_url: "/next_panel/account",
                            menu_icon: "account",
                            menu_order: 8,
                        });
                    }

                    playerItems.sort((a, b) => (Number(a.menu_order) || 99) - (Number(b.menu_order) || 99));
                    filtered = playerItems;
                } else if (role === ROLES.UMPIRE || currentUserType.includes("umpire") || user?.isUmpire) {
                    // UMPIRE SPECIFIC MENU RULES:
                    // Only see Dashboard (custom Umpire dashboard), Assigned Matches, and Assigned Ground Bookings
                    filtered = [
                        {
                            id: 99990,
                            parent_id: null,
                            menu_key: "dashboard",
                            menu_name: "Dashboard",
                            menu_title: "Dashboard",
                            menu_url: "/next_panel/dashboard",
                            menu_icon: "layout-dashboard",
                            menu_order: 0,
                        },
                        {
                            id: 99991,
                            parent_id: null,
                            menu_key: "matches",
                            menu_name: "My Matches",
                            menu_title: "My Matches",
                            menu_url: "/next_panel/matches",
                            menu_icon: "matches",
                            menu_order: 1,
                        },
                        {
                            id: 99992,
                            parent_id: null,
                            menu_key: "ground-bookings",
                            menu_name: "Ground Bookings",
                            menu_title: "Ground Bookings",
                            menu_url: "/next_panel/ground-bookings",
                            menu_icon: "ground-bookings",
                            menu_order: 2,
                        },
                        {
                            id: 99993,
                            parent_id: null,
                            menu_key: "ground-availability",
                            menu_name: "Ground Availability",
                            menu_title: "Ground Availability",
                            menu_icon: "ground-availability",
                            menu_order: 3,
                        },
                    ];
                } else {
                    // OTHER USER ROLES (Academy Admin, Branch Admin, Coach, Accountant, etc.):
                    // Strictly filter based on assigned role permissions in DB
                    const allowedPaths = new Set(
                        (Array.isArray(permissions) ? permissions : [])
                            .map((permission) => {
                                if (typeof permission === "string") return normalizeMenuPath(permission);
                                return normalizeMenuPath(permission?.menu_url);
                            })
                            .filter((p) => Boolean(p) && p !== "/")
                    );

                    const allowedMenuIds = new Set(
                        (Array.isArray(permissions) ? permissions : [])
                            .map((p) => (typeof p === "object" && p?.menu_id != null ? Number(p.menu_id) : null))
                            .filter((id) => id !== null)
                    );

                    const allowedIds = new Set(
                        allMenus
                            .filter(
                                (menu) =>
                                    allowedPaths.has(menu.menu_url) ||
                                    allowedMenuIds.has(menu.id)
                            )
                            .map((menu) => menu.id)
                    );

                    // Add parent menus for permitted children so the tree renders
                    let changed = true;
                    while (changed) {
                        changed = false;
                        allMenus.forEach((menu) => {
                            if (menu.parent_id && allowedIds.has(menu.id) && !allowedIds.has(menu.parent_id)) {
                                allowedIds.add(menu.parent_id);
                                changed = true;
                            }
                        });
                    }

                    filtered = allMenus.filter((menu) => allowedIds.has(menu.id));
                }

                // Strictly restrict Message Center menu to Super Admin, Academy Admin & Branch Admin
                const canSeeMessageCenter =
                    userIsSuperAdmin ||
                    role === ROLES.SUPER_ADMIN ||
                    role === ROLES.ACADEMY_ADMIN ||
                    role === ROLES.BRANCH_ADMIN;
                if (!canSeeMessageCenter) {
                    filtered = filtered.filter(
                        (m) =>
                            m.menu_key !== "message-center" &&
                            !String(m.menu_url || "").includes("/message-center")
                    );
                }

                // Remove Student Enquiries & Enquiry Follow-ups from all roles (including Super Admin)
                filtered = filtered.filter((m) => {
                    const key = String(m.menu_key || "").toLowerCase();
                    const url = String(m.menu_url || "").toLowerCase();
                    const name = String(m.menu_name || m.menu_title || "").toLowerCase();
                    return !(
                        key === "student-enquiries" ||
                        key === "student-enquiries-flowup" ||
                        url.includes("/student-enquiries") ||
                        name === "student enquiries" ||
                        name === "enquiry follow-ups"
                    );
                });

                // Restrict Demo Leads to Super Admin only
                const canSeeDemoLeads = userIsSuperAdmin || role === ROLES.SUPER_ADMIN;
                if (!canSeeDemoLeads) {
                    filtered = filtered.filter((m) => {
                        const key = String(m.menu_key || "").toLowerCase();
                        const url = String(m.menu_url || "").toLowerCase();
                        const name = String(m.menu_name || m.menu_title || "").toLowerCase();
                        return !(
                            key === "demo-leads" ||
                            url.includes("/demo-leads") ||
                            name === "demo leads" ||
                            name === "demo enquiries"
                        );
                    });
                }

                // Restrict Login Audit Logs to Super Admin and Academy Admin
                const canSeeLoginLogs =
                    userIsSuperAdmin ||
                    role === ROLES.SUPER_ADMIN ||
                    role === ROLES.ACADEMY_ADMIN;
                if (!canSeeLoginLogs) {
                    filtered = filtered.filter((m) => {
                        const key = String(m.menu_key || "").toLowerCase();
                        const url = String(m.menu_url || "").toLowerCase();
                        const name = String(m.menu_name || m.menu_title || "").toLowerCase();
                        return !(
                            key === "login-logs" ||
                            url.includes("/login-logs") ||
                            name === "login audit logs"
                        );
                    });
                }

                // Restrict External Ground Management strictly to Super Admin ONLY
                const canSeeExternalGroundManagement =
                    userIsSuperAdmin || role === ROLES.SUPER_ADMIN;
                if (!canSeeExternalGroundManagement) {
                    filtered = filtered.filter((m) => {
                        const key = String(m.menu_key || "").toLowerCase();
                        const url = String(m.menu_url || "").toLowerCase();
                        const name = String(m.menu_name || m.menu_title || "").toLowerCase();
                        return !(
                            key.startsWith("external-ground") ||
                            url.includes("/external-ground") ||
                            name.includes("external ground")
                        );
                    });
                }

                // =====================================================
                // GUARANTEE DASHBOARD MENU AT TOP FOR ALL USERS
                // =====================================================
                if (userIsPlayer) {
                    // For Player: Remove general "/next_panel/dashboard", and guarantee Player Dashboard is at the top
                    filtered = filtered.filter(
                        (m) =>
                            m.menu_url !== "/next_panel/dashboard" &&
                            m.menu_key !== "dashboard"
                    );

                    const existingPlayerDashIdx = filtered.findIndex(
                        (m) => m.menu_url === "/next_panel/player-dashboard" || m.menu_key === "player-dashboard"
                    );

                    if (existingPlayerDashIdx > -1) {
                        const [dashItem] = filtered.splice(existingPlayerDashIdx, 1);
                        filtered.unshift({
                            ...dashItem,
                            parent_id: null,
                            menu_name: "Player Dashboard",
                            menu_title: "Player Dashboard",
                            menu_icon: dashItem.menu_icon || "player-dashboard",
                            menu_order: 0,
                        });
                    } else {
                        filtered.unshift({
                            id: 99991,
                            parent_id: null,
                            menu_key: "player-dashboard",
                            menu_name: "Player Dashboard",
                            menu_title: "Player Dashboard",
                            menu_url: "/next_panel/player-dashboard",
                            menu_icon: "player-dashboard",
                            menu_order: 0,
                        });
                    }
                } else {
                    const targetDashboardUrl = "/next_panel/dashboard";
                    const targetDashboardTitle = "Dashboard";
                    const targetDashboardIcon = "layout-dashboard";

                    const existingDashIdx = filtered.findIndex(
                        (m) => m.menu_url === targetDashboardUrl || m.menu_url === "/next_panel/dashboard" || m.menu_key === "dashboard"
                    );

                    if (existingDashIdx > -1) {
                        const [dashItem] = filtered.splice(existingDashIdx, 1);
                        filtered.unshift({
                            ...dashItem,
                            parent_id: null,
                            menu_name: dashItem.menu_name || targetDashboardTitle,
                            menu_title: dashItem.menu_title || targetDashboardTitle,
                            menu_icon: dashItem.menu_icon || targetDashboardIcon,
                            menu_order: 0,
                        });
                    } else {
                        filtered.unshift({
                            id: 99990,
                            parent_id: null,
                            menu_key: "dashboard",
                            menu_name: targetDashboardTitle,
                            menu_title: targetDashboardTitle,
                            menu_url: targetDashboardUrl,
                            menu_icon: targetDashboardIcon,
                            menu_order: 0,
                        });
                    }
                }

                // Product Master is a system-level menu and is available only
                // to Super Admin, regardless of role permissions returned by DB.
                if (!(role === ROLES.SUPER_ADMIN || userIsSuperAdmin)) {
                    filtered = filtered.filter(
                        (menu) => {
                            const key = String(menu.menu_key || "").toLowerCase();
                            const url = String(menu.menu_url || "").toLowerCase();
                            if (
                                key === "my-orders" ||
                                key === "my-cart" ||
                                key === "shop" ||
                                url.endsWith("/my-orders") ||
                                url.endsWith("/cart") ||
                                url === "/shop"
                            ) {
                                return true;
                            }
                            return (
                                menu.id !== 54 &&
                                key !== "product_master" &&
                                key !== "products" &&
                                key !== "product-images" &&
                                key !== "product-categories" &&
                                key !== "product-stock" &&
                                key !== "product-stock-ledger" &&
                                key !== "qr-receive-amount" &&
                                key !== "inventory" &&
                                key !== "order-payments" &&
                                key !== "orders" &&
                                !url.endsWith("/products") &&
                                !url.endsWith("/product-images") &&
                                !url.endsWith("/product-categories") &&
                                !url.endsWith("/product-stock") &&
                                !url.endsWith("/product-stock-ledger") &&
                                !url.endsWith("/qr-receive-amount") &&
                                !url.endsWith("/inventory") &&
                                !url.endsWith("/order-payments") &&
                                !url.endsWith("/orders")
                            );
                        }
                    );
                } else {
                    const hasStockLedger = filtered.some(
                        (m) => normalizeMenuPath(m.menu_url) === "/next_panel/product-stock-ledger"
                    );
                    if (!hasStockLedger) {
                        const pmParent = filtered.find(
                            (m) =>
                                m.id === 54 ||
                                String(m.menu_key || "").toLowerCase() === "product_master" ||
                                String(m.menu_key || "").toLowerCase() === "store-management"
                        );
                        if (pmParent) {
                            filtered.push({
                                id: 99978,
                                parent_id: pmParent.id,
                                menu_key: "product-stock-ledger",
                                menu_name: "Stock & Sales Ledger",
                                menu_title: "Stock & Sales Ledger",
                                menu_url: "/next_panel/product-stock-ledger",
                                menu_icon: "bar-chart-3",
                                menu_order: 4.5,
                            });
                        }
                    }

                    const hasQrReceiveAmount = filtered.some(
                        (m) => normalizeMenuPath(m.menu_url) === "/next_panel/qr-receive-amount"
                    );
                    if (!hasQrReceiveAmount) {
                        filtered.push({
                            id: 99979,
                            parent_id: null,
                            menu_key: "qr-receive-amount",
                            menu_name: "QR Receive Amount",
                            menu_title: "QR Receive Amount",
                            menu_url: "/next_panel/qr-receive-amount",
                            menu_icon: "qr-code",
                            menu_order: 9.5,
                        });
                    }
                }

                // Ensure My Cart (with live badge count), My Orders, and Pro Shop are accessible for every role
                if (!filtered.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/cart")) {
                    filtered.push({
                        id: 99973,
                        parent_id: null,
                        menu_key: "my-cart",
                        menu_name: "My Cart",
                        menu_title: "My Cart",
                        menu_url: "/next_panel/cart",
                        menu_icon: "shopping-cart",
                        menu_order: 94,
                    });
                }
                if (!filtered.some((m) => normalizeMenuPath(m.menu_url) === "/next_panel/my-orders")) {
                    filtered.push({
                        id: 99974,
                        parent_id: null,
                        menu_key: "my-orders",
                        menu_name: "My Orders",
                        menu_title: "My Orders",
                        menu_url: "/next_panel/my-orders",
                        menu_icon: "shopping-bag",
                        menu_order: 95,
                    });
                }
                if (!filtered.some((m) => normalizePath(m.menu_url) === "/shop")) {
                    filtered.push({
                        id: 99975,
                        parent_id: null,
                        menu_key: "shop",
                        menu_name: "Pro Shop",
                        menu_title: "Pro Shop",
                        menu_url: "/shop",
                        menu_icon: "storefront",
                        menu_order: 96,
                    });
                }

                // Keep the sidebar label consistent for every role, including
                // the Fee Status item shown under Account/finance menus.
                setMenus(
                    filtered.map((menu) =>
                        normalizeMenuPath(menu.menu_url) === "/next_panel/fee-status"
                            ? { ...menu, menu_name: "Fee Status", menu_title: "Fee Status" }
                            : menu
                    )
                );
            } catch (loadError) {
                if (!cancelled) setError(loadError.message);
            } finally {
                setMenusLoading(false);
            }
        }

        loadMenus();
        return () => { cancelled = true; };
    }, [user, menuReloadKey]);

    const tree = useMemo(() => buildTree(menus), [menus]);
    const closeSidebar = () => setIsMobileOpen(false);

    return (
        <div className={styles.panelShell}>
            <Header onToggleSidebar={() => setIsMobileOpen((open) => !open)} isMobileOpen={isMobileOpen} />

            {/* Mobile / Tablet Backdrop Overlay */}
            {isMobileOpen && (
                <button
                    type="button"
                    className={styles.backdrop}
                    onClick={closeSidebar}
                    aria-label="Close navigation"
                />
            )}

            {/* Responsive Sidebar Drawer */}
            <aside className={`${styles.sidebar} ${isMobileOpen ? styles.sidebarOpen : ""}`}>
                {/* Brand Logo Container */}
                <div className={styles.brandContainer}>
                    <Link
                        href={isPlayer ? "/next_panel/player-dashboard" : "/next_panel/dashboard"}
                        className={styles.brandLink}
                        onClick={() => {
                            closeSidebar();
                            handleNavigate(isPlayer ? "/next_panel/player-dashboard" : "/next_panel/dashboard");
                        }}
                    >
                        <img
                            src="/images/website/CSTCricketAcademyLogo.png"
                            alt="CST Pro Cricket Academy"
                            className={styles.brandLogo}
                        />
                    </Link>
                    <button
                        type="button"
                        className={styles.mobileCloseBtn}
                        onClick={closeSidebar}
                        aria-label="Close navigation"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className={styles.portalTagContainer}>
                    <span className={styles.portalBadge}>
                        {isPlayer ? "Player Portal" : isSuperAdmin ? "Super Admin Portal" : (user?.user_type || "Admin Portal")}
                    </span>
                    {user?.academy_name && !isSuperAdmin && (
                        <div className={styles.academyBadge} title={user.academy_name}>
                            {user.academy_name}
                        </div>
                    )}
                </div>

                <div className={styles.navigationTitle}>Workspace Menu</div>

                <nav aria-label="Main navigation" className={styles.navScroll}>
                    {menusLoading ? (
                        <div className={styles.menuSkeletonContainer} aria-busy="true" aria-label="Loading navigation menu">
                            <div className={styles.menuSkeletonHeader}>
                                <span className={styles.menuSkeletonSpinner} />
                                <span>Loading navigation...</span>
                            </div>
                            <div className={styles.menuSkeletonList}>
                                {[
                                    "68%", "52%", "78%", "60%", "85%",
                                    "48%", "64%", "72%", "56%"
                                ].map((w, index) => (
                                    <div key={index} className={styles.menuSkeletonItem}>
                                        <div className={styles.skeletonIconBox} />
                                        <div className={styles.skeletonTextBox} style={{ width: w }} />
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : error ? (
                        <div className={styles.menuErrorContainer}>
                            <p>{error}</p>
                            <button
                                type="button"
                                className={styles.retryBtn}
                                onClick={handleRetryMenus}
                            >
                                <RefreshCw size={13} />
                                Retry
                            </button>
                        </div>
                    ) : (
                        <ul className={styles.menuList}>
                            {tree.filter(hasVisibleMenu).map((menu) => (
                                <MenuNode
                                    key={menu.id}
                                    menu={menu}
                                    siblingMenus={tree}
                                    pathname={pathname}
                                    openMenus={openMenus}
                                    setOpenMenus={setOpenMenus}
                                    closeSidebar={closeSidebar}
                                    onNavigate={handleNavigate}
                                    isReadOnlyPlayer={isPlayer && Boolean(user?.is_read_only)}
                                />
                            ))}
                        </ul>
                    )}
                </nav>

                <div className={styles.sidebarFooter}>
                    <div className={styles.statusIndicator}>
                        <span
                            className={styles.statusDot}
                            style={{
                                backgroundColor: user?.is_grace_period
                                    ? "#f59e0b"
                                    : user?.is_read_only
                                    ? "#E51E3A"
                                    : "#00A88F",
                            }}
                        />
                        <span>
                            {user?.is_grace_period
                                ? `Grace (${user?.grace_days_remaining || 0}d left)`
                                : user?.is_read_only
                                ? "Read-Only Mode"
                                : "Academy Active"}
                        </span>
                    </div>
                </div>
            </aside>

            {/* Subscription Grace Period Warning Modal */}
            <GracePeriodModal />

            {/* Main Page Content */}
            <main className={styles.content}>
                <PageProgressBar active={isPageLoading} />
                <div className={styles.contentInner} data-responsive-filter-content>
                    <PageLoadingContext.Provider
                        value={{
                            isPageLoading,
                            setIsPageLoading: setIsManualLoading,
                        }}
                    >
                        {isPageLoading && (
                            <PageLoader
                                overlay={true}
                                message="Loading Page"
                                subtitle="Please wait while the page is preparing..."
                            />
                        )}
                        {children}
                    </PageLoadingContext.Provider>
                </div>
            </main>

            <MobileBottomNav
                user={user}
                isDrawerOpen={isMobileOpen}
                onToggleDrawer={() => setIsMobileOpen((open) => !open)}
                onNavigate={handleNavigate}
            />
        </div>
    );
}
