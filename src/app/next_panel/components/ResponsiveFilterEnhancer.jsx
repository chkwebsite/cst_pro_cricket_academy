"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import styles from "./ResponsiveFilterEnhancer.module.css";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const FILTER_ICON_PATH =
    "M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z";
const CHEVRON_ICON_PATH = "m6 9 6 6 6-6";

const MARKER_SELECTOR = [
    'input[type="search"]',
    'input[placeholder*="search" i]',
    'input[placeholder*="filter" i]',
    'input[aria-label*="search" i]',
    'input[aria-label*="filter" i]',
    'select[aria-label*="filter" i]',
    '[aria-label*="clear filters" i]',
    '[title*="reset filters" i]',
    ':not(svg):not([class*="icon" i])[class*="filter" i]',
].join(",");

const CONTROL_SELECTOR =
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea';
const RESET_SELECTOR =
    'button[aria-label*="clear filters" i], button[title*="reset filters" i]';
let nextPanelId = 0;

function createIcon(pathData, size, className) {
    const icon = document.createElementNS(SVG_NAMESPACE, "svg");
    icon.setAttribute("width", String(size));
    icon.setAttribute("height", String(size));
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("fill", "none");
    icon.setAttribute("stroke", "currentColor");
    icon.setAttribute("stroke-width", "2");
    icon.setAttribute("stroke-linecap", "round");
    icon.setAttribute("stroke-linejoin", "round");
    icon.setAttribute("class", className);
    icon.setAttribute("aria-hidden", "true");
    icon.setAttribute("focusable", "false");

    const path = document.createElementNS(SVG_NAMESPACE, "path");
    path.setAttribute("d", pathData);
    icon.appendChild(path);

    return icon;
}

function isElementHydrated(element) {
    if (!element || typeof element !== "object") return false;
    return Object.keys(element).some(
        (key) => key.startsWith("__reactFiber$") || key.startsWith("__reactProps$")
    );
}

function getFilterPanel(marker, contentRoot) {
    let panel = marker.matches(CONTROL_SELECTOR) ? marker.parentElement : marker;
    let bestPanel = null;
    let bestScore = -Infinity;
    let depth = 0;

    while (panel && panel !== contentRoot && depth < 9) {
        depth += 1;
        const tagName = panel.tagName;
        const classNames = typeof panel.className === "string" ? panel.className : "";
        const classText = classNames.toLowerCase();
        const controls = panel.querySelectorAll(CONTROL_SELECTOR);

        if (
            controls.length > 0 &&
            controls.length <= 14 &&
            !panel.querySelector("table") &&
            !panel.closest(".modal, [role='dialog']")
        ) {
            const isToolbar =
                /filter|toolbar|search/.test(classText) ||
                /d-flex|row|card-body/.test(classText) ||
                tagName === "FORM" ||
                tagName === "SECTION";
            if (isToolbar) {
                const markers = panel.querySelectorAll(MARKER_SELECTOR).length;
                const resets = panel.querySelectorAll(RESET_SELECTOR).length;
                const score =
                    controls.length * 2 +
                    markers * 3 +
                    resets * 4 +
                    (/filter/.test(classText) ? 5 : 0) +
                    (/flex-wrap/.test(classText) ? 3 : 0) -
                    depth * 1.5 -
                    Math.max(0, controls.length - 8) * 2;

                if (score > bestScore) {
                    bestPanel = panel;
                    bestScore = score;
                }
            }
        }

        panel = panel.parentElement;
    }

    return bestPanel;
}

function getFilterPanels(contentRoot, readyPanels) {
    const candidates = new Map();
    const markers = contentRoot.querySelectorAll(MARKER_SELECTOR);
    let hasUnhydratedPanel = false;

    for (const marker of markers) {
        if (marker.closest(".modal, [role='dialog']")) continue;
        const panel = getFilterPanel(marker, contentRoot);
        if (!panel) continue;
        const hydrationRoot = panel.parentElement;
        const controls = [...panel.querySelectorAll(CONTROL_SELECTOR)];
        if (
            !hydrationRoot ||
            !isElementHydrated(hydrationRoot) ||
            !isElementHydrated(panel) ||
            controls.some((control) => !isElementHydrated(control))
        ) {
            readyPanels.delete(panel);
            hasUnhydratedPanel = true;
            continue;
        }
        const readySince = readyPanels.get(panel);
        if (!readySince) {
            readyPanels.set(panel, Date.now());
            hasUnhydratedPanel = true;
            continue;
        }
        if (Date.now() - readySince < 300) {
            hasUnhydratedPanel = true;
            continue;
        }

        const markersInPanel = panel.querySelectorAll(MARKER_SELECTOR).length;
        const score = controls.length * 2 + markersInPanel * 3;
        candidates.set(panel, Math.max(candidates.get(panel) || 0, score));
    }

    const sortedPanels = [...candidates.entries()].sort((a, b) => b[1] - a[1]);
    const panels = [];

    for (const [panel] of sortedPanels) {
        const overlappingPanel = panels.find(
            (selected) => selected.contains(panel) || panel.contains(selected)
        );
        if (!overlappingPanel) {
            panels.push(panel);
        } else if (panel.contains(overlappingPanel)) {
            panels[panels.indexOf(overlappingPanel)] = panel;
        }
    }

    return { panels, hasUnhydratedPanel };
}

