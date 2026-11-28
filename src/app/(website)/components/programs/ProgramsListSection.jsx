"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  MapPin,
  Building2,
  Check,
  ArrowRight,
  Sparkles,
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

function parseFeatures(rawFeatures) {
  if (!rawFeatures || typeof rawFeatures !== "string") return [];
  return rawFeatures
    .split(/[\r\n,]+/)
    .map((f) => f.replace(/^[-•*]\s*/, "").trim())
    .filter(
      (f) =>
        f &&
        f.length > 2 &&
        !f.toLowerCase().includes("program highlights") &&
        !f.toLowerCase().includes("program benefits")
    )
    .slice(0, 4);
}

function formatINR(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString("en-IN")}`;
}

export default function ProgramsListSection() {
  const searchParams = useSearchParams();
  const initialAcademy = searchParams.get("academy_id") || "all";
  const initialBranch = searchParams.get("branch_id") || "all";

  const [allPrograms, setAllPrograms] = useState([]);
  const [academies, setAcademies] = useState([]);
  const [branches, setBranches] = useState([]);
  const [selectedAcademy, setSelectedAcademy] = useState(initialAcademy);
  const [selectedBranch, setSelectedBranch] = useState(initialBranch);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function fetchData() {
      try {
        // Fetch all active programs, academies, and branches across all academies
        const [progRes, acadRes, branchRes] = await Promise.all([
          fetch("/api/programs?scope=all&status=1").catch(() => null),
          fetch("/api/academies?scope=all").catch(() => null),
          fetch("/api/branch?scope=all&status=1").catch(() => null),
        ]);

        if (progRes && progRes.ok) {
          const progJson = await progRes.json();
          if (isMounted && progJson.success && Array.isArray(progJson.data)) {
            setAllPrograms(progJson.data);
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
        console.error("Failed to load programs/academies/branches:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Filter available branches based on the selected academy
  const availableBranches =
    selectedAcademy === "all"
      ? branches
      : branches.filter((b) => String(b.academy_id) === String(selectedAcademy));

  // Filter programs based on selected academy, branch & search query
  const filteredPrograms = allPrograms.filter((p) => {
    const matchAcademy =
      selectedAcademy === "all" || String(p.academy_id) === String(selectedAcademy);

    const matchBranch =
      selectedBranch === "all" ||
      String(p.branch_id) === String(selectedBranch) ||
      !p.branch_id;

    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      (p.program_name && p.program_name.toLowerCase().includes(q)) ||
      (p.program_code && p.program_code.toLowerCase().includes(q)) ||
      (p.academy_name && p.academy_name.toLowerCase().includes(q)) ||
      (p.branch_name && p.branch_name.toLowerCase().includes(q)) ||
      (p.description && p.description.toLowerCase().includes(q));

    return matchAcademy && matchBranch && matchSearch;
  });

  const hasActiveFilters =
    selectedAcademy !== "all" || selectedBranch !== "all" || searchQuery.trim() !== "";

  const selectedAcademyObj = academies.find((a) => String(a.id) === String(selectedAcademy));
  const selectedBranchObj = branches.find((b) => String(b.id) === String(selectedBranch));

  return (
    <>
      {/* Search & Dynamic Academy/Branch Dropdown Filter Bar */}
      <section className="section" style={{ paddingBottom: "24px" }}>
        <div className="container">
          <div
            className="p-4 rounded-4 shadow-sm bg-white border border-light-subtle mb-4"
            data-reveal
            style={{
              boxShadow: "0 10px 30px -10px rgba(7, 30, 38, 0.08)",
            }}
          >
            <div className="row g-3 align-items-end">
              {/* Search input */}
              <div className="col-12 col-lg-4">
                <label className="form-label small text-muted fw-bold mb-1 d-flex align-items-center gap-1">
                  <Search size={13} className="text-secondary" /> Search Program
                </label>
                <div className="position-relative">
                  <Search
                    size={16}
                    className="position-absolute text-muted"
                    style={{ left: "14px", top: "50%", transform: "translateY(-50%)" }}
                  />
                  <input
                    type="text"
                    className="form-control form-control-sm rounded-pill ps-5 py-2 border shadow-none"
                    placeholder="Search by program, code, keywords..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ fontSize: "0.86rem", backgroundColor: "#f8fafc" }}
                  />
                </div>
              </div>

              {/* Academy Dropdown */}
              <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small text-muted fw-bold mb-1 d-flex align-items-center gap-1">
                  <Building2 size={13} className="text-secondary" /> Academy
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
                        {acad.academy_name} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Branch Dropdown (Dependent on Academy) */}
              <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small text-muted fw-bold mb-1 d-flex align-items-center gap-1">
                  <MapPin size={13} className="text-secondary" /> Branch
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
                    const brCount = allPrograms.filter(
                      (p) =>
                        String(p.branch_id) === String(br.id) &&
                        (selectedAcademy === "all" || String(p.academy_id) === String(br.academy_id))
                    ).length;
                    return (
                      <option key={br.id} value={br.id}>
                        {br.branch_name} {br.city ? `(${br.city})` : ""} {brCount > 0 ? `• ${brCount}` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Reset Action */}
              <div className="col-12 col-lg-2 d-flex align-items-center justify-content-end">
                <button
                  type="button"
                  className={`btn btn-sm rounded-pill w-100 py-2 fw-semibold d-inline-flex align-items-center justify-content-center gap-1.5 ${
                    hasActiveFilters ? "btn-outline-danger" : "btn-light text-muted border"
                  }`}
                  style={{ fontSize: "0.82rem" }}
                  disabled={!hasActiveFilters}
                  onClick={() => {
                    setSelectedAcademy("all");
                    setSelectedBranch("all");
                    setSearchQuery("");
                  }}
                >
                  <RotateCcw size={13} /> Reset Filters
                </button>
              </div>
            </div>

            {/* Active Filter Badges */}
            <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 pt-3 mt-3 border-top">
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <span className="small text-muted fw-semibold">
                  Showing <strong>{filteredPrograms.length}</strong> of {allPrograms.length} programs
                </span>
                {selectedAcademyObj && (
                  <span className="badge rounded-pill bg-dark text-white px-3 py-1.5 small fw-normal d-inline-flex align-items-center gap-1">
                    <Building2 size={12} /> {selectedAcademyObj.academy_name}
                  </span>
                )}
                {selectedBranchObj && (
                  <span className="badge rounded-pill bg-secondary text-white px-3 py-1.5 small fw-normal d-inline-flex align-items-center gap-1">
                    <MapPin size={12} /> {selectedBranchObj.branch_name}
                  </span>
                )}
                {searchQuery.trim() && (
                  <span className="badge rounded-pill bg-light text-dark border px-3 py-1.5 small fw-normal">
                    Query: &quot;{searchQuery}&quot;
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Program Cards Grid */}
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Loading programs...</span>
              </div>
              <p className="text-muted small mt-2">Loading academy programs...</p>
            </div>
          ) : filteredPrograms.length === 0 ? (
            <div className="card p-5 text-center border-0 rounded-4 shadow-sm bg-white my-4">
              <div
                className="rounded-circle bg-light d-inline-flex align-items-center justify-content-center mx-auto mb-3"
                style={{ width: "64px", height: "64px" }}
              >
                <Building2 size={28} className="text-muted" />
              </div>
              <h4 className="fw-bold text-dark mb-2">No Programs Found</h4>
              <p className="text-muted small mb-3">
                No coaching programs match your current academy, branch, or search criteria.
              </p>
              <button
                type="button"
                className="btn btn-sm btn-outline-dark rounded-pill px-4 mx-auto"
                onClick={() => {
                  setSelectedAcademy("all");
                  setSelectedBranch("all");
                  setSearchQuery("");
                }}
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid--4">
              {filteredPrograms.map((p, i) => {
                const features = parseFeatures(p.program_features);
                const programCode = p.program_code || `PRG-00${p.id}`;

                return (
                  <article
                    className="card program d-flex flex-column h-100"
                    data-reveal
                    style={{ "--d": i % 4 }}
                    key={p.id}
                  >
                    <div
                      className="media ratio-43 position-relative"
                      style={{ background: "var(--navy)", overflow: "hidden" }}
                    >
                      <span className="badge badge--navy">{programCode}</span>
                      <img
                        src={resolveProgramImage(p, i)}
                        alt={p.program_name}
                        loading="lazy"
                        width="600"
                        height="450"
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        onError={(e) => {
                          e.currentTarget.src = "/images/website/program-high-performance.jpg";
                        }}
                      />
                    </div>

                    <div className="program__body d-flex flex-column flex-grow-1 p-3">
                      {/* Academy Badge */}
                      <div className="mb-2">
                        <span
                          className="badge bg-danger-subtle text-danger px-2.5 py-1 rounded-pill small fw-bold d-inline-flex align-items-center gap-1"
                          style={{ fontSize: "0.72rem" }}
                        >
                          <Building2 size={11} /> {p.academy_name || "Cricket Academy"}
                        </span>
                        {p.branch_name && (
                          <span
                            className="badge bg-light text-muted border px-2 py-1 rounded-pill small ms-1"
                            style={{ fontSize: "0.72rem" }}
                          >
                            <MapPin size={10} className="me-0.5" />
                            {p.branch_name}
                          </span>
                        )}
                      </div>

                      <h3 style={{ fontSize: "1.15rem", lineHeight: 1.3 }} className="mb-2">
                        {p.program_name}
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
                        {p.description ||
                          "Structured cricket program focusing on technique, endurance, and competitive match exposure."}
                      </p>

                      {/* Feature Bullet Points */}
                      {features.length > 0 && (
                        <ul className="list-unstyled mb-3 small text-muted border-top pt-2">
                          {features.map((feat, fIdx) => (
                            <li
                              key={fIdx}
                              className="d-flex align-items-start gap-1.5 mb-1"
                              style={{ fontSize: "0.78rem" }}
                            >
                              <Check
                                size={14}
                                className="text-success flex-shrink-0"
                                style={{ marginTop: "2px" }}
                              />
                              <span className="text-truncate">{feat}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Fee Breakdown */}
                      <div className="d-flex justifyContent border-top pt-3 mt-auto d-flex align-items-baseline justify-content-between mb-1">
                        <div className="d-flex flex-column gap-0">
                          <span className="price" style={{ fontSize: "1.25rem", color: "var(--red)" }}>
                            {formatINR(p.program_fee)} <small>/ mo</small>
                          </span>
                          {Number(p.registration_fee) > 0 && (
                            <span className="text-muted small" style={{ fontSize: "0.74rem" }}>
                              Reg: {formatINR(p.registration_fee)}
                            </span>
                          )}
                          {Number(p.kit_fee) > 0 && (
                          <div
                            className="small text-muted mb-2 d-flex justify-content-between"
                            style={{ fontSize: "0.75rem" }}
                          >
                            <span>Kit Fee:</span>
                            <span className="fw-medium text-dark">{formatINR(p.kit_fee)}</span>
                          </div>
                        )}
                        </div>
                        <div className="d-flex flex-column gap-0">
                          <Link
                            className="link-arrow small fw-bold"
                            href={`/book-free-trial?program=${p.id}&academy=${p.academy_id}`}
                          >
                            Book Free Trial →
                          </Link>
                          <Link
                            className="btn btn-sm btn-outline-secondary rounded-pill px-2.5 py-0.5"
                            style={{ fontSize: "0.75rem" }}
                            href="/admissions"
                          >
                            Admissions
                          </Link>
                        </div>
                      </div>
                      
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Program Comparison Table (Live Filtered Data) */}
      <section className="section section--cream">
        <div className="container">
          <div className="section-head" data-reveal>
            <span className="eyebrow">Program Comparison</span>
            <h2 className="title">
              CHOOSE THE RIGHT <em>TRAINING PATHWAY</em>
            </h2>
            <p className="lead text-muted" style={{ maxWidth: "680px", margin: "0 auto" }}>
              Compare fees, academy branches, and features across active coaching programs.
            </p>
          </div>

          <div className="table-wrap" data-reveal>
            <table>
              <thead>
                <tr>
                  <th>Program Name</th>
                  <th>Academy</th>
                  <th>Branch</th>
                  <th>Program Fee</th>
                  <th>Registration Fee</th>
                  <th>Daily / Kit Fee</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredPrograms.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4 text-muted">
                      No matching coaching programs found. Try clearing your filters.
                    </td>
                  </tr>
                ) : (
                  filteredPrograms.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.program_name}</strong>
                        {p.program_code && (
                          <span className="d-block text-muted small font-monospace">
                            {p.program_code}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="badge bg-light text-dark border">
                          {p.academy_name || "Academy"}
                        </span>
                      </td>
                      <td>{p.branch_name || "All Campuses"}</td>
                      <td className="fw-bold" style={{ color: "var(--red)" }}>
                        {formatINR(p.program_fee)} <small className="text-muted">/ mo</small>
                      </td>
                      <td>
                        {Number(p.registration_fee) > 0 ? formatINR(p.registration_fee) : "Free"}
                      </td>
                      <td>
                        {Number(p.kit_fee) > 0 ? `Kit: ${formatINR(p.kit_fee)}` : "—"}
                      </td>
                      <td>
                        <Link
                          className="btn btn-sm btn-outline-danger py-1 px-3 rounded-pill fw-semibold"
                          style={{ fontSize: "0.78rem" }}
                          href={`/book-free-trial?program=${p.id}&academy=${p.academy_id}`}
                        >
                          Book Trial
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="center" style={{ marginTop: "36px" }} data-reveal>
            <Link className="btn btn--red" href="/contact">
              Talk to Our Head Coach →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
