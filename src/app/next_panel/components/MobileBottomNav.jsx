"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    Calendar,
    CalendarCheck,
    CreditCard,
    Layers,
    LayoutDashboard,
    Menu,
    ShoppingBag,
    Swords,
    UserCircle,
    Users,
} from "lucide-react";
import { getUserRole, ROLES } from "../../components/lib/rbac-rules";
import styles from "./MobileBottomNav.module.css";

function getBottomNavItems(user) {
    const role = getUserRole(user);
    const ut = String(user?.user_type || user?.role || "").toLowerCase();
    const isUmpire = Boolean(user?.isUmpire) || role === ROLES.UMPIRE || ut.includes("umpire");

    if (role === ROLES.PLAYER || ut.includes("player") || ut === "7") {
        return [
            { key: "home", label: "Home", href: "/next_panel/player-dashboard", Icon: LayoutDashboard },
            { key: "attendance", label: "Attendance", href: "/next_panel/attendance", Icon: CalendarCheck },
            { key: "fees", label: "Fees", href: "/next_panel/player-program-fees", Icon: CreditCard },
            { key: "orders", label: "My Orders", href: "/next_panel/my-orders", Icon: ShoppingBag },
            { key: "account", label: "Account", href: "/next_panel/account", Icon: UserCircle },
        ];
    }

    if (role === ROLES.COACH || ut.includes("coach")) {
        return [
            { key: "home", label: "Home", href: "/next_panel/dashboard", Icon: LayoutDashboard },
            { key: "batches", label: "Batches", href: "/next_panel/batches", Icon: Layers },
            { key: "fees", label: "Fees", href: "/next_panel/player-program-fees", Icon: CreditCard },
            { key: "orders", label: "My Orders", href: "/next_panel/my-orders", Icon: ShoppingBag },
            { key: "account", label: "Account", href: "/next_panel/account", Icon: UserCircle },
        ];
    }

    if (isUmpire) {
        return [
            { key: "home", label: "Home", href: "/next_panel/dashboard", Icon: LayoutDashboard },
            { key: "matches", label: "Matches", href: "/next_panel/matches", Icon: Swords },
            { key: "grounds", label: "Grounds", href: "/next_panel/ground-availability", Icon: Calendar },
            { key: "account", label: "Account", href: "/next_panel/account", Icon: UserCircle },
            { key: "more", label: "Menu", isMenuTrigger: true, Icon: Menu },
        ];
    }

    if (role === ROLES.ACCOUNTANT || role === ROLES.STAFF || ut.includes("account")) {
        return [
            { key: "home", label: "Home", href: "/next_panel/dashboard", Icon: LayoutDashboard },
            { key: "attendance", label: "Attendance", href: "/next_panel/attendance", Icon: CalendarCheck },
            { key: "fees", label: "Fees", href: "/next_panel/player-program-fees", Icon: CreditCard },
            { key: "orders", label: "Orders", href: "/next_panel/orders", Icon: ShoppingBag },
            { key: "more", label: "Menu", isMenuTrigger: true, Icon: Menu },
        ];
    }

    return [
        { key: "home", label: "Home", href: "/next_panel/dashboard", Icon: LayoutDashboard },
        { key: "players", label: "Players", href: "/next_panel/admission-players", Icon: Users },
        { key: "fees", label: "Fees", href: "/next_panel/player-program-fees", Icon: CreditCard },
        { key: "grounds", label: "Grounds", href: "/next_panel/grounds", Icon: Calendar },
        { key: "more", label: "Menu", isMenuTrigger: true, Icon: Menu },
    ];
}

export default function MobileBottomNav({ user, isDrawerOpen, onToggleDrawer, onNavigate }) {
    const pathname = usePathname() || "";
    const items = getBottomNavItems(user);

    return (
        <nav className={styles.bottomNav} aria-label="Mobile quick navigation">
            {items.map((item) => {
                const Icon = item.Icon;
                if (item.isMenuTrigger) {
                    return (
                        <button
                            key={item.key}
                            type="button"
                            className={`${styles.navItem} ${isDrawerOpen ? styles.active : ""}`}
                            onClick={onToggleDrawer}
                            aria-expanded={isDrawerOpen}
                            aria-label="Open full navigation menu"
                        >
                            <span className={styles.iconPill}>
                                <Icon size={19} strokeWidth={2} />
                            </span>
                            <span className={styles.label}>{item.label}</span>
                        </button>
                    );
                }

                const isActive =
                    pathname === item.href ||
                    (item.href !== "/next_panel/dashboard" &&
                        item.href !== "/next_panel/player-dashboard" &&
                        pathname.startsWith(`${item.href}/`));

                return (
                    <Link
                        key={item.key}
                        href={item.href}
                        className={`${styles.navItem} ${isActive ? styles.active : ""}`}
                        onClick={() => {
                            if (onNavigate && item.href !== pathname) {
                                onNavigate(item.href);
                            }
                        }}
                    >
                        <span className={styles.iconPill}>
                            <Icon size={19} strokeWidth={isActive ? 2.2 : 1.9} />
                        </span>
                        <span className={styles.label}>{item.label}</span>
                    </Link>
                );
            })}
        </nav>
    );
}
