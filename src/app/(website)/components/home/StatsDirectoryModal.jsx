"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Compass,
  Globe,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Search,
  User,
  X,
} from "lucide-react";
import styles from "./StatsSection.module.css";

function getInitials(name = "") {
  const words = String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "CA";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function buildDirectionsUrl(branch) {
  if (branch?.directions && typeof branch.directions === "string" && branch.directions.trim()) {
    const raw = branch.directions.trim();
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      return raw;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raw)}`;
  }

  const query = [branch?.address, branch?.city, branch?.state, branch?.pin_code]
    .filter(Boolean)
    .join(", ") || branch?.branch_name || "Cricket Academy";

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function normalizeWebsiteHref(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

function AcademyPopupCard({ academy, index }) {
  const [imgFailed, setImgFailed] = useState(false);

  const name = academy?.academy_name || "Cricket Academy";
  const logoSrc = !imgFailed && academy?.logo ? academy.logo : "";
  const location = [academy?.city, academy?.state, academy?.pin_code]
    .filter(Boolean)
    .join(", ");
  const websiteHref = normalizeWebsiteHref(academy?.website);

  return (
    <article
      className={styles.listCard}
      style={{ "--card-index": index }}
    >
      <div>
        <div className={styles.academyCardHeader}>
          <div className={styles.academyLogoBox}>
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={`${name} logo`}
                className={styles.academyLogoImg}
                loading="lazy"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <div className={styles.academyInitials} aria-hidden="true">
                {getInitials(name)}
              </div>
            )}
          </div>

          <div className={styles.cardTitleBlock}>
            <div className={styles.badgeRow}>
              {academy?.academy_code && (
                <span className={styles.codeBadge}>{academy.academy_code}</span>
              )}
              <span className={styles.activeBadge}>
                <span className={styles.activeBadgeDot} aria-hidden="true" />
                Active
              </span>
            </div>
            <h4 className={styles.cardTitle} title={name}>
              {name}
            </h4>
          </div>
        </div>

        <div className={styles.cardBody}>
          <ul className={styles.metaList}>
            <li className={styles.metaItem}>
              <MapPin size={14} className={styles.metaIcon} aria-hidden="true" />
              <span className={styles.metaText}>
                {location || academy?.address || "India"}
              </span>
            </li>

            {academy?.contact_person && (
              <li className={styles.metaItem}>
                <User size={14} className={styles.metaIcon} aria-hidden="true" />
                <span className={styles.metaText}>{academy.contact_person}</span>
              </li>
            )}

            {academy?.phone && (
              <li className={styles.metaItem}>
                <Phone size={14} className={styles.metaIcon} aria-hidden="true" />
                <a href={`tel:${academy.phone}`} className={styles.metaLink}>
                  {academy.phone}
                </a>
              </li>
            )}

            {academy?.email && (
              <li className={styles.metaItem}>
                <Mail size={14} className={styles.metaIcon} aria-hidden="true" />
                <a
                  href={`mailto:${academy.email}`}
                  className={styles.metaLink}
                  title={academy.email}
                >
                  {academy.email}
                </a>
              </li>
            )}

            {websiteHref && (
              <li className={styles.metaItem}>
                <Globe size={14} className={styles.metaIcon} aria-hidden="true" />
                <a
                  href={websiteHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.metaLink}
                >
                  {academy.website}
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className={styles.cardFooter}>
        <Link
          href={`/branches?academy_id=${academy.id}`}
          className={`${styles.cardBtn} ${styles.cardBtnPrimary}`}
        >
          <span>View Branches</span>
          <ArrowRight size={13} aria-hidden="true" />
        </Link>
        <Link
          href={`/book-free-trial?academy_id=${academy.id}`}
          className={`${styles.cardBtn} ${styles.cardBtnOutline}`}
        >
          <span>Free Trial</span>
        </Link>
      </div>
    </article>
  );
}

function BranchPopupCard({ branch, index }) {
  const [imgFailed, setImgFailed] = useState(false);

  const name = branch?.branch_name || "Academy Branch";
  const academyName = branch?.academy_name || "Associate Academy";
  const imgSrc = !imgFailed && branch?.branch_image ? branch.branch_image : "";
  const fullAddress = [branch?.address, branch?.city, branch?.state, branch?.pin_code]
    .filter(Boolean)
    .join(", ");
  const directionsUrl = buildDirectionsUrl(branch);

  return (
    <article
      className={styles.listCard}
      style={{ "--card-index": index }}
    >
      <div>
        <div className={styles.branchMedia}>
          {imgSrc ? (
            <img
              src={imgSrc}
              alt={`${name} campus`}
              className={styles.branchMediaImg}
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className={styles.branchMediaFallback}>
              <MapPin size={26} aria-hidden="true" />
              <span style={{ fontSize: "11.5px", fontWeight: 700, letterSpacing: "0.06em" }}>
                {branch?.city || "ACTIVE BRANCH"}
              </span>
            </div>
          )}

          <div className={styles.branchMediaOverlayBadges}>
            {branch?.branch_code ? (
              <span className={styles.branchTopTag}>{branch.branch_code}</span>
            ) : (
              <span className={styles.branchTopTag}>Branch</span>
            )}
            <span className={styles.activeBadge}>
              <span className={styles.activeBadgeDot} aria-hidden="true" />
              Active
            </span>
          </div>
        </div>

        <div className={styles.cardBody}>
          <div className={styles.academyTag} title={academyName}>
            <Building2 size={12} aria-hidden="true" />
            <span className={styles.academyTagText}>{academyName}</span>
          </div>

          <h4 className={styles.cardTitle} title={name}>
            {name}
          </h4>

          <ul className={styles.metaList}>
            <li className={styles.metaItem}>
              <MapPin size={14} className={styles.metaIcon} aria-hidden="true" />
              <span className={styles.metaText}>
                {fullAddress || branch?.city || "India"}
              </span>
            </li>

            {branch?.phone && (
              <li className={styles.metaItem}>
                <Phone size={14} className={styles.metaIcon} aria-hidden="true" />
                <a href={`tel:${branch.phone}`} className={styles.metaLink}>
                  {branch.phone}
                </a>
              </li>
            )}

            {branch?.email && (
              <li className={styles.metaItem}>
                <Mail size={14} className={styles.metaIcon} aria-hidden="true" />
                <a
                  href={`mailto:${branch.email}`}
                  className={styles.metaLink}
                  title={branch.email}
                >
                  {branch.email}
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className={styles.cardFooter}>
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`${styles.cardBtn} ${styles.cardBtnOutline}`}
        >
          <Compass size={13} aria-hidden="true" />
          <span>Directions</span>
        </a>
        <Link
          href={`/branches?academy_id=${branch.academy_id}&branch_id=${branch.id}`}
          className={`${styles.cardBtn} ${styles.cardBtnPrimary}`}
        >
          <span>View Branch</span>
          <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

/**
 * Interactive popup modal displaying all active academies or all active academy
 * branches in responsive cards fetched live from the public API.
 */
export default function StatsDirectoryModal({ modalType, onClose }) {
  const isOpen = modalType === "academies" || modalType === "branches";

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAcademyId, setSelectedAcademyId] = useState("all");
  const [reloadTick, setReloadTick] = useState(0);

  const retryFetch = useCallback(() => {
    setError("");
    setLoading(true);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    const endpoint =
      modalType === "academies"
        ? "/api/academies?status=1&scope=public"
        : "/api/branch?status=1&scope=public";

    fetch(endpoint, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(
            json?.message ||
              (modalType === "academies"
                ? "Failed to load active academies."
                : "Failed to load active branches.")
          );
        }
        setItems(Array.isArray(json.data) ? json.data : []);
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          setItems([]);
          setError(err?.message || "Unable to fetch records right now.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [isOpen, modalType, reloadTick]);

  // Body scroll lock & Escape key handling
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const branchAcademyOptions = useMemo(() => {
    if (modalType !== "branches") return [];
    const map = new Map();
    items.forEach((b) => {
      if (b?.academy_id && b?.academy_name && !map.has(String(b.academy_id))) {
        map.set(String(b.academy_id), b.academy_name);
      }
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [items, modalType]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return items.filter((item) => {
      if (
        modalType === "branches" &&
        selectedAcademyId !== "all" &&
        String(item?.academy_id) !== String(selectedAcademyId)
      ) {
        return false;
      }

      if (!q) return true;

      const haystack =
        modalType === "academies"
          ? [
              item.academy_name,
              item.academy_code,
              item.city,
              item.state,
              item.address,
              item.contact_person,
            ]
          : [
              item.branch_name,
              item.branch_code,
              item.academy_name,
              item.academy_code,
              item.city,
              item.state,
              item.address,
            ];

      return haystack
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [items, modalType, searchQuery, selectedAcademyId]);

  if (!isOpen) return null;

  const isAcademies = modalType === "academies";
  const HeaderIcon = isAcademies ? Building2 : MapPin;

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-directory-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modalDialog}>
        {/* Header */}
        <div className={styles.modalHeader}>
          <div className={styles.modalHeaderRow}>
            <div className={styles.modalHeaderInfo}>
              <div className={styles.modalIconBadge}>
                <HeaderIcon size={23} aria-hidden="true" />
              </div>

              <div className={styles.modalTitleWrap}>
                <div className={styles.modalEyebrowRow}>
                  <span className={styles.modalEyebrow}>
                    Live Verified Directory
                  </span>
                  {!loading && !error && (
                    <span className={styles.modalCountPill}>
                      {items.length}{" "}
                      {isAcademies
                        ? items.length === 1
                          ? "Active Academy"
                          : "Active Academies"
                        : items.length === 1
                        ? "Active Branch"
                        : "Active Branches"}
                    </span>
                  )}
                </div>
                <h3 id="stats-directory-modal-title" className={styles.modalTitle}>
                  {isAcademies ? "All Active Academies" : "All Active Academy Branches"}
                </h3>
                <p className={styles.modalSubtitle}>
                  {isAcademies
                    ? "Verified partner cricket & sports academies currently running on CST Sports MIS."
                    : "Active multi-campus training locations and grounds connected to CST Sports MIS."}
                </p>
              </div>
            </div>

            <button
              type="button"
              className={styles.modalCloseBtn}
              onClick={onClose}
              aria-label="Close popup"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className={styles.modalToolbar}>
          <div className={styles.searchFieldWrap}>
            <Search size={15} className={styles.searchFieldIcon} aria-hidden="true" />
            <input
              type="search"
              className={styles.searchInput}
              placeholder={
                isAcademies
                  ? "Search academy by name, code, city, or state..."
                  : "Search branch by name, academy, code, or city..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={isAcademies ? "Search active academies" : "Search active branches"}
            />
            {searchQuery && (
              <button
                type="button"
                className={styles.clearSearchBtn}
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {!isAcademies && branchAcademyOptions.length > 1 && (
            <select
              className={styles.filterSelect}
              value={selectedAcademyId}
              onChange={(e) => setSelectedAcademyId(e.target.value)}
              aria-label="Filter branches by academy"
            >
              <option value="all">All Academies ({items.length})</option>
              {branchAcademyOptions.map((acad) => (
                <option key={acad.id} value={acad.id}>
                  {acad.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Body */}
        <div className={styles.modalBody}>
          {loading ? (
            <div className={styles.cardsGrid} aria-busy="true">
              {[0, 1, 2, 3, 4, 5].map((slot) => (
                <div key={slot} className={styles.skeletonCard}>
                  <div
                    className={styles.skeletonLine}
                    style={{ height: isAcademies ? "54px" : "110px", width: "100%" }}
                  />
                  <div
                    className={styles.skeletonLine}
                    style={{ height: "18px", width: "78%" }}
                  />
                  <div
                    className={styles.skeletonLine}
                    style={{ height: "14px", width: "92%" }}
                  />
                  <div
                    className={styles.skeletonLine}
                    style={{ height: "14px", width: "60%" }}
                  />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className={styles.stateBox}>
              <p className="text-danger fw-bold mb-2">{error}</p>
              <p className="text-muted small mb-3">
                Please check your connection and try loading the list again.
              </p>
              <button
                type="button"
                className={`${styles.cardBtn} ${styles.cardBtnPrimary}`}
                style={{ padding: "9px 18px" }}
                onClick={retryFetch}
              >
                <RotateCcw size={14} />
                <span>Retry</span>
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className={styles.stateBox}>
              <p className="fw-bold text-dark mb-1">
                {searchQuery || selectedAcademyId !== "all"
                  ? "No matching records found"
                  : isAcademies
                  ? "No active academies available right now"
                  : "No active branches available right now"}
              </p>
              <p className="text-muted small mb-3">
                {searchQuery || selectedAcademyId !== "all"
                  ? "Try clearing your search or academy filter to view all active entries."
                  : "New verified records appear here automatically once activated."}
              </p>
              {(searchQuery || selectedAcademyId !== "all") && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedAcademyId("all");
                  }}
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className={styles.cardsGrid}>
              {filteredItems.map((item, idx) =>
                isAcademies ? (
                  <AcademyPopupCard
                    key={item.id || idx}
                    academy={item}
                    index={idx}
                  />
                ) : (
                  <BranchPopupCard
                    key={item.id || idx}
                    branch={item}
                    index={idx}
                  />
                )
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={styles.modalFooter}>
          <span className={styles.modalFooterStatus}>
            {loading
              ? "Loading live records..."
              : `Showing ${filteredItems.length} of ${items.length} ${
                  isAcademies ? "active academies" : "active branches"
                }`}
          </span>

          <div className={styles.modalFooterActions}>
            <Link
              href={isAcademies ? "/academies" : "/branches"}
              className={styles.modalFooterLink}
              onClick={onClose}
            >
              <span>{isAcademies ? "Open Academies Page" : "Open Branches Page"}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <button
              type="button"
              className={styles.modalFooterCloseBtn}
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
