"use client";

import {
    CalendarCheck,
    CalendarDays,
    Clock3,
    Images,
    IndianRupee,
    Trees,
    ClipboardList,
} from "lucide-react";
import { useState } from "react";
import styles from "../match-management/MatchManagementTabs.module.css";
import WorkspaceMobileTabs from "../components/WorkspaceMobileTabs";
import GroundListPage from "./GroundsListPage";
import GroundImagesPage from "../ground-images/page";
import GroundSlotsPage from "../ground-slots/page";
import GroundAvailabilityPage from "../ground-availability/page";
import GroundBookingsPage from "../ground-bookings/page";
import GroundBookingRequestsPage from "../ground-booking-requests/page";
import GroundPaymentsPage from "../ground-payments/page";

const tabs = [
    { id: "grounds", label: "Grounds", Icon: Trees, Page: GroundListPage },
    { id: "photos", label: "Ground Photos", Icon: Images, Page: GroundImagesPage },
    { id: "slots", label: "Ground Slots", Icon: Clock3, Page: GroundSlotsPage },
    { id: "availability", label: "Availability", Icon: CalendarDays, Page: GroundAvailabilityPage },
    { id: "bookings", label: "Bookings", Icon: CalendarCheck, Page: GroundBookingsPage },
    { id: "requests", label: "Booking Requests", Icon: ClipboardList, Page: GroundBookingRequestsPage },
    { id: "payments", label: "Payments", Icon: IndianRupee, Page: GroundPaymentsPage },
];

export default function GroundManagementTabs() {
    const [activeTab, setActiveTab] = useState(tabs[0].id);
    const [photosGroundIntent, setPhotosGroundIntent] = useState("");
    const active = tabs.find((tab) => tab.id === activeTab) || tabs[0];
    const activeIndex = tabs.findIndex((tab) => tab.id === active.id);
    const ActivePage = active.Page;

    const selectTab = (tabId) => {
        if (tabId !== "photos") setPhotosGroundIntent("");
        setActiveTab(tabId);
    };

    const openGroundPhotos = (groundId) => {
        setPhotosGroundIntent(String(groundId));
        setActiveTab("photos");
    };
    const activePageProps = active.id === "grounds"
        ? { onOpenGroundPhotos: openGroundPhotos }
        : active.id === "photos"
        ? { initialGroundId: photosGroundIntent }
        : {};

    return (
        <>
        <section className="container-fluid mb-3">
            <div className={`border rounded-4 bg-white overflow-hidden ${styles.workspace}`}>
                <header className={`d-flex flex-wrap justify-content-between align-items-center gap-3 px-3 px-lg-4 py-3 py-lg-4 border-bottom ${styles.header}`}>
                    <div>
                        <h2 className="h4 mb-1">Ground Management</h2>
                        <p className="text-muted small mb-0">
                            Manage ground details, photos, slots, availability, bookings, requests, and payments.
                        </p>
                    </div>
                    <span className="badge rounded-pill text-primary bg-primary-subtle border border-primary-subtle px-3 py-2">
                        Step {String(activeIndex + 1).padStart(2, "0")} / {String(tabs.length).padStart(2, "0")}
                    </span>
                    <WorkspaceMobileTabs tabs={tabs} activeTabId={active.id} onSelect={selectTab} />
                </header>

                <nav className={`px-3 px-lg-4 py-3 border-bottom ${styles.stepNav} ${styles.desktopStepNav}`} role="tablist" aria-label="Ground management steps">
                    <div className={styles.stepperSeven}>
                        {tabs.map(({ id, label, Icon }, index) => {
                            const selected = activeTab === id;
                            return (
                                <div className={`${styles.stepItem} ${index < activeIndex ? styles.stepReached : ""}`} key={id}>
                                    <button
                                        id={`ground-management-tab-${id}`}
                                        type="button"
                                        role="tab"
                                        aria-selected={selected}
                                        aria-controls={`ground-management-panel-${id}`}
                                        className={`${styles.stepButton} ${selected ? styles.stepButtonActive : ""}`}
                                        onClick={() => selectTab(id)}
                                    >
                                        <span className={styles.stepNumber}>{String(index + 1).padStart(2, "0")}</span>
                                        <span className={styles.stepLabel}>
                                            <Icon size={14} aria-hidden="true" />
                                            {label}
                                        </span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                    <div className={styles.progressSummary}>
                        <span><strong>Current step:</strong> {active.label}</span>
                        <span>{activeIndex + 1} of {tabs.length}</span>
                    </div>
                    <div className={`mt-2 ${styles.progressTrack}`} aria-hidden="true">
                        <div
                            className={styles.progressFill}
                            style={{ width: `${((activeIndex + 1) / tabs.length) * 100}%` }}
                        />
                    </div>
                </nav>

                <div
                    id={`ground-management-panel-${active.id}`}
                    role="tabpanel"
                    aria-labelledby={`ground-management-tab-${active.id}`}
                    className={`bg-body-tertiary p-2 p-md-3 p-xl-4 ${styles.panel}`}
                >
                    <ActivePage key={active.id} embeddedInGroundManagement {...activePageProps} />
                </div>
            </div>
        </section>
        </>
    );
}
