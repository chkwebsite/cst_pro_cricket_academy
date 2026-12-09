"use client";

import Link from "next/link";
import { useEffect, useState, useRef, useMemo } from "react";
import Slider from "react-slick";
import { useResponsiveSlides } from "../lib/useResponsiveSlides";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Phone,
  Clock,
  Navigation,
  Building2,
  Filter,
  RotateCcw,
} from "lucide-react";

const GROUND_PHOTOS = [
  "/images/uploads/grounds/1790854770374-50134.png",
  "/images/uploads/grounds/1790854818232-664323.png",
  "/images/uploads/grounds/1790854920554-712937.png",
  "/images/uploads/grounds/1790854770381-164112.png",
  "/images/uploads/grounds/1790854818236-328687.png",
];

const FALLBACK_BRANCHES = [
  {
    id: "branch-1",
    rawId: 1,
    academy_id: 1,
    name: "CST Pro Cricket Academy (Main)",
    academy: "CST Pro Cricket Academy",
    academy_name: "CST Pro Cricket Academy",
    tag: "MAIN CAMPUS & HQ",
    badgeClass: "badge--red",
    tagline: "High-Performance Center & Headquarters",
    address: "Maruti Kunj, Near DPS Maruti Kunj, Gurugram, Haryana, 122002",
    city: "Gurugram",
    phone: "8285831503",
    hours: "Mon–Sat · 6:00 AM – 7:30 PM",
    status: "OPEN TODAY",
    image: "/images/uploads/grounds/1790854770374-50134.png",
    facilities: [
      "5 Turf Wickets",
      "BOLA Bowling Machine",
      "800-Lux Floodlights",
      "Hostel & Cafeteria",
      "Strength Gym",
    ],
  },
  {
    id: "branch-2",
    rawId: 2,
    academy_id: 1,
    name: "Dhananjay Cricket Academy",
    academy: "CST Pro Cricket Academy",
    academy_name: "CST Pro Cricket Academy",
    tag: "TRAINING CAMPUS",
    badgeClass: "badge--navy",
    tagline: "Elite Practice Nets & Skill Hub",
    address: "Prem Kunj, Maruti Kunj, Gurugram, Haryana, 122002",
    city: "Gurugram",
    phone: "9971109868",
    hours: "Mon–Sat · 6:00 AM – 7:30 PM",
    status: "OPEN TODAY",
    image: "/images/uploads/grounds/1790854818232-664323.png",
    facilities: [
      "Curated Turf Wicket",
      "Speed Bowling Machine",
      "Cement Nets",
      "Dedicated Dugouts",
      "Safe Parking",
    ],
  },
  {
    id: "branch-3",
    rawId: 3,
    academy_id: 2,
    name: "Sports Mantra Match Ground",
    academy: "Sports Mantra Cricket Academy",
    academy_name: "Sports Mantra Cricket Academy",
    tag: "MATCH GROUND & COMPLEX",
    badgeClass: "",
    tagline: "Tournament Ground & Floodlit Arena",
    address: "Maruti Kunj, Sohna Road, Gurugram, Haryana, 122002",
    city: "Gurugram",
    phone: "8285831503",
    hours: "All Days · 5:30 AM – 10:00 PM",
    status: "OPEN TODAY",
    image: "/images/uploads/grounds/1790854920554-712937.png",
    facilities: [
      "70m Boundary Ground",
      "Curated Match Turf",
      "Player Pavilion",
      "Digital Scoreboard",
      "Night Floodlights",
    ],
  },
  {
    id: "branch-4",
    rawId: 4,
    academy_id: 2,
    name: "Sports Mantra Academy - Sec 48",
    academy: "Sports Mantra Cricket Academy",
    academy_name: "Sports Mantra Cricket Academy",
    tag: "SKILLS HUB",
    badgeClass: "badge--navy",
    tagline: "Turf Practice & Bowling Automation",
    address: "Sector 48, Sohna Road, Gurugram, Haryana, 122018",
    city: "Gurugram",
    phone: "8285831503",
    hours: "Mon–Sat · 6:00 AM – 8:00 PM",
    status: "OPEN TODAY",
    image: "/images/uploads/grounds/1790854770381-164112.png",
    facilities: [
      "3 Turf Pitches",
      "Automated Bowling Machine",
      "Video Analysis",
      "Fitness Studio",
    ],
  },
  {
    id: "branch-5",
    rawId: 5,
    academy_id: 1,
    name: "CST Cricket Arena - South Campus",
    academy: "CST Pro Cricket Academy",
    academy_name: "CST Pro Cricket Academy",
    tag: "OUTDOOR COMPLEX",
    badgeClass: "badge--red",
    tagline: "Turf Match Ground & Coaching Center",
    address: "Sohna South, Gurugram, Haryana, 122103",
    city: "Gurugram",
    phone: "9971109868",
    hours: "All Days · 6:00 AM – 9:00 PM",
    status: "OPEN TODAY",
    image: "/images/uploads/grounds/1790854818236-328687.png",
    facilities: [
      "Curated Turf Pitch",
      "High-Lux Lights",
      "Indoor Nets",
      "Player Lounge",
    ],
  },
];

