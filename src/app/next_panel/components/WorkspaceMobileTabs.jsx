"use client";

import { List, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import styles from "../match-management/MatchManagementTabs.module.css";

export default function WorkspaceMobileTabs({ tabs, activeTabId, onSelect }) {
    const [isOpen, setIsOpen] = useState(false);
    const activeIndex = tabs.findIndex((tab) => tab.id === activeTabId);
    const activeTab = tabs[activeIndex] || tabs[0];
    const menuId = "workspace-mobile-tab-menu";

    const renderTabContents = ({ label, Icon }, index) => (
        <>
            <span className={styles.mobileTabNumber}>{String(index + 1).padStart(2, "0")}</span>
            <span className={styles.mobileTabLabel}>
                <Icon size={16} aria-hidden="true" />
                {label}
            </span>
        </>
    );

    return (
        <div className={styles.mobileTabs}>
            <button
                type="button"
                className={styles.mobileTabToggle}
                aria-label={`${isOpen ? "Close" : "Open"} tabs. Current tab: ${activeTab.label}, ${activeIndex + 1} of ${tabs.length}`}
                aria-expanded={isOpen}
                aria-controls={menuId}
                aria-haspopup="menu"
                onClick={() => setIsOpen((open) => !open)}
            >
                {isOpen ? <X size={19} aria-hidden="true" /> : <List size={19} aria-hidden="true" />}
                <span>Tabs</span>
                <span>{activeIndex + 1}/{tabs.length}</span>
            </button>

            {isOpen && (
                <nav
                    id={menuId}
                    className={styles.mobileTabMenu}
                    aria-label="Workspace sections"
                    role="menu"
                    onKeyDown={(event) => {
                        if (event.key === "Escape") setIsOpen(false);
                    }}
                >
                    <div className={styles.mobileTabMenuHeader}>
                        <div>
                            <span className={styles.mobileTabMenuEyebrow}>Current section</span>
                            <strong>{activeTab.label}</strong>
                        </div>
                        <button
                            type="button"
                            className={styles.mobileTabMenuClose}
                            aria-label="Close tab list"
                            onClick={() => setIsOpen(false)}
                        >
                            <X size={18} aria-hidden="true" />
                        </button>
                    </div>
                    <div className={styles.mobileTabList}>
                        {tabs.map((tab, index) => {
                            const selected = tab.id === activeTabId;
                            const className = `${styles.mobileTabItem} ${selected ? styles.mobileTabItemActive : ""}`;
                            const contents = renderTabContents(tab, index);

                            return tab.href ? (
                                <Link
                                    key={tab.id}
                                    href={tab.href}
                                    role="menuitem"
                                    aria-current={selected ? "page" : undefined}
                                    className={className}
                                    onClick={() => setIsOpen(false)}
                                >
                                    {contents}
                                </Link>
                            ) : (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="menuitem"
                                    aria-current={selected ? "step" : undefined}
                                    className={className}
                                    onClick={() => {
                                        onSelect?.(tab.id);
                                        setIsOpen(false);
                                    }}
                                >
                                    {contents}
                                </button>
                            );
                        })}
                    </div>
                </nav>
            )}
        </div>
    );
}
