"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  GitBranch,
  Images,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Shield,
  Workflow,
  X,
} from "lucide-react";
import styles from "./CreateAcademyRoadmap.module.css";
import {
  CREATE_ACADEMY_STEPS,
  WORKFLOW_MODAL_DATA,
} from "./createAcademyStepsData";

const STEP_ICON_MAP = {
  Building2,
  GitBranch,
  BookOpen,
  Award,
  Layers,
  MapPin,
  Shield,
};

function cleanHeading(title = "") {
  return String(title).replace(/\.+$/, "");
}

function PreviewGalleryModal({ activeItem, onClose }) {
  const images = activeItem?.images || [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [fitMode, setFitMode] = useState(
    activeItem?.defaultFitMode ? "fit" : "readable"
  );

  const safeIndex = activeIndex < images.length ? activeIndex : 0;
  const currentImage = images[safeIndex];
  const hasMultiple = images.length > 1;

  const goPrev = useCallback(() => {
    if (images.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
  }, [images.length]);

  const goNext = useCallback(() => {
    if (images.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % images.length);
  }, [images.length]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, goPrev, goNext]);

  if (!activeItem || !currentImage) return null;

  const isFit = fitMode === "fit";

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-preview-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modalDialog}>
        {/* Header */}
        <div className={styles.modalHeader}>
          <div className={styles.modalHeaderText}>
            <div className={styles.modalHeaderMeta}>
              <span className={styles.modalStepPill}>
                {activeItem.step === "Full Process"
                  ? "Visual Blueprint"
                  : `Step ${activeItem.step} Preview`}
              </span>
              <span className={styles.modalCountPill}>
                {safeIndex + 1} of {images.length}{" "}
                {images.length === 1 ? "Image" : "Related Images"}
              </span>
            </div>
            <h3 id="setup-preview-modal-title" className={styles.modalTitle}>
              {cleanHeading(activeItem.title)}
            </h3>
            <p className={styles.modalSubtitle}>{activeItem.description}</p>
          </div>

          <div className={styles.modalHeaderActions}>
            <button
              type="button"
              className={styles.viewModeBtn}
              onClick={() => setFitMode((m) => (m === "fit" ? "readable" : "fit"))}
              aria-label={isFit ? "Switch to readable scroll zoom" : "Fit full image to screen"}
              title={isFit ? "Switch to readable scroll view" : "Fit full image in frame"}
            >
              {isFit ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
              <span>{isFit ? "Readable Zoom" : "Fit Page"}</span>
            </button>

            <button
              type="button"
              className={styles.modalCloseBtn}
              onClick={onClose}
              aria-label="Close preview popup"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className={styles.modalBody}>
          <div className={styles.stageOuter}>
            {hasMultiple && (
              <button
                type="button"
                className={`${styles.navArrowBtn} ${styles.navPrev}`}
                onClick={goPrev}
                aria-label="Previous image"
              >
                <ChevronLeft size={20} />
              </button>
            )}

            <div className={isFit ? styles.stageFitArea : styles.stageScrollArea}>
              <img
                key={`${currentImage.src}-${fitMode}`}
                src={currentImage.src}
                alt={currentImage.title}
                className={isFit ? styles.stageImgFit : styles.stageImgReadable}
              />
            </div>

            {hasMultiple && (
              <button
                type="button"
                className={`${styles.navArrowBtn} ${styles.navNext}`}
                onClick={goNext}
                aria-label="Next image"
              >
                <ChevronRight size={20} />
              </button>
            )}
          </div>

          <div className={styles.captionCard}>
            <div>
              <h4 className={styles.captionTitle}>{currentImage.title}</h4>
              <p className={styles.captionDesc}>{currentImage.caption}</p>
            </div>
            <span className={styles.captionHintBadge}>
              {hasMultiple
                ? "Click thumbnails or arrows to switch"
                : isFit
                ? "Full image fitted to frame"
                : "Scroll inside preview to inspect form"}
            </span>
          </div>

          {hasMultiple && (
            <div
              className={styles.thumbsStrip}
              role="tablist"
              aria-label="Related screen thumbnails"
            >
              {images.map((img, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <button
                    key={img.src}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`${styles.thumbBtn} ${
                      isActive ? styles.thumbBtnActive : ""
                    }`}
                    onClick={() => setActiveIndex(idx)}
                  >
                    <img
                      src={img.src}
                      alt={img.title}
                      className={styles.thumbImg}
                      loading="lazy"
                    />
                    <span className={styles.thumbLabel}>{img.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={styles.modalFooter}>
          <span className={styles.footerNote}>
            Start with Step 1 below to unlock your full CST Sports MIS portal.
          </span>
          <div className={styles.footerActions}>
            <a
              href="#create-academy-form"
              className={styles.footerPrimaryBtn}
              onClick={onClose}
            >
              <span>Create Academy Now</span>
              <ArrowRight size={14} />
            </a>
            <button
              type="button"
              className={styles.footerCloseBtn}
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CreateAcademyRoadmapSection() {
  const [selectedPreview, setSelectedPreview] = useState(null);

  return (
    <>
      {/* 7-Step Cricket Academy Setup Roadmap */}
      <section className="saas-section" id="setup-steps">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "780px" }}>
            <span className="saas-eyebrow">Quick Onboarding Roadmap</span>
            <h2 className="saas-h2">
              How to Setup Cricket <em>Academy</em>
            </h2>
            <p className="saas-lead">
              Click any step card below to preview real CST Sports MIS screens, then submit the form below to create your Academy &amp; Academy Admin account immediately.
            </p>
          </div>

          <div className="row g-4">
            {CREATE_ACADEMY_STEPS.map((item, idx) => {
              const Icon = STEP_ICON_MAP[item.iconKey] || Building2;
              const imgCount = item.images.length;

              return (
                <div key={item.step} className="col-md-6 col-lg-4">
                  <button
                    type="button"
                    className={styles.stepCard}
                    style={{ "--step-index": idx }}
                    onClick={() => setSelectedPreview(item)}
                    aria-label={`${item.step}. ${item.title} — View ${imgCount} related screen ${imgCount === 1 ? "preview" : "previews"}`}
                  >
                    <div>
                      <div className={styles.stepCardTop}>
                        <span className={styles.stepNumberBadge}>{item.step}</span>
                        <span className={styles.stepIconWrap}>
                          <Icon size={19} aria-hidden="true" />
                        </span>
                      </div>
                      <h3 className="saas-h3">
                        {item.step}. {item.title}
                      </h3>
                      <p className={styles.stepDesc}>{item.description}</p>
                    </div>

                    <div className={styles.stepCardFooter}>
                      <span className={styles.previewPill}>
                        <Eye size={13} aria-hidden="true" />
                        <span>View Preview</span>
                      </span>
                      <span className={styles.countChip}>
                        <span className={styles.pulseDot} aria-hidden="true" />
                        <Images size={13} aria-hidden="true" />
                        <span>
                          {imgCount} {imgCount === 1 ? "Screen" : "Screens"}
                        </span>
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}

            <div className="col-md-6 col-lg-8">
              <div
                className={styles.ctaCard}
                style={{ "--step-index": CREATE_ACADEMY_STEPS.length }}
              >
                <div>
                  <div
                    className="fw-bold text-uppercase small mb-2"
                    style={{ color: "#5EE6D0", letterSpacing: "0.08em" }}
                  >
                    Ready to Begin?
                  </div>
                  <h3 className="saas-h3 text-white mb-2">
                    Start With Step 1 Right Below
                  </h3>
                  <p style={{ fontSize: "13.5px", color: "#D2DCE8", margin: 0, maxWidth: "460px" }}>
                    Create your Academy &amp; Admin login with a 1-Month Free Trial, then configure Steps 2–7 directly from your portal.
                  </p>
                </div>

                <div className="d-flex gap-2 flex-wrap flex-shrink-0 justify-content-center justify-content-lg-end">
                  <a href="#create-academy-form" className="saas-btn saas-btn--primary">
                    <span>Go to Form</span>
                    <ArrowRight size={15} />
                  </a>
                  <Link href="/price" className="saas-btn saas-btn--outlineLight">
                    <span>Compare Plans</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Visual 16-Step Complete Setup Workflow Infographic */}
      <section className={styles.workflowSection} id="setup-workflow">
        <div className="saas-container">
          <div className="text-center mx-auto mb-4" style={{ maxWidth: "780px" }}>
            <span className="saas-eyebrow">Complete End-to-End Blueprint</span>
            <h2 className="saas-h2">
              CST Sports Academy Setup <em>Workflow</em>
            </h2>
            <p className="saas-lead">
              See how all 16 operations connect across 4 phases — from creating your academy and branches to batches, grounds, fees, matches, and live dashboard tracking.
            </p>
          </div>

          <div className={styles.workflowFrame}>
            <div className={styles.workflowHeader}>
              <div className="d-flex align-items-center gap-2">
                <Workflow size={20} color="#5EE6D0" aria-hidden="true" />
                <strong style={{ fontSize: "14px", letterSpacing: "0.02em" }}>
                  4-Phase Digital Academy Setup Architecture (Steps 1–16)
                </strong>
              </div>

              <div className={styles.workflowPhasesRow}>
                <span className={styles.phaseBadge}>Phase 1: Foundation (1–4)</span>
                <span className={styles.phaseBadge}>Phase 2: Training (5–9)</span>
                <span className={styles.phaseBadge}>Phase 3: Grounds &amp; Access (10–11)</span>
                <span className={styles.phaseBadge}>Phase 4: Competitions &amp; Fees (12–16)</span>
              </div>
            </div>

            <button
              type="button"
              className={styles.workflowMediaBtn}
              onClick={() =>
                setSelectedPreview({ ...WORKFLOW_MODAL_DATA, defaultFitMode: true })
              }
              aria-label="Open CST Sports Academy Setup Workflow diagram in full screen popup"
            >
              <img
                src="/images/website/create-academy/CST-Sports-Academy-Setup-Workflow.jpg"
                alt="CST Sports Academy Setup Process Workflow across 4 phases and 16 steps"
                className={styles.workflowImg}
                loading="lazy"
              />
              <span className={styles.workflowZoomHint}>
                <Maximize2 size={14} aria-hidden="true" />
                <span>Click to View Full Workflow</span>
              </span>
            </button>
          </div>
        </div>
      </section>

      {selectedPreview && (
        <PreviewGalleryModal
          key={selectedPreview.step}
          activeItem={selectedPreview}
          onClose={() => setSelectedPreview(null)}
        />
      )}
    </>
  );
}