function getDefaultBranchImage(branch, idx) {
  const name = (branch.branch_name || branch.name || "").toLowerCase();
  if (name.includes("cst") || name.includes("main")) return GROUND_PHOTOS[0];
  if (name.includes("dhananjay")) return GROUND_PHOTOS[1];
  if (name.includes("mantra") || name.includes("match")) return GROUND_PHOTOS[2];
  return GROUND_PHOTOS[idx % GROUND_PHOTOS.length];
}

function resolveBranchImage(branch, idx) {
  const rawImg = branch.branch_image || branch.image;
  if (rawImg && typeof rawImg === "string" && rawImg.trim()) {
    const normalized = normalizeUploadUrl(rawImg, "branches");
    if (normalized) return normalized;
  }
  return getDefaultBranchImage(branch, idx);
}

function resolveBranchFacilities(branch) {
  const name = (branch.branch_name || branch.name || "").toLowerCase();
  if (name.includes("cst") || name.includes("main")) {
    return [
      "5 Turf Wickets",
      "BOLA Bowling Machine",
      "800-Lux Floodlights",
      "Hostel & Cafeteria",
    ];
  }
  if (name.includes("dhananjay")) {
    return [
      "Curated Turf Wicket",
      "Speed Bowling Machine",
      "Cement Nets",
      "Dedicated Dugouts",
    ];
  }
  if (name.includes("mantra") || name.includes("match")) {
    return [
      "70m Match Ground",
      "Match Turf Pitch",
      "Player Pavilion",
      "Digital Scoreboard",
    ];
  }
  return ["Turf Practice Pitch", "Automated Bowling Machine", "Floodlights", "Safety Nets"];
}

