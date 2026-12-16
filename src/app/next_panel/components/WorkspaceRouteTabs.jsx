"use client";

import {
    Activity,
    CalendarCheck,
    CalendarDays,
    ClipboardList,
    Clock3,
    Film,
    FolderTree,
    Images,
    IndianRupee,
    Layers,
    Shield,
    Swords,
    Trees,
    Trophy,
    Users,
    Video,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../match-management/MatchManagementTabs.module.css";
import WorkspaceMobileTabs from "./WorkspaceMobileTabs";

const galleryTabs = [
    { id: "categories", label: "Categories", Icon: FolderTree, href: "/next_panel/gallery-categories", routes: ["/next_panel/gallery-categories"] },
    { id: "albums", label: "Albums", Icon: Film, href: "/next_panel/gallery-albums", routes: ["/next_panel/gallery-albums"] },
    { id: "images", label: "Images", Icon: Images, href: "/next_panel/gallery-images", routes: ["/next_panel/gallery-images"] },
    { id: "videos", label: "Videos", Icon: Video, href: "/next_panel/gallery-videos", routes: ["/next_panel/gallery-videos"] },
];

const groundTabs = [
    { id: "grounds", label: "Grounds", Icon: Trees, href: "/next_panel/grounds", routes: ["/next_panel/grounds"] },
    { id: "photos", label: "Ground Photos", Icon: Images, href: "/next_panel/ground-images", routes: ["/next_panel/ground-images"] },
    { id: "slots", label: "Ground Slots", Icon: Clock3, href: "/next_panel/ground-slots", routes: ["/next_panel/ground-slots"] },
    { id: "availability", label: "Availability", Icon: CalendarDays, href: "/next_panel/ground-availability", routes: ["/next_panel/ground-availability"] },
    { id: "bookings", label: "Bookings", Icon: CalendarCheck, href: "/next_panel/ground-bookings", routes: ["/next_panel/ground-bookings"] },
    { id: "requests", label: "Booking Requests", Icon: ClipboardList, href: "/next_panel/ground-booking-requests", routes: ["/next_panel/ground-booking-requests"] },
    { id: "payments", label: "Payments", Icon: IndianRupee, href: "/next_panel/ground-payments", routes: ["/next_panel/ground-payments"] },
];

const matchTabs = [
    { id: "teams", label: "Teams", Icon: Shield, href: "/next_panel/teams", routes: ["/next_panel/teams"] },
    { id: "matches", label: "Matches", Icon: Swords, href: "/next_panel/matches", routes: ["/next_panel/matches"] },
    { id: "team-players", label: "Team Players", Icon: Users, href: "/next_panel/team-players", routes: ["/next_panel/team-players"] },
    { id: "match-players", label: "Match Players", Icon: ClipboardList, href: "/next_panel/match-players", routes: ["/next_panel/match-players"] },
    { id: "match-innings", label: "Match Innings", Icon: Layers, href: "/next_panel/match-innings", routes: ["/next_panel/match-innings"] },
    { id: "batting-scorecard", label: "Batting Scorecard", Icon: Trophy, href: "/next_panel/match-scorecard", routes: ["/next_panel/match-scorecard"] },
    { id: "bowling-scorecard", label: "Bowling Scorecard", Icon: Activity, href: "/next_panel/match-bowling-scorecard", routes: ["/next_panel/match-bowling-scorecard"] },
    { id: "scorecard-center", label: "Match Center", Icon: Trophy, href: "/next_panel/match-scorecard/center", routes: ["/next_panel/match-scorecard/center"] },
];

const isWithin = (pathname, route) => pathname === route || pathname.startsWith(`${route}/`);

function getRouteWorkspace(pathname) {
    if (pathname === "/next_panel/grounds" || pathname === "/next_panel/match-management") {
        return null;
    }

    if (
        ["/next_panel/gallery-categories", "/next_panel/gallery-albums", "/next_panel/gallery-images", "/next_panel/gallery-videos", "/next_panel/gallery-management"]
            .some((route) => isWithin(pathname, route))
    ) {
        const activeTab = galleryTabs.find((tab) => tab.routes.some((route) => isWithin(pathname, route))) || galleryTabs[0];
        return {
            id: "gallery",
            title: "Gallery Management",
            description: "Manage gallery categories, albums, images, and videos in one workspace.",
            stepperClass: styles.stepperFour,
            tabs: galleryTabs,
            activeTab,
        };
    }

    if (
        ["/next_panel/grounds", ...groundTabs.slice(1).flatMap((tab) => tab.routes)]
            .some((route) => isWithin(pathname, route))
    ) {
        const activeTab = groundTabs.find((tab) => tab.routes.some((route) => isWithin(pathname, route))) || groundTabs[0];
        return {
            id: "grounds",
            title: "Ground Management",
            description: "Manage ground details, photos, slots, availability, bookings, requests, and payments.",
            stepperClass: styles.stepperSeven,
            tabs: groundTabs,
            activeTab,
        };
    }

    if (
        ["/next_panel/teams", "/next_panel/matches", ...matchTabs.slice(2, 7).flatMap((tab) => tab.routes)]
            .some((route) => isWithin(pathname, route)) ||
        pathname === "/next_panel/match-scorecard/center" ||
        /^\/next_panel\/matches\/[^/]+\/scorecard$/.test(pathname)
    ) {
        const isMatchCenter =
            pathname === "/next_panel/match-scorecard/center" ||
            /^\/next_panel\/matches\/[^/]+\/scorecard$/.test(pathname);
        const activeTab = isMatchCenter
            ? matchTabs[7]
            : matchTabs.find((tab) => tab.routes.some((route) => isWithin(pathname, route))) || matchTabs[0];
        return {
            id: "match",
            title: "Match Management",
            description: "Manage teams, matches, players, innings, and scorecards in one workspace.",
            stepperClass: styles.stepper,
            tabs: matchTabs,
            activeTab,
        };
    }

    return null;
}

export default function WorkspaceRouteTabs({ children }) {
    const currentPath = usePathname() || "";
    const pathname = currentPath.replace(/\/+$/, "") || "/";
    const workspace = getRouteWorkspace(pathname);

    if (!workspace) return children;

    const activeIndex = workspace.tabs.findIndex((tab) => tab.id === workspace.activeTab.id);

    return (
        <>
        <section className="container-fluid mb-3">
            <div className={`border rounded-4 bg-white overflow-hidden ${styles.workspace}`}>
                <header className={`d-flex flex-wrap justify-content-between align-items-center gap-3 px-3 px-lg-4 py-3 py-lg-4 border-bottom ${styles.header}`}>
                    <div>
                        <h2 className="h4 mb-1">{workspace.title}</h2>
                        <p className="text-muted small mb-0">{workspace.description}</p>
                    </div>
                    <span className="badge rounded-pill text-primary bg-primary-subtle border border-primary-subtle px-3 py-2">
                        Step {String(activeIndex + 1).padStart(2, "0")} / {String(workspace.tabs.length).padStart(2, "0")}
                    </span>
                    <WorkspaceMobileTabs tabs={workspace.tabs} activeTabId={workspace.activeTab.id} />
                </header>

                <nav className={`px-3 px-lg-4 py-3 border-bottom ${styles.stepNav} ${styles.desktopStepNav}`} aria-label={`${workspace.title} steps`}>
                    <div className={workspace.stepperClass}>
                        {workspace.tabs.map(({ id, label, Icon, href }, index) => {
                            const selected = workspace.activeTab.id === id;
                            return (
                                <div className={`${styles.stepItem} ${index < activeIndex ? styles.stepReached : ""}`} key={id}>
                                    <Link
                                        href={href}
                                        aria-current={selected ? "page" : undefined}
                                        className={`${styles.stepButton} ${selected ? styles.stepButtonActive : ""} text-decoration-none`}
                                    >
                                        <span className={styles.stepNumber}>{String(index + 1).padStart(2, "0")}</span>
                                        <span className={styles.stepLabel}>
                                            <Icon size={14} aria-hidden="true" />
                                            {label}
                                        </span>
                                    </Link>
                                </div>
                            );
                        })}
                    </div>
                    <div className={styles.progressSummary}>
                        <span><strong>Current step:</strong> {workspace.activeTab.label}</span>
                        <span>{activeIndex + 1} of {workspace.tabs.length}</span>
                    </div>
                    <div className={`mt-2 ${styles.progressTrack}`} aria-hidden="true">
                        <div
                            className={styles.progressFill}
                            style={{ width: `${((activeIndex + 1) / workspace.tabs.length) * 100}%` }}
                        />
                    </div>
                </nav>

                <div className={`bg-body-tertiary p-2 p-md-3 p-xl-4 ${styles.panel}`}>
                    {children}
                </div>
            </div>
        </section>
        </>
    );
}
