"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const emptySubscribe = () => () => {};

/**
 * Portal-based responsive Bootstrap-compatible modal for next_panel pages.
 * Escapes page stacking contexts so headers, sidebars, and bottom mobile bars
 * never overlap or clip the modal.
 */
export default function PortalModal({
    isOpen,
    title,
    subtitle = "",
    icon = null,
    size = "md", // "md" | "lg"
    busy = false,
    onClose,
    onSubmit = null,
    footer = null,
    children,
    ariaLabelledBy = "portal-modal-title",
}) {
    const isClient = useSyncExternalStore(
        emptySubscribe,
        () => true,
        () => false
    );

    useEffect(() => {
        if (!isOpen) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKeyDown = (e) => {
            if (e.key === "Escape" && !busy) {
                onClose?.();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [isOpen, busy, onClose]);

    if (!isOpen || !isClient) return null;

    const maxWidth = size === "lg" ? "760px" : "540px";

    const innerContent = (
        <>
            <div
                className="modal-body px-3 px-sm-4 py-3"
                style={{
                    flex: "1 1 auto",
                    minHeight: 0,
                    overflowY: "auto",
                    overflowX: "hidden",
                    overscrollBehavior: "contain",
                }}
            >
                {children}
            </div>
            {footer && (
                <div
                    className="modal-footer border-top px-3 px-sm-4 py-3 d-flex flex-wrap justify-content-end gap-2 bg-light"
                    style={{ flexShrink: 0 }}
                >
                    {footer}
                </div>
            )}
        </>
    );

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={ariaLabelledBy}
            style={{
                position: "fixed",
                inset: 0,
                zIndex: 2050,
                backgroundColor: "rgba(15, 23, 42, 0.62)",
                backdropFilter: "blur(3px)",
                WebkitBackdropFilter: "blur(3px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "12px",
                overflow: "hidden",
            }}
            onClick={(e) => {
                if (e.target === e.currentTarget && !busy) {
                    onClose?.();
                }
            }}
        >
            <div
                className="modal-content rounded-4 border-0 shadow-lg bg-white"
                style={{
                    width: "100%",
                    maxWidth,
                    maxHeight: "calc(100dvh - 24px)",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    margin: 0,
                }}
            >
                <div
                    className="modal-header border-bottom px-3 px-sm-4 py-3 bg-white"
                    style={{
                        flexShrink: 0,
                        display: "flex",
                        flexWrap: "nowrap",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: "12px",
                    }}
                >
                    <div style={{ minWidth: 0, flex: "1 1 0%" }}>
                        <h5
                            id={ariaLabelledBy}
                            className="modal-title fw-bold d-flex align-items-center gap-2 mb-0 fs-6 fs-sm-5"
                            style={{ minWidth: 0 }}
                        >
                            {icon}
                            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{title}</span>
                        </h5>
                        {subtitle && (
                            <p className="text-muted small mb-0 mt-1" style={{ lineHeight: 1.35, overflowWrap: "anywhere" }}>
                                {subtitle}
                            </p>
                        )}
                    </div>
                    <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary rounded-circle p-0 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                        style={{ width: "32px", height: "32px" }}
                        aria-label="Close modal"
                        onClick={onClose}
                        disabled={busy}
                    >
                        <X size={16} />
                    </button>
                </div>

                {onSubmit ? (
                    <form
                        onSubmit={onSubmit}
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            flex: "1 1 auto",
                            minHeight: 0,
                            overflow: "hidden",
                        }}
                    >
                        {innerContent}
                    </form>
                ) : (
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            flex: "1 1 auto",
                            minHeight: 0,
                            overflow: "hidden",
                        }}
                    >
                        {innerContent}
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
}