function getPageHeadingPanel(panel, contentRoot) {
    let current = panel.parentElement;

    while (current && current !== contentRoot) {
        let sibling = current.previousElementSibling;

        while (sibling) {
            const heading = sibling.querySelector("h1, h2, h3");
            const description = heading && sibling.querySelector("p");

            if (
                heading &&
                description &&
                !sibling.querySelector(CONTROL_SELECTOR) &&
                !sibling.querySelector("table")
            ) {
                const card = heading.closest(".bg-white.rounded-4");
                return card && sibling.contains(card) ? card : sibling;
            }

            sibling = sibling.previousElementSibling;
        }

        current = current.parentElement;
    }

    return null;
}

function setExpanded(record, expanded, isMobile) {
    const { button, panel } = record;
    const isExpanded = !isMobile || expanded;

    button.setAttribute("aria-expanded", String(isExpanded));
    panel.classList.add(styles.filterPanel);
    panel.classList.toggle(styles.collapsed, !isExpanded);
    panel.setAttribute("aria-hidden", String(!isExpanded));
    panel.inert = !isExpanded;
    record.expanded = isExpanded;
}

export default function ResponsiveFilterEnhancer() {
    const pathname = usePathname();

    useEffect(() => {
        const contentRoot = document.querySelector("[data-responsive-filter-content]");
        if (!contentRoot) return undefined;

        const mediaQuery = window.matchMedia("(max-width: 768px)");
        const records = new Map();
        const headingPanels = new Set();
        const readyPanels = new WeakMap();
        let frameId = null;
        let retryTimer = null;
        let retries = 0;

        const removePanel = (panel, record) => {
            record.button.remove();
            panel.classList.remove(styles.filterPanel, styles.collapsed);
            panel.removeAttribute("aria-hidden");
            panel.removeAttribute("data-responsive-filter-panel");
            panel.inert = false;
            if (record.generatedId && panel.id === record.button.getAttribute("aria-controls")) {
                panel.removeAttribute("id");
            }
            records.delete(panel);
        };

        const createPanel = (panel) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = styles.toggleButton;
            button.setAttribute("aria-label", "Filters");
            button.setAttribute("aria-expanded", "false");
            const generatedId = !panel.id;
            if (!panel.id) {
                do {
                    panel.id = `responsive-filters-${++nextPanelId}`;
                } while (document.getElementById(panel.id) !== panel);
            }
            button.setAttribute("aria-controls", panel.id);

            const label = document.createElement("span");
            label.textContent = "Filters";
            button.append(
                createIcon(FILTER_ICON_PATH, 17, "lucide lucide-funnel"),
                label,
                createIcon(
                    CHEVRON_ICON_PATH,
                    16,
                    `${styles.chevron} lucide lucide-chevron-down`
                )
            );

            const record = { button, panel, expanded: false, generatedId };
            button.addEventListener("click", () => {
                setExpanded(record, !record.expanded, mediaQuery.matches);
            });

            panel.parentElement.insertBefore(button, panel);
            panel.setAttribute("data-responsive-filter-panel", "true");
            records.set(panel, record);
            setExpanded(record, false, mediaQuery.matches);
        };

        const enhancePanels = () => {
            frameId = null;
            const { panels, hasUnhydratedPanel } = getFilterPanels(contentRoot, readyPanels);
            const panelSet = new Set(panels);

            for (const [panel, record] of records) {
                if (!panel.isConnected || !record.button.isConnected || !panelSet.has(panel)) {
                    removePanel(panel, record);
                }
            }

            for (const panel of panels) {
                let record = records.get(panel);
                if (!record) {
                    createPanel(panel);
                    record = records.get(panel);
                }
                const headingPanel = getPageHeadingPanel(panel, contentRoot);
                if (headingPanel) {
                    headingPanel.setAttribute("data-responsive-page-heading", "true");
                    headingPanels.add(headingPanel);
                }
                if (record) setExpanded(record, record.expanded, mediaQuery.matches);
            }

            if (hasUnhydratedPanel && retries < 20) {
                retries += 1;
                retryTimer = setTimeout(scheduleEnhance, 75);
            } else {
                retries = 0;
            }
        };

        const scheduleEnhance = () => {
            if (retryTimer !== null) {
                clearTimeout(retryTimer);
                retryTimer = null;
            }
            if (frameId !== null) cancelAnimationFrame(frameId);
            frameId = requestAnimationFrame(enhancePanels);
        };

        const handleBreakpointChange = () => {
            for (const record of records.values()) {
                setExpanded(record, !mediaQuery.matches, mediaQuery.matches);
            }
        };

        const observer = new MutationObserver(() => {
            retries = 0;
            scheduleEnhance();
        });
        observer.observe(contentRoot, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["class"],
        });
        mediaQuery.addEventListener("change", handleBreakpointChange);
        scheduleEnhance();

        return () => {
            observer.disconnect();
            mediaQuery.removeEventListener("change", handleBreakpointChange);
            if (frameId !== null) cancelAnimationFrame(frameId);
            if (retryTimer !== null) clearTimeout(retryTimer);
            for (const [panel, record] of records) removePanel(panel, record);
            for (const headingPanel of headingPanels) {
                headingPanel.removeAttribute("data-responsive-page-heading");
            }
        };
    }, [pathname]);

    return null;
}
