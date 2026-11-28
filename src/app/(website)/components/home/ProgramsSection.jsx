"use client";

import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import Slider from "react-slick";
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  MapPin,
  Building2,
  Filter,
  RotateCcw,
} from "lucide-react";

const REAL_PROGRAM_FALLBACKS = [
  "/images/uploads/programs/program_1792399774106_508752.jpg",
  "/images/uploads/programs/program_1792403752607_500119.png",
  "/images/uploads/programs/program_1792403863372_287868.png",
  "/images/uploads/programs/program_1792403990418_65968.png",
  "/images/website/program-high-performance.jpg",
  "/images/website/program-one-to-one.jpg",
  "/images/website/program-small-group.jpg",
];

function resolveProgramImage(p, idx) {
  const img = p.program_image || p.image;
  if (img && typeof img === "string" && img.trim() && !img.endsWith(".svg")) {
    const clean = img.trim();
    if (clean.startsWith("http://") || clean.startsWith("https://") || clean.startsWith("/")) {
      return clean;
    }
    return `/images/uploads/programs/${clean}`;
  }
  return REAL_PROGRAM_FALLBACKS[idx % REAL_PROGRAM_FALLBACKS.length];
}

const FALLBACK_PROGRAMS = [
  {
    id: 1,
    academy_id: 1,
    branch_id: 1,
    title: "Junior Cricket Program",
    code: "CST-JNR",
    academy: "CST Pro Cricket Academy",
    branch: "Main Campus",
    desc: "Cricket training designed for young players with foundational batting and bowling skills.",
    image: "/images/uploads/programs/program_1792399774106_508752.jpg",
    price: "₹1,500",
    unit: "/ mo",
    badge: "",
  },
  {
    id: 2,
    academy_id: 1,
    branch_id: 2,
    title: "Beginner Cricket Training",
    code: "CST-BEG",
    academy: "CST Pro Cricket Academy",
    branch: "Dhananjay Campus",
    desc: "Learn basic cricket skills, grip, stance, footwork and rules under coach supervision.",
    image: "/images/uploads/programs/program_1792403752607_500119.png",
    price: "₹1,500",
    unit: "/ mo",
    badge: "badge--navy",
  },
  {
    id: 3,
    academy_id: 2,
    branch_id: 3,
    title: "Residential Academy",
    code: "CST-RES",
    academy: "Sports Mantra Cricket Academy",
    branch: "Match Ground",
    desc: "Full-immersion live-in training experience with hostel accommodation and nutrition.",
    image: "/images/uploads/programs/program_1792403863372_287868.png",
    price: "₹20,000",
    unit: "/ mo",
    badge: "",
  },
  {
    id: 4,
    academy_id: 1,
    branch_id: 1,
    title: "Day Mini Camp",
    code: "CST-CMP",
    academy: "CST Pro Cricket Academy",
    branch: "Main Campus",
    desc: "Intensive high-performance camp with match practice, fitness drills, and game tactical theory.",
    image: "/images/uploads/programs/program_1792403990418_65968.png",
    price: "₹5,500",
    unit: "/ camp",
    badge: "badge--navy",
  },
  {
    id: 5,
    academy_id: 2,
    branch_id: 3,
    title: "High Performance Elite Batch",
    code: "CST-ELT",
    academy: "Sports Mantra Cricket Academy",
    branch: "Match Arena",
    desc: "BCCI coach led advanced masterclasses, video analysis, and competitive tournament prep.",
    image: "/images/website/program-high-performance.jpg",
    price: "₹3,500",
    unit: "/ mo",
    badge: "",
  },
  {
    id: 6,
    academy_id: 1,
    branch_id: 1,
    title: "1-on-1 Specialist Coaching",
    code: "CST-1ON1",
    academy: "CST Pro Cricket Academy",
    branch: "All Campuses",
    desc: "Personalized batting technique correction and bowling biomechanics assessment.",
    image: "/images/website/program-one-to-one.jpg",
    price: "₹4,000",
    unit: "/ mo",
    badge: "badge--navy",
  },
];

