"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

function extractHeaderLabels(table) {
    const thead = table.querySelector(":scope > thead");
    if (!thead) return [];

    const headerRows = Array.from(thead.querySelectorAll(":scope > tr"));
    const targetRow = headerRows[headerRows.length - 1];
    if (!targetRow) return [];

    const labels = [];
    const headerCells = Array.from(targetRow.children).filter(
        (el) => el.tagName === "TH" || el.tagName === "TD"
    );

    for (const cell of headerCells) {
        const text = (cell.textContent || "").replace(/\s+/g, " ").trim();
        const span = Math.max(1, Number(cell.getAttribute("colspan")) || 1);
        for (let i = 0; i < span; i++) {
            labels.push(text);
        }
    }

    return labels;
}

function isElementHydrated(el) {
    if (!el || typeof el !== "object") return false;
    for (const key of Object.keys(el)) {
        if (key.startsWith("__reactFiber$") || key.startsWith("__reactProps$")) {
            return true;
        }
    }
    return false;
}

function setAttrIfChanged(el, name, value) {
    if (el.getAttribute(name) !== value) {
        el.setAttribute(name, value);
    }
}

function removeAttrIfPresent(el, name) {
    if (el.hasAttribute(name)) {
        el.removeAttribute(name);
    }
}

function enhanceTables() {
    const tables = document.querySelectorAll("table.table");
    let hasUnhydratedTable = false;

    for (const table of tables) {
        if (
            table.classList.contains("matrix-table") ||
            table.classList.contains("table-matrix") ||
            table.getAttribute("data-responsive-card") === "false"
        ) {
            continue;
        }
        if (!isElementHydrated(table)) {
            hasUnhydratedTable = true;
            continue;
        }
        const labels = extractHeaderLabels(table);
        const sections = table.querySelectorAll(":scope > tbody, :scope > tfoot");

        for (const section of sections) {
            const rows = Array.from(section.children).filter((el) => el.tagName === "TR");
            for (const row of rows) {
                const cells = Array.from(row.children).filter(
                    (el) => el.tagName === "TD" || el.tagName === "TH"
                );

                let colIdx = 0;
                const isSingleSpanRow =
                    cells.length === 1 && (Number(cells[0].getAttribute("colspan")) || 1) > 1;

                for (const cell of cells) {
                    if (!isElementHydrated(cell)) {
                        hasUnhydratedTable = true;
                        colIdx += Math.max(1, Number(cell.getAttribute("colspan")) || 1);
                        continue;
                    }
                    const span = Math.max(1, Number(cell.getAttribute("colspan")) || 1);
                    if (isSingleSpanRow || span > 1) {
                        setAttrIfChanged(cell, "data-card-full", "1");
                        removeAttrIfPresent(cell, "data-label");
                    } else {
                        removeAttrIfPresent(cell, "data-card-full");
                        const label = labels[colIdx] || "";
                        if (label) {
                            setAttrIfChanged(cell, "data-label", label);
                        } else {
                            removeAttrIfPresent(cell, "data-label");
                        }
                        if (
                            label.toLowerCase() === "actions" ||
                            label.toLowerCase() === "action" ||
                            cell.querySelector(".btn-group")
                        ) {
                            setAttrIfChanged(cell, "data-card-actions", "1");
                        } else {
                            removeAttrIfPresent(cell, "data-card-actions");
                        }
                    }
                    colIdx += span;
                }
            }
        }
    }

    return hasUnhydratedTable;
}

export default function ResponsiveTableEnhancer() {
    const pathname = usePathname();

    useEffect(() => {
        let rafId = null;
        let retryTimer = null;
        let retries = 0;

        const runEnhance = () => {
            rafId = null;
            const hasUnhydrated = enhanceTables();
            if (hasUnhydrated && retries < 20) {
                retries += 1;
                retryTimer = setTimeout(scheduleEnhance, 75);
            }
        };

        const scheduleEnhance = () => {
            if (retryTimer !== null) {
                clearTimeout(retryTimer);
                retryTimer = null;
            }
            if (rafId !== null) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(runEnhance);
        };

        scheduleEnhance();

        const target = document.querySelector("main") || document.body;
        const observer = new MutationObserver(() => {
            retries = 0;
            scheduleEnhance();
        });
        observer.observe(target, {
            childList: true,
            subtree: true,
        });

        return () => {
            observer.disconnect();
            if (rafId !== null) cancelAnimationFrame(rafId);
            if (retryTimer !== null) clearTimeout(retryTimer);
        };
    }, [pathname]);

    return null;
}