export default function BranchesSection({
  tag = "Find Us",
  title = "OUR BRANCHES",
  subtitle = "Train close to home. Visit any branch for a free trial session.",
}) {
  const [allBranches, setAllBranches] = useState(FALLBACK_BRANCHES);
  const [academies, setAcademies] = useState([]);
  const [selectedAcademy, setSelectedAcademy] = useState("all");
  const [selectedBranch, setSelectedBranch] = useState("all");
  const sliderRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        const [branchRes, acadRes] = await Promise.all([
          fetch("/api/branch?status=1&scope=all").catch(() => null),
          fetch("/api/academies?scope=all").catch(() => null),
        ]);

        if (acadRes && acadRes.ok) {
          const acadJson = await acadRes.json();
          if (isMounted && acadJson.success && Array.isArray(acadJson.data)) {
            setAcademies(acadJson.data);
          }
        }

        if (branchRes && branchRes.ok) {
          const json = await branchRes.json();
          const rawBranches = Array.isArray(json.data)
            ? json.data
            : Array.isArray(json.branches)
            ? json.branches
            : Array.isArray(json)
            ? json
            : [];

          if (isMounted && rawBranches.length > 0) {
            const mapped = rawBranches.map((b, idx) => {
              const bName = b.branch_name || b.name || `Branch ${idx + 1}`;
              const addressParts = [
                b.address_line || b.address,
                b.city,
                b.state,
                b.pin_code || b.pincode,
              ]
                .filter(Boolean)
                .join(", ");

              return {
                id: b.id || `branch-${idx}`,
                rawId: b.id,
                academy_id: b.academy_id || (idx % 2 === 0 ? 1 : 2),
                name: bName,
                branch_name: bName,
                academy: b.academy_name || "Cricket Academy",
                academy_name: b.academy_name || "Cricket Academy",
                city: b.city || "Gurugram",
                tag:
                  idx === 0
                    ? "MAIN CAMPUS & HQ"
                    : idx === 1
                    ? "TRAINING CAMPUS"
                    : idx === 2
                    ? "MATCH GROUND & COMPLEX"
                    : "BRANCH CAMPUS",
                badgeClass:
                  idx === 0 ? "badge--red" : idx === 1 ? "badge--navy" : "",
                tagline:
                  idx === 0
                    ? "High-Performance Center & Headquarters"
                    : idx === 1
                    ? "Elite Practice Nets & Skill Hub"
                    : "Tournament Ground & Floodlit Arena",
                address: addressParts || "Gurugram, Haryana",
                phone: b.phone || b.contact_number || "8285831503",
                hours: b.operating_hours || "Mon–Sat · 6:00 AM – 7:30 PM",
                status: "OPEN TODAY",
                image: resolveBranchImage(b, idx),
                fallbackImage: getDefaultBranchImage(b, idx),
                facilities: resolveBranchFacilities(b, idx),
              };
            });

            // If less than 4 returned, supplement with fallbacks for smooth carousel
            if (mapped.length < 4) {
              const remaining = FALLBACK_BRANCHES.slice(mapped.length);
              setAllBranches([...mapped, ...remaining]);
            } else {
              setAllBranches(mapped);
            }
          }
        }
      } catch (e) {
        // Fallback in place
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Merge unique academy options from both API and branches
  const allAcademyOptions = useMemo(() => {
    const map = new Map();
    academies.forEach((a) => {
      if (a && a.id) {
        map.set(String(a.id), { id: a.id, academy_name: a.academy_name || a.name });
      }
    });
    allBranches.forEach((b) => {
      if (b.academy_id && !map.has(String(b.academy_id))) {
        map.set(String(b.academy_id), { id: b.academy_id, academy_name: b.academy_name || b.academy });
      }
    });
    return Array.from(map.values());
  }, [academies, allBranches]);

  // Filter available branches based on selected academy
  const availableBranches = useMemo(() => {
    if (selectedAcademy === "all") return allBranches;
    return allBranches.filter((b) => String(b.academy_id) === String(selectedAcademy));
  }, [allBranches, selectedAcademy]);

  // Filter displayed branches based on selected academy and branch
  const displayedBranches = useMemo(() => {
    return allBranches.filter((b) => {
      const matchAcad =
        selectedAcademy === "all" || String(b.academy_id) === String(selectedAcademy);
      const matchBranch =
        selectedBranch === "all" ||
        String(b.id) === String(selectedBranch) ||
        String(b.rawId) === String(selectedBranch);
      return matchAcad && matchBranch;
    });
  }, [allBranches, selectedAcademy, selectedBranch]);

  // Dynamic flow link carrying filters to the inner /branches page
  const targetLink = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedAcademy && selectedAcademy !== "all") {
      params.set("academy_id", selectedAcademy);
    }
    if (selectedBranch && selectedBranch !== "all") {
      params.set("branch_id", selectedBranch);
    }
    const qs = params.toString();
    return qs ? `/branches?${qs}` : "/branches";
  }, [selectedAcademy, selectedBranch]);

  const activeSlidesToShow = useResponsiveSlides(displayedBranches.length, 3);

  // Slick Slider Settings: 1 item on mobile (<768px), 2 on tablet, up to 3 on desktop
  const sliderSettings = {
    dots: false,
    infinite: displayedBranches.length > activeSlidesToShow,
    speed: 500,
    slidesToShow: activeSlidesToShow,
    slidesToScroll: 1,
    autoplay: displayedBranches.length > activeSlidesToShow,
    autoplaySpeed: 4500,
    pauseOnHover: true,
    swipe: true,
    swipeToSlide: true,
    touchMove: true,
    touchThreshold: 10,
    arrows: false,
    adaptiveHeight: false,
  };

  return (
    <section
      className="section"
      id="branches"
      style={{ position: "relative", overflow: "hidden", background: "var(--cream)" }}
    >
      {/* Floating Bubble Wave Animation */}
      <div className="bubble-wave-container" aria-hidden="true">
        <span className="bubble-wave-item b1"></span>
        <span className="bubble-wave-item b2"></span>
        <span className="bubble-wave-item b3"></span>
        <span className="bubble-wave-item b4"></span>
        <span className="bubble-wave-item b5"></span>
        <span className="bubble-wave-item b6"></span>
        <span className="bubble-wave-item b7"></span>
        <span className="bubble-wave-item b8"></span>
        <span className="bubble-wave-item b9"></span>
        <span className="bubble-wave-item b10"></span>
      </div>

      <div className="container" style={{ position: "relative", zIndex: 2 }}>
        {/* Section Header with Responsive Navigation Controls */}
        <div
          className="section-head section-head--left mb-3"
          data-reveal
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "end",
            gap: "16px",
            maxWidth: "none",
          }}
        >
          <div style={{ flex: "1 1 280px" }}>
            <span className="eyebrow">{tag}</span>
            <h2 className="title mb-0">{title}</h2>
            <p className="lead mt-2 mb-0">{subtitle}</p>
          </div>

          {/* Slider Prev / Next Controls & View All Flow Link */}
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <div className="d-flex align-items-center gap-2 bg-white p-1 px-2 rounded-pill shadow-sm border">
              <button
                type="button"
                onClick={() => sliderRef.current?.slickPrev()}
                className="btn btn-sm btn-outline-secondary rounded-circle d-flex align-items-center justify-content-center p-0"
                style={{ width: "36px", height: "36px", transition: "all 0.2s ease" }}
                aria-label="Previous Branches"
                title="Previous Branches"
                disabled={displayedBranches.length <= 1}
              >
                <ChevronLeft size={18} />
              </button>

              <button
                type="button"
                onClick={() => sliderRef.current?.slickNext()}
                className="btn btn-sm btn-outline-secondary rounded-circle d-flex align-items-center justify-content-center p-0"
                style={{ width: "36px", height: "36px", transition: "all 0.2s ease" }}
                aria-label="Next Branches"
                title="Next Branches"
                disabled={displayedBranches.length <= 1}
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <Link
              className="btn btn--outline btn--sm"
              href={targetLink}
              title="View all branches on dedicated listing page with selected filters"
            >
              All Branches →
            </Link>
          </div>
        </div>

        {/* Academy & Branch Dropdown Filter Bar */}
        <div
          className="p-3 p-md-4 rounded-4 shadow-sm bg-white border border-light-subtle mb-4"
          data-reveal
          style={{
            boxShadow: "0 10px 30px -10px rgba(7, 30, 38, 0.06)",
          }}
        >
          <div className="row g-3 align-items-center">
            {/* Filter Badge / Header */}
            

            {/* Academy Dropdown */}
            <div className="col-12 col-sm-6 col-lg-4">
              <div className="d-flex flex-column">
                <label className="form-label small text-muted fw-bold mb-1 d-flex align-items-center gap-1">
                  <Building2 size={13} className="text-secondary" /> Select Academy
                </label>
                <select
                  className="form-select form-select-sm rounded-pill px-3 py-2 fw-medium shadow-none border"
                  value={selectedAcademy}
                  onChange={(e) => {
                    setSelectedAcademy(e.target.value);
                    setSelectedBranch("all");
                  }}
                  style={{
                    backgroundColor: "#f8fafc",
                    borderColor: selectedAcademy !== "all" ? "var(--forest, #071e26)" : "#e2e8f0",
                    fontSize: "0.86rem",
                    color: "#1e293b",
                    cursor: "pointer",
                  }}
                >
                  <option value="all">All Academies ({allBranches.length} Branches)</option>
                  {allAcademyOptions.map((acad) => {
                    const count = allBranches.filter(
                      (b) => String(b.academy_id) === String(acad.id)
                    ).length;
                    return (
                      <option key={acad.id} value={acad.id}>
                        {acad.academy_name} ({count} Branches)
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Branch Dropdown (Dependent on Academy Selection) */}
            <div className="col-12 col-sm-6 col-lg-4">
              <div className="d-flex flex-column">
                <label className="form-label small text-muted fw-bold mb-1 d-flex align-items-center gap-1">
                  <MapPin size={13} className="text-secondary" /> Select Branch
                </label>
                <select
                  className="form-select form-select-sm rounded-pill px-3 py-2 fw-medium shadow-none border"
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  disabled={availableBranches.length === 0}
                  style={{
                    backgroundColor: "#f8fafc",
                    borderColor: selectedBranch !== "all" ? "var(--forest, #071e26)" : "#e2e8f0",
                    fontSize: "0.86rem",
                    color: "#1e293b",
                    cursor: availableBranches.length === 0 ? "not-allowed" : "pointer",
                  }}
                >
                  <option value="all">
                    {selectedAcademy === "all"
                      ? "All Branches (All Academies)"
                      : "All Branches in this Academy"}
                  </option>
                  {availableBranches.map((br) => (
                    <option key={br.id || br.rawId} value={br.rawId || br.id}>
                      {br.name || br.branch_name} {br.city ? `(${br.city})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Result Counter & Reset Button */}
            <div className="col-12 col-lg-auto ms-lg-auto d-flex align-items-center gap-2 justify-content-between justify-content-lg-end pt-lg-3">
              <span className="small text-muted fw-medium">
                Showing <strong className="text-dark">{displayedBranches.length}</strong> of {allBranches.length}
              </span>
              {(selectedAcademy !== "all" || selectedBranch !== "all") && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger rounded-pill px-3 py-1 d-inline-flex align-items-center gap-1"
                  style={{ fontSize: "0.78rem" }}
                  onClick={() => {
                    setSelectedAcademy("all");
                    setSelectedBranch("all");
                  }}
                >
                  <RotateCcw size={12} /> Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Carousel / Empty State */}
        {displayedBranches.length === 0 ? (
          <div
            className="text-center p-5 bg-white rounded-4 border border-light-subtle shadow-sm my-4"
            data-reveal
          >
            <MapPin size={38} className="text-muted opacity-50 mb-3" />
            <h4 className="fw-bold text-dark mb-1">No Branches Found</h4>
            <p className="text-muted small mb-3">
              No branches match the selected academy filter. Try selecting another academy or reset filters.
            </p>
            <button
              type="button"
              className="btn btn-sm btn-outline-navy rounded-pill px-4"
              onClick={() => {
                setSelectedAcademy("all");
                setSelectedBranch("all");
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          /* Slick Slider Responsive Container */
          <div className="cst-slider-wrapper">
            <Slider
              key={`branches-slider-${activeSlidesToShow}-${displayedBranches.length}`}
              ref={sliderRef}
              {...sliderSettings}
            >
              {displayedBranches.map((b, i) => (
                <div key={b.id || i} className="h-100">
                  <article
                    className="card branch h-100 d-flex flex-column"
                    style={{
                      background: "#ffffff",
                      borderRadius: "20px",
                      overflow: "hidden",
                      boxShadow: "0 10px 30px -10px rgba(7, 30, 38, 0.08)",
                      transition: "transform 0.3s ease, box-shadow 0.3s ease",
                    }}
                  >
                    {/* Media banner */}
                    <div
                      className="media position-relative"
                      style={{
                        aspectRatio: "16/10",
                        overflow: "hidden",
                        background: "var(--navy)",
                      }}
                    >
                      <span
                        className={`badge ${b.badgeClass}`}
                        style={{
                          position: "absolute",
                          top: "14px",
                          left: "14px",
                          zIndex: 2,
                          letterSpacing: "0.04em",
                        }}
                      >
                        {b.tag}
                      </span>
                      <img
                        src={b.image}
                        alt={b.name}
                        loading="lazy"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = b.fallbackImage || GROUND_PHOTOS[0];
                        }}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          transition: "transform 0.5s ease",
                        }}
                      />
                    </div>

                    {/* Branch body */}
                    <div
                      className="branch__body d-flex flex-column flex-grow-1"
                      style={{
                        padding: "20px 18px",
                      }}
                    >
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <span className="branch__status-pill">
                          <span className="branch__status-dot"></span>
                          {b.status}
                        </span>
                        <small className="text-muted fw-semibold text-truncate ms-2" title={b.academy}>
                          {b.academy}
                        </small>
                      </div>

                      <h3
                        style={{
                          fontFamily: "var(--font)",
                          fontWeight: 700,
                          fontSize: "18px",
                          color: "var(--navy)",
                          marginBottom: "4px",
                          lineHeight: 1.3,
                        }}
                      >
                        {b.name}
                      </h3>
                      <p
                        style={{
                          fontSize: "12.5px",
                          color: "var(--green-d)",
                          fontWeight: 600,
                          marginBottom: "10px",
                        }}
                      >
                        {b.tagline}
                      </p>

                      {/* Location */}
                      <div className="branch__meta-row mb-2">
                        <MapPin size={15} className="text-danger flex-shrink-0" />
                        <span className="small text-muted text-truncate" title={b.address}>
                          {b.address}
                        </span>
                      </div>

                      {/* Contact and hours */}
                      <div className="branch__meta-row mb-3">
                        <Clock size={15} className="text-muted flex-shrink-0" />
                        <span className="small text-muted text-truncate">
                          {b.phone} · {b.hours}
                        </span>
                      </div>

                      {/* Facilities tags */}
                      <div className="branch__facilities mb-3 flex-grow-1">
                        {b.facilities.map((fac, idx) => (
                          <span key={idx} className="branch__tag">
                            {fac}
                          </span>
                        ))}
                      </div>

                      {/* Actions */}
                      <div className="branch__actions mt-auto pt-3 border-top d-flex gap-2">
                        <a
                          className="btn btn--navy btn--sm flex-fill justify-content-center text-center"
                          href={`tel:${b.phone}`}
                        >
                          <Phone size={14} className="me-1" />
                          Call Now
                        </a>
                        <a
                          className="btn btn--outline btn--sm flex-fill justify-content-center text-center"
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            `${b.name}, ${b.address}`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Navigation size={14} className="me-1" />
                          Directions
                        </a>
                      </div>
                    </div>
                  </article>
                </div>
              ))}
            </Slider>
          </div>
        )}

        {/* Bottom CTA */}
        <div className="center" style={{ marginTop: "40px" }} data-reveal>
          <Link className="btn btn--navy" href={targetLink}>
            View All Branches →
          </Link>
        </div>

        <p
          className="center"
          style={{
            fontSize: "13px",
            color: "var(--muted)",
            marginTop: "14px",
          }}
        >
          Not sure which branch suits you?{" "}
          <Link
            href="/contact"
            style={{
              color: "var(--navy)",
              fontWeight: 600,
              textDecoration: "underline",
            }}
          >
            Talk to our team →
          </Link>
        </p>
      </div>
    </section>
  );
}
