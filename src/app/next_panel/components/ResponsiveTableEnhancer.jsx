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

function enhanceTables() {
    const tables = document.querySelectorAll("table.table");
    for (const table of tables) {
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
                    const span = Math.max(1, Number(cell.getAttribute("colspan")) || 1);
                    if (isSingleSpanRow || span > 1) {
                        cell.setAttribute("data-card-full", "1");
                        cell.removeAttribute("data-label");
                    } else {
                        cell.removeAttribute("data-card-full");
                        const label = labels[colIdx] || "";
                        if (label) {
                            cell.setAttribute("data-label", label);
                        } else {
                            cell.removeAttribute("data-label");
                        }
                        if (
                            label.toLowerCase() === "actions" ||
                            label.toLowerCase() === "action" ||
                            cell.querySelector(".btn-group")
                        ) {
                            cell.setAttribute("data-card-actions", "1");
                        } else {
                            cell.removeAttribute("data-card-actions");
                        }
                    }
                    colIdx += span;
                }
            }
        }
    }
}

export default function ResponsiveTableEnhancer() {
    const pathname = usePathname();

    useEffect(() => {
        let rafId = null;
        const scheduleEnhance = () => {
            if (rafId !== null) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                rafId = null;
                enhanceTables();
            });
        };

        scheduleEnhance();

        const observer = new MutationObserver(scheduleEnhance);
        observer.observe(document.body, {
            childList: true,
            subtree: true,
        });

        return () => {
            observer.disconnect();
            if (rafId !== null) cancelAnimationFrame(rafId);
        };
    }, [pathname]);

    return null;
}