export default function ProgramsSection({
  tag = "Coaching Programs",
  title = "FIND YOUR PERFECT TRAINING PROGRAM",
  actionText = "Compare All Programs & Fees",
  actionLink = "/programs",
}) {
  const [allPrograms, setAllPrograms] = useState(FALLBACK_PROGRAMS);
  const [academies, setAcademies] = useState([]);
  const [branches, setBranches] = useState([]);
  const [selectedAcademy, setSelectedAcademy] = useState("all");
  const [selectedBranch, setSelectedBranch] = useState("all");
  const sliderRef = useRef(null);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        // Fetch all active programs, academies, and branches across all academies
        const [progRes, acadRes, branchRes] = await Promise.all([
          fetch("/api/programs?scope=all&status=1").catch(() => null),
          fetch("/api/academies?scope=all").catch(() => null),
          fetch("/api/branch?scope=all&status=1").catch(() => null),
        ]);

        if (progRes && progRes.ok) {
          const json = await progRes.json();
          if (isMounted && json.success && Array.isArray(json.data) && json.data.length > 0) {
            const mapped = json.data.map((p, idx) => ({
              id: p.id,
              academy_id: p.academy_id,
              branch_id: p.branch_id,
              title: p.program_name,
              code: p.program_code || `PRG-${String(idx + 1).padStart(3, "0")}`,
              academy: p.academy_name || "Cricket Academy",
              branch: p.branch_name || "",
              desc: p.description || p.short_description || "High-performance structured cricket coaching.",
              image: resolveProgramImage(p, idx),
              price: p.program_fee ? `₹${Number(p.program_fee).toLocaleString("en-IN")}` : "₹1,500",
              unit: "/ mo",
              badge: idx % 2 === 1 ? "badge--navy" : "",
            }));
            setAllPrograms(mapped);
          }
        }

        if (acadRes && acadRes.ok) {
          const acadJson = await acadRes.json();
          if (isMounted && acadJson.success && Array.isArray(acadJson.data)) {
            setAcademies(acadJson.data);
          }
        }

        if (branchRes && branchRes.ok) {
          const branchJson = await branchRes.json();
          if (isMounted && branchJson.success && Array.isArray(branchJson.data)) {
            setBranches(branchJson.data);
          }
        }
      } catch (err) {
        // Fallback already in place
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Filter available branches based on selected academy
  const availableBranches =
    selectedAcademy === "all"
      ? branches
      : branches.filter((b) => String(b.academy_id) === String(selectedAcademy));

  // Filter programs based on selected academy & branch
  const filteredPrograms = allPrograms.filter((p) => {
    const matchAcademy =
      selectedAcademy === "all" || String(p.academy_id) === String(selectedAcademy);

    const matchBranch =
      selectedBranch === "all" ||
      String(p.branch_id) === String(selectedBranch) ||
      !p.branch_id;

    return matchAcademy && matchBranch;
  });

  const programs = filteredPrograms;

  // Build target URL for the inner /programs page carrying the selected academy & branch flow
  const targetLink = (() => {
    const params = new URLSearchParams();
    if (selectedAcademy && selectedAcademy !== "all") {
      params.set("academy_id", selectedAcademy);
    }
    if (selectedBranch && selectedBranch !== "all") {
      params.set("branch_id", selectedBranch);
    }
    const qs = params.toString();
    return qs ? `/programs?${qs}` : actionLink;
  })();

  // Slick Slider Settings: up to 4 items on desktop, responsive on tablet & mobile
  const sliderSettings = {
    dots: false,
    infinite: programs.length > 4,
    speed: 500,
    slidesToShow: Math.min(4, Math.max(1, programs.length)),
    slidesToScroll: 1,
    autoplay: programs.length > 4,
    autoplaySpeed: 4000,
    pauseOnHover: true,
    swipe: true,
    swipeToSlide: true,
    touchMove: true,
    touchThreshold: 10,
    arrows: false,
    adaptiveHeight: false,
    responsive: [
      {
        breakpoint: 1200,
        settings: {
          slidesToShow: Math.min(3, Math.max(1, programs.length)),
          slidesToScroll: 1,
          infinite: programs.length > 3,
        },
      },
      {
        breakpoint: 992,
        settings: {
          slidesToShow: Math.min(2, Math.max(1, programs.length)),
          slidesToScroll: 1,
          infinite: programs.length > 2,
        },
      },
      {
        breakpoint: 576,
        settings: {
          slidesToShow: 1,
          slidesToScroll: 1,
          infinite: programs.length > 1,
          dots: false,
        },
      },
    ],
  };

  return (
    <section className="section section--cream position-relative overflow-hidden" id="programs">
      <div className="container">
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
            <h2 className="title mb-0">
              FIND YOUR PERFECT <em>TRAINING PROGRAM</em>
            </h2>
          </div>

          {/* Slider Prev / Next Controls & Dynamic Flow Link */}
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <div className="d-flex align-items-center gap-2 bg-white p-1 px-2 rounded-pill shadow-sm border">
              <button
                type="button"
                onClick={() => sliderRef.current?.slickPrev()}
                className="btn btn-sm btn-outline-secondary rounded-circle d-flex align-items-center justify-content-center p-0"
                style={{ width: "36px", height: "36px", transition: "all 0.2s ease" }}
                aria-label="Previous Programs"
                title="Previous Programs"
                disabled={programs.length <= 1}
              >
                <ChevronLeft size={18} />
              </button>

              <button
                type="button"
                onClick={() => sliderRef.current?.slickNext()}
                className="btn btn-sm btn-outline-secondary rounded-circle d-flex align-items-center justify-content-center p-0"
                style={{ width: "36px", height: "36px", transition: "all 0.2s ease" }}
                aria-label="Next Programs"
                title="Next Programs"
                disabled={programs.length <= 1}
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <Link
              className="btn btn--outline btn--sm"
              href={targetLink}
              title="View all programs on dedicated listing page with selected filters"
            >
              All Programs →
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
                  <option value="all">All Academies ({allPrograms.length} Programs)</option>
                  {academies.map((acad) => {
                    const count = allPrograms.filter(
                      (p) => String(p.academy_id) === String(acad.id)
                    ).length;
                    return (
                      <option key={acad.id} value={acad.id}>
                        {acad.academy_name} ({count} Programs)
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
                  {availableBranches.map((br) => {
                    const brProgCount = allPrograms.filter(
                      (p) =>
                        String(p.branch_id) === String(br.id) &&
                        (selectedAcademy === "all" || String(p.academy_id) === String(br.academy_id))
                    ).length;
                    return (
                      <option key={br.id} value={br.id}>
                        {br.branch_name} {br.city ? `(${br.city})` : ""} {brProgCount > 0 ? `• ${brProgCount} Programs` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Result Counter & Reset Button */}
            <div className="col-12 col-lg-auto ms-lg-auto d-flex align-items-center gap-2 justify-content-between justify-content-lg-end pt-lg-3">
              <span className="small text-muted fw-medium">
                Showing <strong className="text-dark">{filteredPrograms.length}</strong> of {allPrograms.length}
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

        {/* Programs Slider or Empty State */}
        {programs.length === 0 ? (
          <div
            className="card p-5 text-center border-0 rounded-4 shadow-sm bg-white my-3"
            data-reveal
          >
            <div
              className="rounded-circle bg-light d-inline-flex align-items-center justify-content-center mx-auto mb-3"
              style={{ width: "64px", height: "64px" }}
            >
              <Building2 size={28} className="text-muted" />
            </div>
            <h4 className="fw-bold text-dark mb-1">No Programs Found</h4>
            <p className="text-muted small mb-3">
              No coaching programs match the selected academy and branch combination.
            </p>
            <button
              type="button"
              className="btn btn-sm btn-dark rounded-pill px-4 mx-auto"
              onClick={() => {
                setSelectedAcademy("all");
                setSelectedBranch("all");
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="cst-slider-wrapper">
            <Slider ref={sliderRef} {...sliderSettings}>
              {programs.map((p, i) => (
                <div key={p.id || i} className="h-100">
                  <article
                    className="card program h-100 d-flex flex-column"
                    style={{
                      background: "#ffffff",
                      borderRadius: "20px",
                      overflow: "hidden",
                      boxShadow: "0 10px 30px -10px rgba(7, 30, 38, 0.08)",
                      transition: "transform 0.35s ease, box-shadow 0.35s ease",
                      border: "1px solid rgba(7, 30, 38, 0.06)",
                    }}
                  >
                    <div
                      className="media ratio-43 position-relative"
                      style={{
                        background: "var(--navy, #071e26)",
                        overflow: "hidden",
                        minHeight: "220px",
                      }}
                    >
                      {/* Program Code Badge */}
                      <span
                        className={`badge ${p.badge || ""}`}
                        style={{
                          position: "absolute",
                          top: "14px",
                          left: "14px",
                          zIndex: 2,
                          backdropFilter: "blur(4px)",
                          fontWeight: 700,
                          fontSize: "0.75rem",
                          letterSpacing: "0.5px",
                        }}
                      >
                        {p.code}
                      </span>

                      <img
                        src={p.image}
                        alt={p.title}
                        loading="lazy"
                        width="600"
                        height="450"
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          transition: "transform 0.5s ease",
                        }}
                        onError={(e) => {
                          e.currentTarget.src = "/images/website/program-high-performance.jpg";
                        }}
                      />
                    </div>

                    <div
                      className="program__body p-4 d-flex flex-column flex-grow-1"
                      style={{ background: "#ffffff" }}
                    >
                      {/* Academy and Branch Info */}
                      <div className="mb-2">
                        <span
                          className="d-inline-flex align-items-center gap-1 small fw-bold text-truncate"
                          style={{
                            color: "var(--red, #cf1b2a)",
                            fontSize: "0.78rem",
                            maxWidth: "100%",
                          }}
                          title={`${p.academy}${p.branch ? ` • ${p.branch}` : ""}`}
                        >
                          <MapPin size={12} className="flex-shrink-0" />
                          <span className="text-truncate">{p.academy}</span>
                          {p.branch && (
                            <span className="text-muted fw-normal text-truncate">
                              • {p.branch}
                            </span>
                          )}
                        </span>
                      </div>

                      <h3
                        className="fw-bold mb-2 text-dark"
                        style={{
                          fontSize: "1.15rem",
                          lineHeight: 1.35,
                          minHeight: "2.7rem",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                        title={p.title}
                      >
                        {p.title}
                      </h3>

                      <p
                        className="text-muted small mb-3 flex-grow-1"
                        style={{
                          fontSize: "0.85rem",
                          lineHeight: 1.5,
                          display: "-webkit-box",
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {p.desc}
                      </p>

                      <div className="program__meta pt-3 border-top d-flex align-items-center justify-content-between mt-auto">
                        <span className="price fw-bold" style={{ fontSize: "1.25rem", color: "var(--navy, #071e26)" }}>
                          {p.price} <small className="text-muted fw-normal" style={{ fontSize: "0.8rem" }}>{p.unit || "/ mo"}</small>
                        </span>

                        <Link
                          className="link-arrow fw-bold d-inline-flex align-items-center gap-1"
                          style={{ fontSize: "0.85rem", color: "var(--red, #cf1b2a)" }}
                          href={`/book-free-trial?program=${p.id}&academy=${p.academy_id}`}
                        >
                          Enroll Now <ArrowRight size={14} />
                        </Link>
                      </div>
                    </div>
                  </article>
                </div>
              ))}
            </Slider>
          </div>
        )}

        {/* Section Footer Comparison CTA */}
        <div className="text-center mt-5" data-reveal>
          <Link
            className="btn btn--forest px-4 py-2.5 rounded-pill shadow-sm"
            href={targetLink}
          >
            {actionText} →
          </Link>
        </div>
      </div>
    </section>
  );
}
