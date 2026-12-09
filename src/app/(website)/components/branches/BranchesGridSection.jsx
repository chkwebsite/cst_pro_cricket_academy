"use client";

import Link from "next/link";
import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import {
  Building2,
  MapPin,
  Search,
  Filter,
  RotateCcw,
  Phone,
  Mail,
  Clock,
  Compass,
  Check,
} from "lucide-react";

const BRANCH_IMAGES = [
  "/images/website/scene-night.svg",
  "/images/website/scene-batting.svg",
  "/images/website/scene-bowling.svg",
  "/images/website/scene-hostel.svg",
];

function getBranchMetadata(b, idx) {
  const name = (b.branch_name || b.name || "").toLowerCase();
  const code = (b.branch_code || b.branchCode || "").toLowerCase();

  // 1. CST Pro Cricket Academy (Main Campus)
  if (
    name.includes("cst") ||
    (name.includes("main") && !name.includes("mantra")) ||
    code.includes("ggn-br-000001")
  ) {
    return {
      badge: "Main Campus",
      image: "/images/website/scene-night.svg",
      facilities: [
        "Turf & Cement Nets",
        "BOLA Bowling Machine",
        "800-Lux Floodlights",
        "Hostel & Cafeteria",
        "Gym & Physio",
      ],
      sortPriority: 1,
    };
  }

  // 2. Dhananjay Cricket Academy (Training Campus)
  if (name.includes("dhananjay") || code.includes("ggn-br-000002")) {
    return {
      badge: "Training Campus",
      image: "/images/website/scene-batting.svg",
      facilities: [
        "Cement Practice Nets",
        "Turf Wicket",
        "Bowling Machine",
        "Dedicated Dugouts",
        "Safe Parking",
      ],
      sortPriority: 2,
    };
  }

  // 3. Sports Mantra (Match Ground / Cricket Complex)
  if (
    name.includes("sports mantra") ||
    name.includes("mantra") ||
    code.includes("sm-br")
  ) {
    return {
      badge: "Match Ground",
      image: "/images/website/scene-bowling.svg",
      facilities: [
        "Full Match Ground",
        "Curated Turf Pitch",
        "Player Pavilion",
        "Digital Scoreboard",
        "Night Floodlights",
      ],
      sortPriority: 3,
    };
  }

  // Default fallback for any other branch
  const defaultFacilitiesList = [
    [
      "Turf & Cement Nets",
      "BOLA Bowling Machine",
      "800-Lux Floodlights",
      "Hostel & Cafeteria",
      "Gym & Physio",
    ],
    [
      "Cement Practice Nets",
      "Turf Wicket",
      "Bowling Machine",
      "Dedicated Dugouts",
      "Safe Parking",
    ],
    [
      "Full Match Ground",
      "Curated Turf Pitch",
      "Player Pavilion",
      "Digital Scoreboard",
      "Night Floodlights",
    ],
  ];

  return {
    badge: b.city ? b.city : b.state ? b.state : "Branch",
    image: BRANCH_IMAGES[idx % BRANCH_IMAGES.length],
    facilities: defaultFacilitiesList[idx % defaultFacilitiesList.length],
    sortPriority: 10 + idx,
  };
}

const FALLBACK_BRANCHES = [
  {
    id: "branch-1",
    rawId: 1,
    academy_id: 1,
    academy_name: "CST Pro Cricket Academy",
    branchCode: "GGN-Br-000001",
    badge: "Main Campus",
    image: "/images/website/scene-night.svg",
    name: "CST Pro Cricket Academy (Main)",
    address: "Maruti Kunj, Gurugram, Haryana - 122002",
    city: "Gurugram",
    phone: "+91 8285831503",
    email: "chandankeshri100@gmail.com",
    hours: "Mon–Sat · 6:00 AM – 7:30 PM",
    facilities: [
      "Turf & Cement Nets",
      "BOLA Bowling Machine",
      "800-Lux Floodlights",
      "Hostel & Cafeteria",
      "Gym & Physio",
    ],
    directionsUrl: "https://www.google.com/maps/search/?api=1&query=Maruti+Kunj+Gurugram",
    sortPriority: 1,
  },
  {
    id: "branch-2",
    rawId: 2,
    academy_id: 1,
    academy_name: "CST Pro Cricket Academy",
    branchCode: "GGN-Br-000002",
    badge: "Training Campus",
    image: "/images/website/scene-batting.svg",
    name: "Dhananjay Cricket Academy",
    address: "Prem Kunj, Maruti Kunj, Gurugram, Haryana - 122002",
    city: "Gurugram",
    phone: "+91 9971109868",
    email: "deepak@gmail.com",
    hours: "Mon–Sat · 6:30 AM – 7:00 PM",
    facilities: [
      "Cement Practice Nets",
      "Turf Wicket",
      "Bowling Machine",
      "Dedicated Dugouts",
      "Safe Parking",
    ],
    directionsUrl: "https://www.google.com/maps/search/?api=1&query=Prem+Kunj+Maruti+Kunj+Gurugram",
    sortPriority: 2,
  },
  {
    id: "branch-3",
    rawId: 3,
    academy_id: 2,
    academy_name: "Sports Mantra Cricket Academy",
    branchCode: "SM-BR-000001",
    badge: "Match Ground",
    image: "/images/website/scene-bowling.svg",
    name: "Sports Mantra Cricket Complex",
    address: "Kadirpur, Gurugram, Haryana - 122002",
    city: "Gurugram",
    phone: "+91 9966552218",
    email: "sportsmantra@gmail.com",
    hours: "All Days · 6:00 AM – 8:00 PM",
    facilities: [
      "Full Match Ground",
      "Curated Turf Pitch",
      "Player Pavilion",
      "Digital Scoreboard",
      "Night Floodlights",
    ],
    directionsUrl: "https://www.google.com/maps/search/?api=1&query=Kadirpur+Gurugram",
    sortPriority: 3,
  },
];

export default function BranchesGridSection({
  tag = "Training Centers",
  title = "Our Cricket Academy Branches",
  subtitle = "State-of-the-art turf wickets, computerized bowling machines, and certified coaching available across all our branch locations.",
}) {
  const searchParams = useSearchParams();
  const initialAcademy = searchParams.get("academy_id") || "all";
  const initialBranch = searchParams.get("branch_id") || "all";

  const [branches, setBranches] = useState([]);
  const [academies, setAcademies] = useState([]);
  const [selectedAcademy, setSelectedAcademy] = useState(initialAcademy);
  const [selectedBranch, setSelectedBranch] = useState(initialBranch);
  const [searchFilter, setSearchFilter] = useState("");
  const [selectedCity, setSelectedCity] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function fetchData() {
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
          if (
            isMounted &&
            json.success &&
            Array.isArray(json.data) &&
            json.data.length > 0
          ) {
            const list = json.data.map((b, idx) => {
              const fullAddress = [b.address, b.city, b.state, b.pin_code]
                .filter(Boolean)
                .join(", ");

              let directionsUrl = "";
              if (b.directions && typeof b.directions === "string" && b.directions.trim()) {
                const d = b.directions.trim();
                if (d.startsWith("http://") || d.startsWith("https://")) {
                  directionsUrl = d;
                } else {
                  directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    d
                  )}`;
                }
              } else {
                directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  fullAddress || b.branch_name
                )}`;
              }

              const meta = getBranchMetadata(b, idx);
              const rawApiImage = b.branch_image || b.image;
              const apiImage =
                rawApiImage && typeof rawApiImage === "string" && rawApiImage.trim()
                  ? normalizeUploadUrl(rawApiImage, "branches")
                  : "";

              return {
                id: `branch-${b.id}`,
                rawId: b.id,
                academy_id: b.academy_id || (idx % 2 === 0 ? 1 : 2),
                academy_name: b.academy_name || "CST Pro Cricket Academy",
                branchCode: b.branch_code,
                badge: meta.badge,
                image: apiImage || meta.image,
                fallbackImage: meta.image,
                name: b.branch_name,
                address: fullAddress || "Maruti Kunj, Gurugram",
                city: b.city || "Gurugram",
                phone: b.phone || "+91 8285831503",
                email: b.email || "info@cstcricket.com",
                hours: "Mon–Sat · 6:00 AM – 7:30 PM",
                facilities: meta.facilities,
                directionsUrl,
                sortPriority: meta.sortPriority,
              };
            });

            // Sort priority
            list.sort((a, b) => a.sortPriority - b.sortPriority);
            setBranches(list);
          } else if (isMounted) {
            setBranches(FALLBACK_BRANCHES);
          }
        } else if (isMounted) {
          setBranches(FALLBACK_BRANCHES);
        }
      } catch (err) {
        if (isMounted) setBranches(FALLBACK_BRANCHES);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Merge unique academies
  const allAcademyOptions = useMemo(() => {
    const map = new Map();
    academies.forEach((a) => {
      if (a && a.id) {
        map.set(String(a.id), { id: a.id, name: a.academy_name || a.name });
      }
    });
    branches.forEach((b) => {
      if (b.academy_id && !map.has(String(b.academy_id))) {
        map.set(String(b.academy_id), { id: b.academy_id, name: b.academy_name || "Cricket Academy" });
      }
    });
    return Array.from(map.values());
  }, [academies, branches]);

  // Filter available branches based on selected academy
  const availableBranches = useMemo(() => {
    if (selectedAcademy === "all") return branches;
    return branches.filter((b) => String(b.academy_id) === String(selectedAcademy));
  }, [branches, selectedAcademy]);

  // Filtered branches by Academy, Branch, Search & City
  const filteredBranches = useMemo(() => {
    return branches.filter((b) => {
      const matchAcademy =
        selectedAcademy === "all" || String(b.academy_id) === String(selectedAcademy);

      const matchBranch =
        selectedBranch === "all" ||
        String(b.rawId) === String(selectedBranch) ||
        String(b.id) === String(selectedBranch) ||
        String(b.id) === `branch-${selectedBranch}`;

      const q = searchFilter.trim().toLowerCase();
      const matchSearch =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q) ||
        (b.branchCode && b.branchCode.toLowerCase().includes(q)) ||
        (b.academy_name && b.academy_name.toLowerCase().includes(q));

      const matchCity =
        selectedCity === "all" ||
        b.city.toLowerCase() === selectedCity.toLowerCase() ||
        b.address.toLowerCase().includes(selectedCity.toLowerCase());

      return matchAcademy && matchBranch && matchSearch && matchCity;
    });
  }, [branches, selectedAcademy, selectedBranch, searchFilter, selectedCity]);

  const hasActiveFilters =
    selectedAcademy !== "all" ||
    selectedBranch !== "all" ||
    searchFilter.trim() !== "" ||
    selectedCity !== "all";

  const selectedAcademyObj = allAcademyOptions.find(
    (a) => String(a.id) === String(selectedAcademy)
  );
  const selectedBranchObj = branches.find(
    (b) =>
      String(b.rawId) === String(selectedBranch) ||
      String(b.id) === String(selectedBranch) ||
      String(b.id) === `branch-${selectedBranch}`
  );

  return (
    <section className="bg-cream py-5">
      <div className="container py-3">
        {/* Section Header */}
        <div className="text-center mb-5 reveal visible">
          <span className="section-tag">{tag}</span>
          <h2 className="section-title">{title}</h2>
          <div className="divider"></div>
          {subtitle && <p className="text-secondary max-w-700 mx-auto">{subtitle}</p>}
        </div>

        {/* Filter & Search Bar with Academy & Branch Dropdowns */}
        <div
          className="bg-white rounded-4 p-3 p-md-4 mb-4 shadow-sm border border-light-subtle reveal visible"
          style={{ boxShadow: "0 10px 30px -10px rgba(7, 30, 38, 0.08)" }}
        >
          <div className="row g-3 align-items-end">
            {/* Search Input */}
            <div className="col-12 col-lg-4">
              <label className="form-label small text-muted fw-bold mb-1 d-flex align-items-center gap-1">
                <Search size={13} className="text-secondary" /> Search Branches
              </label>
              <div className="position-relative">
                <Search
                  size={15}
                  className="position-absolute text-muted"
                  style={{ left: "14px", top: "50%", transform: "translateY(-50%)" }}
                />
                <input
                  type="text"
                  className="form-control form-control-sm rounded-pill ps-5 py-2 border shadow-none"
                  placeholder="Search by name, location, code..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  style={{ fontSize: "0.86rem", backgroundColor: "#f8fafc" }}
                />
              </div>
            </div>

            {/* Academy Dropdown */}
            <div className="col-12 col-sm-6 col-lg-3">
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
                <option value="all">All Academies ({branches.length} Branches)</option>
                {allAcademyOptions.map((acad) => {
                  const count = branches.filter(
                    (b) => String(b.academy_id) === String(acad.id)
                  ).length;
                  return (
                    <option key={acad.id} value={acad.id}>
                      {acad.name} ({count})
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Branch Dropdown (Dependent on Academy) */}
            <div className="col-12 col-sm-6 col-lg-3">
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
                    {br.name} {br.city ? `(${br.city})` : ""}
                  </option>
                ))}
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
                  setSearchFilter("");
                  setSelectedCity("all");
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
                Showing <strong>{filteredBranches.length}</strong> of {branches.length} branches
              </span>
              {selectedAcademyObj && (
                <span className="badge rounded-pill bg-dark text-white px-3 py-1.5 small fw-normal d-inline-flex align-items-center gap-1">
                  <Building2 size={12} /> {selectedAcademyObj.name}
                </span>
              )}
              {selectedBranchObj && (
                <span className="badge rounded-pill bg-secondary text-white px-3 py-1.5 small fw-normal d-inline-flex align-items-center gap-1">
                  <MapPin size={12} /> {selectedBranchObj.name}
                </span>
              )}
              {searchFilter.trim() && (
                <span className="badge rounded-pill bg-light text-dark border px-3 py-1.5 small fw-normal">
                  Query: &quot;{searchFilter}&quot;
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="row g-4 justify-content-center">
            {[1, 2, 3].map((n) => (
              <div className="col-md-6 col-lg-4" key={`branch-skel-${n}`}>
                <div className="card-x branch-card d-flex flex-column h-100 placeholder-glow overflow-hidden shadow-sm border-0 bg-white rounded-4">
                  <div
                    className="placeholder w-100 bg-secondary opacity-25"
                    style={{ height: "200px", display: "block" }}
                  ></div>
                  <div className="p-4 d-flex flex-column flex-grow-1 justify-content-between">
                    <div>
                      <span
                        className="placeholder col-8 bg-secondary opacity-25 rounded mb-3 d-block"
                        style={{ height: "22px" }}
                      ></span>
                      <span className="placeholder col-11 bg-secondary opacity-25 rounded mb-2 d-block"></span>
                      <span className="placeholder col-9 bg-secondary opacity-25 rounded mb-2 d-block"></span>
                      <span className="placeholder col-6 bg-secondary opacity-25 rounded mb-4 d-block"></span>
                    </div>
                    <div className="d-flex gap-2 pt-3 border-top">
                      <span
                        className="placeholder col-6 bg-secondary opacity-25 rounded-pill d-block"
                        style={{ height: "38px" }}
                      ></span>
                      <span
                        className="placeholder col-6 bg-secondary opacity-25 rounded-pill d-block"
                        style={{ height: "38px" }}
                      ></span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredBranches.length === 0 ? (
          <div className="text-center py-5 text-muted bg-white rounded-4 border p-4 shadow-sm my-3">
            <MapPin size={42} className="text-secondary opacity-50 mb-3 mx-auto d-block" />
            <h5 className="fw-semibold text-dark">No Branches Found Matching Your Search</h5>
            <p className="small text-secondary mb-3">
              No campus branches match the selected academy or branch filter. Try clearing filters or selecting another option.
            </p>
            <button
              type="button"
              className="btn btn-outline-danger btn-sm rounded-pill px-4 me-2"
              onClick={() => {
                setSelectedAcademy("all");
                setSelectedBranch("all");
                setSearchFilter("");
                setSelectedCity("all");
              }}
            >
              Reset Filters
            </button>
            <Link href="/contact" className="btn btn-navy btn-sm rounded-pill px-4">
              Contact Us
            </Link>
          </div>
        ) : (
          <div className="row g-4 justify-content-center">
            {filteredBranches.map((b, idx) => (
              <div className="col-12 col-md-6 col-lg-4 reveal visible" key={b.id || idx}>
                <article
                  id={b.id}
                  className="card-x branch-card d-flex flex-column h-100 shadow-sm border bg-white rounded-4 overflow-hidden"
                  style={{
                    transition: "transform 0.3s ease, box-shadow 0.3s ease",
                  }}
                >
                  {/* Branch Artwork / Image */}
                  <div className="branch-img position-relative overflow-hidden" style={{ height: "200px" }}>
                    <img
                      src={b.image}
                      alt={`${b.name} facility`}
                      className="w-100 h-100 object-fit-cover"
                      loading="lazy"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = b.fallbackImage || BRANCH_IMAGES[0];
                      }}
                    />
                    <span className="branch-badge">
                      <MapPin size={12} className="me-1" />
                      {b.badge}
                    </span>
                    {b.branchCode && (
                      <span className="badge bg-navy text-lime position-absolute top-0 end-0 m-2 px-2.5 py-1 rounded-pill small fw-semibold shadow-sm">
                        {b.branchCode}
                      </span>
                    )}
                  </div>

                  <div className="p-4 d-flex flex-column flex-grow-1 justify-content-between">
                    <div>
                      {/* Academy Association Badge */}
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <span className="badge rounded-pill bg-light text-dark border px-2.5 py-1 small fw-semibold d-inline-flex align-items-center gap-1">
                          <Building2 size={11} className="text-danger" />
                          {b.academy_name}
                        </span>
                        <span className="small text-success fw-bold d-inline-flex align-items-center gap-1">
                          <span
                            style={{
                              width: "6px",
                              height: "6px",
                              borderRadius: "50%",
                              background: "#10b981",
                              display: "inline-block",
                            }}
                          />
                          OPEN
                        </span>
                      </div>

                      <h4 className="h5 fw-bold mb-2 text-dark">{b.name}</h4>

                      {/* Facilities Badges */}
                      {b.facilities && b.facilities.length > 0 && (
                        <div className="d-flex flex-wrap gap-1 mb-3">
                          {b.facilities.map((fac, fIdx) => (
                            <span
                              key={fIdx}
                              className="facility-pill badge bg-light text-dark border"
                              style={{
                                fontSize: "0.72rem",
                                fontWeight: 600,
                                backgroundColor: "#f8fafc",
                                borderColor: "#e2e8f0",
                              }}
                            >
                              <Check size={10} className="text-success me-1 d-inline" />
                              <span>{fac}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      <ul className="branch-meta list-unstyled mb-0 small">
                        <li className="d-flex align-items-start gap-2 mb-2">
                          <MapPin size={14} className="text-danger flex-shrink-0 mt-1" />
                          <span className="text-secondary">{b.address}</span>
                        </li>
                        <li className="d-flex align-items-center gap-2 mb-2">
                          <Phone size={14} className="text-danger flex-shrink-0" />
                          <a href={`tel:${b.phone}`} className="fw-semibold text-dark text-decoration-none">
                            {b.phone}
                          </a>
                        </li>
                        {b.email && (
                          <li className="d-flex align-items-center gap-2 mb-2">
                            <Mail size={14} className="text-danger flex-shrink-0" />
                            <a href={`mailto:${b.email}`} className="text-secondary text-truncate text-decoration-none">
                              {b.email}
                            </a>
                          </li>
                        )}
                        <li className="d-flex align-items-center gap-2 mb-1">
                          <Clock size={14} className="text-danger flex-shrink-0" />
                          <span className="text-secondary">{b.hours}</span>
                        </li>
                      </ul>
                    </div>

                    {/* Action Buttons */}
                    <div className="pt-3 border-top mt-3">
                      <div className="d-flex gap-2 mb-2">
                        <a
                          href={`tel:${b.phone}`}
                          className="btn btn-navy btn-sm flex-fill rounded-pill fw-semibold py-1.5 d-inline-flex align-items-center justify-content-center gap-1"
                        >
                          <Phone size={13} /> Call Now
                        </a>
                        <a
                          href={b.directionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline-navy btn-sm flex-fill rounded-pill fw-semibold py-1.5 d-inline-flex align-items-center justify-content-center gap-1"
                        >
                          <Compass size={13} /> Directions
                        </a>
                      </div>
                      <Link
                        href={`/contact?branch=${encodeURIComponent(b.name)}`}
                        className="btn btn-outline-danger btn-sm w-100 rounded-pill fw-semibold py-1.5 d-inline-flex align-items-center justify-content-center gap-1"
                      >
                        Book Free Trial at This Branch
                      </Link>
                    </div>
                  </div>
                </article>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
