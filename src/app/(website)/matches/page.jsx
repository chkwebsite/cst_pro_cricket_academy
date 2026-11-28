"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PageHeader from "../components/layout/PageHeader";
import CtaSection from "../components/home/CtaSection";
import MatchScoreboardModal from "../components/matches/MatchScoreboardModal";
import {
  Calendar,
  Clock,
  MapPin,
  Trophy,
  Building2,
  ArrowRight,
  Radio,
  Sparkles,
  Search,
  Filter,
  RotateCcw,
} from "lucide-react";

const TOURNAMENTS = [
  { name: "CST Champions Trophy", format: "T20 · League + Knockout", dates: "Apr 10 – Apr 25", status: "Entries Open", statusStyle: "tag" },
  { name: "Junior Cricket League (U-14)", format: "40 Overs", dates: "May 5 – May 20", status: "Upcoming", statusStyle: "tag" },
  { name: "Gurugram Corporate Cup", format: "T20 Floodlight", dates: "Ongoing (Weekends)", status: "Active", statusStyle: "tag", customTagStyle: { background: "#FDE6EA", color: "var(--red)" } },
  { name: "Inter-Academy Summer Cup", format: "50 Overs State Level", dates: "June 2 – June 18", status: "Registration Soon", statusStyle: "tag" },
];

const FALLBACK_MATCHES = [
  {
    id: 1,
    academy_id: 1,
    branch_id: 1,
    academy_name: "CST Premier Academy",
    branch_name: "Main Campus",
    status: "LIVE",
    type: "live",
    match_type: "T20 Championship",
    team_a: "CST Warriors",
    team_a_name: "CST Warriors",
    team_a_code: "CW",
    team_a_score: "186/4",
    team_a_overs: "(17.2 ov)",
    team_b: "Apex Titans",
    team_b_name: "Apex Titans",
    team_b_code: "AT",
    team_b_score: "142/8",
    team_b_overs: "(16.0 ov)",
    ground_name: "Main Ground · Pitch 1",
    venue: "Main Ground · Pitch 1",
    match_date: new Date().toISOString().slice(0, 10),
    match_time: "09:30:00",
    remarks: "Target: 187 runs · Live 2nd Innings",
    toss_winner_team_name: "CST Warriors",
    toss_decision: "Bat",
  },
  {
    id: 2,
    academy_id: 1,
    branch_id: 2,
    academy_name: "CST Premier Academy",
    branch_name: "Dhananjay Campus",
    status: "UPCOMING",
    type: "up",
    match_type: "Weekend League",
    team_a: "CST XI",
    team_a_name: "CST XI",
    team_a_code: "CXI",
    team_b: "Gurugram Lions",
    team_b_name: "Gurugram Lions",
    team_b_code: "GL",
    ground_name: "Turf Oval 1",
    venue: "Turf Oval 1 · This Saturday, 8:30 AM",
    match_date: "2026-12-05",
    match_time: "08:30:00",
    remarks: "Round 4 League Fixture",
  },
  {
    id: 3,
    academy_id: 2,
    branch_id: 3,
    academy_name: "Sports Mantra Cricket Academy",
    branch_name: "Match Arena",
    status: "RECENT RESULT",
    type: "recent",
    match_type: "Inter-Academy Cup",
    team_a: "SM-ACA-U-12",
    team_a_name: "SM-ACA-U-12",
    team_a_code: "SM",
    team_a_score: "213/5",
    team_a_overs: "(20.0 ov)",
    team_b: "Gurugram Warriors U-12",
    team_b_name: "Gurugram Warriors U-12",
    team_b_code: "GW",
    team_b_score: "205/10",
    team_b_overs: "(19.5 ov)",
    result: "SM-ACA-U-12 won by 8 runs",
    remarks: "SM-ACA-U-12 won by 8 runs",
    ground_name: "Sport Mantra main campus",
    venue: "Sport Mantra main campus",
    match_date: "2026-11-25",
    match_time: "12:15:00",
  },
];

const TEAM_GRADIENTS = [
  "linear-gradient(135deg, #071E26 0%, #063D43 100%)",
  "linear-gradient(135deg, #DC2626 0%, #EA580C 100%)",
  "linear-gradient(135deg, #00A88F 0%, #0369A1 100%)",
  "linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)",
  "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
  "linear-gradient(135deg, #059669 0%, #047857 100%)",
];

function getTeamGradient(name) {
  if (!name) return TEAM_GRADIENTS[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash) % TEAM_GRADIENTS.length;
  return TEAM_GRADIENTS[idx];
}

// Smart, authentic team initials derived from the team's real name (never generic "TEA")
function getTeamInitials(name) {
  if (!name || typeof name !== "string") return "🏏";
  const trimmed = name.trim();

  // Check for common leading codes like SM-, HR-, BR-, CST-
  const codeMatch = trimmed.match(/^([A-Za-z]{2,4})[-_\s]/);
  if (codeMatch && codeMatch[1]) {
    return codeMatch[1].toUpperCase();
  }

  // Strip noise words like U-12, U-14, XI, Team, etc.
  const cleaned = trimmed
    .replace(/\b(u-?\d+|\d+|xi|colts|team)\b/gi, "")
    .replace(/[^a-zA-Z\s]/g, " ")
    .trim();

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    const raw = trimmed.replace(/[^a-zA-Z0-9]/g, "").trim();
    return raw.slice(0, 2).toUpperCase() || "🏏";
  }
  if (words[0].length === 2 && words[0] === words[0].toUpperCase()) {
    return words[0];
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

function formatMatchDate(dateStr) {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr).slice(0, 10);
    return d.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(dateStr).slice(0, 10);
  }
}

function formatCapsuleDate(dateStr) {
  if (!dateStr) return "TBD";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr).slice(5, 10);
    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    }).toUpperCase();
  } catch {
    return String(dateStr).slice(5, 10);
  }
}

function formatMatchTime(timeStr) {
  if (!timeStr) return "";
  const parts = String(timeStr).split(":");
  if (parts.length >= 2) {
    let hours = parseInt(parts[0], 10);
    const mins = parts[1];
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${hours}:${mins} ${ampm}`;
  }
  return timeStr;
}

function isTodayDate(dateStr) {
  if (!dateStr) return false;
  const d = String(dateStr).slice(0, 10);
  let todayIST = "";
  try {
    todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  } catch {
    todayIST = "";
  }
  const todayLocal = new Date().toLocaleDateString("en-CA");
  return d === todayIST || d === todayLocal;
}

function MatchesContent() {
  const searchParams = useSearchParams();
  const initialAcademy = searchParams.get("academy_id") || "all";
  const initialBranch = searchParams.get("branch_id") || "all";

  const [matches, setMatches] = useState(FALLBACK_MATCHES);
  const [academies, setAcademies] = useState([]);
  const [branches, setBranches] = useState([]);
  const [selectedAcademy, setSelectedAcademy] = useState(initialAcademy);
  const [selectedBranch, setSelectedBranch] = useState(initialBranch);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState("ALL");
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function fetchData() {
      try {
        const [matchRes, acadRes, branchRes] = await Promise.all([
          fetch("/api/matches?exclude_status=Cancelled&scope=all").catch(() => null),
          fetch("/api/academies?scope=all").catch(() => null),
          fetch("/api/branch?scope=all&status=1").catch(() => null),
        ]);

        if (matchRes && matchRes.ok) {
          const json = await matchRes.json();
          if (isMounted && json.success && Array.isArray(json.data)) {
            const activeMatches = json.data.filter((m) => {
              const rawStatus = (m.status || "").trim().toLowerCase();
              return rawStatus !== "cancelled" && rawStatus !== "canceled";
            });

            if (activeMatches.length > 0) {
              const mapped = activeMatches.map((m) => {
                const rawStatus = (m.status || "").trim().toLowerCase();
                const isToday = isTodayDate(m.match_date);

                const isLive =
                  rawStatus === "live" ||
                  rawStatus === "in progress" ||
                  (isToday && rawStatus !== "completed" && rawStatus !== "scheduled");

                const isCompleted = rawStatus === "completed";

                // Extract score and overs cleanly
                let teamAScore = m.team_a_score || "";
                let teamAOvers = "";
                if (teamAScore.includes("(")) {
                  const parts = teamAScore.split("(");
                  teamAScore = parts[0].trim();
                  teamAOvers = `(${parts[1]}`;
                }

                let teamBScore = m.team_b_score || "";
                let teamBOvers = "";
                if (teamBScore.includes("(")) {
                  const parts = teamBScore.split("(");
                  teamBScore = parts[0].trim();
                  teamBOvers = `(${parts[1]}`;
                }

                return {
                  id: m.id,
                  academy_id: m.academy_id || 1,
                  academy_name: m.academy_name || "CST Cricket Academy",
                  branch_id: m.branch_id,
                  branch_name: m.branch_name,
                  tournament_name: m.tournament_name,
                  match_type: m.match_type || "Match",
                  status: isLive ? "LIVE" : isCompleted ? "RECENT RESULT" : "UPCOMING",
                  type: isLive ? "live" : isCompleted ? "recent" : "up",
                  team_a: m.team_a_name || "Team A",
                  team_a_name: m.team_a_name || "Team A",
                  team_a_code: m.team_a_code,
                  team_a_score: teamAScore,
                  team_a_overs: teamAOvers,
                  team_b: m.team_b_name || "Team B",
                  team_b_name: m.team_b_name || "Team B",
                  team_b_code: m.team_b_code,
                  team_b_score: teamBScore,
                  team_b_overs: teamBOvers,
                  result: m.result_note || m.remarks || (isCompleted ? "Match Completed" : ""),
                  remarks: m.remarks,
                  ground_name: m.ground_name || "Academy Ground",
                  venue: `${m.ground_name || "Academy Ground"} · ${m.match_date ? formatMatchDate(m.match_date) : "Upcoming"}`,
                  match_date: m.match_date,
                  match_time: m.match_time,
                  toss_winner_team_name: m.toss_winner_team_name,
                  toss_decision: m.toss_decision,
                  isLive,
                  isCompleted,
                };
              });
              setMatches(mapped);
            }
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
      } catch (e) {
        // Fallback in place
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Merge academies from both database and match fixtures
  const allAcademyOptions = useMemo(() => {
    const map = new Map();
    academies.forEach((a) => {
      if (a && a.id) map.set(String(a.id), { id: a.id, name: a.academy_name });
    });
    matches.forEach((m) => {
      if (m.academy_id && !map.has(String(m.academy_id))) {
        map.set(String(m.academy_id), { id: m.academy_id, name: m.academy_name });
      }
    });
    return Array.from(map.values());
  }, [academies, matches]);

  // Filter available branches based on selected academy
  const availableBranches = useMemo(() => {
    if (selectedAcademy === "all") return branches;
    return branches.filter((b) => String(b.academy_id) === String(selectedAcademy));
  }, [branches, selectedAcademy]);

  // Filter matches by Academy, Branch, Tab status, and Search query
  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      const matchAcademy =
        selectedAcademy === "all" || String(m.academy_id) === String(selectedAcademy);

      const matchBranch =
        selectedBranch === "all" ||
        String(m.branch_id) === String(selectedBranch) ||
        !m.branch_id;

      const matchTab =
        filterTab === "ALL" ||
        (filterTab === "LIVE" && m.type === "live") ||
        (filterTab === "UPCOMING" && m.type === "up") ||
        (filterTab === "RESULTS" && m.type === "recent");

      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        (m.team_a && m.team_a.toLowerCase().includes(q)) ||
        (m.team_b && m.team_b.toLowerCase().includes(q)) ||
        (m.academy_name && m.academy_name.toLowerCase().includes(q)) ||
        (m.branch_name && m.branch_name.toLowerCase().includes(q)) ||
        (m.ground_name && m.ground_name.toLowerCase().includes(q)) ||
        (m.tournament_name && m.tournament_name.toLowerCase().includes(q));

      return matchAcademy && matchBranch && matchTab && matchSearch;
    });
  }, [matches, selectedAcademy, selectedBranch, filterTab, searchQuery]);

  // Counts tailored to currently selected academy & branch
  const counts = useMemo(() => {
    const scoped = matches.filter((m) => {
      const matchAcademy =
        selectedAcademy === "all" || String(m.academy_id) === String(selectedAcademy);
      const matchBranch =
        selectedBranch === "all" ||
        String(m.branch_id) === String(selectedBranch) ||
        !m.branch_id;
      return matchAcademy && matchBranch;
    });

    return {
      all: scoped.length,
      live: scoped.filter((m) => m.type === "live").length,
      upcoming: scoped.filter((m) => m.type === "up").length,
      results: scoped.filter((m) => m.type === "recent").length,
    };
  }, [matches, selectedAcademy, selectedBranch]);

  const hasActiveFilters =
    selectedAcademy !== "all" || selectedBranch !== "all" || searchQuery.trim() !== "";

  const selectedAcademyObj = allAcademyOptions.find((a) => String(a.id) === String(selectedAcademy));
  const selectedBranchObj = branches.find((b) => String(b.id) === String(selectedBranch));

  const handleCardClick = (m) => {
    setSelectedMatch(m);
    setIsModalOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Live Matches &amp; Fixtures"
        eyebrow="Matches &amp; Events"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Matches &amp; Events"
      />

      {/* Main Matches & Fixtures Section */}
      <section className="section section--cream">
        <div className="container">
          <div className="section-head" data-reveal>
            <span className="eyebrow">On the pitch</span>
            <h2 className="title">
              LIVE &amp; <em>UPCOMING</em>
            </h2>
            <p className="lead">
              Click any match card to view detailed ball-by-ball scorecards, batter strike rates, and bowler statistics.
            </p>
          </div>

          {/* Modern Sports Filter & Status Pills */}
          <div className="d-flex flex-column align-items-center mb-4" data-reveal>
            {/* Filter Status Tabs (All, Live, Upcoming, Results) */}
            <div className="filters mb-3" role="group" aria-label="Match status filters">
              {[
                { id: "ALL", label: "ALL MATCHES", count: counts.all },
                { id: "LIVE", label: "LIVE NOW", count: counts.live },
                { id: "UPCOMING", label: "UPCOMING", count: counts.upcoming },
                { id: "RESULTS", label: "RESULTS", count: counts.results },
              ].map(({ id, label, count }) => (
                <button
                  key={id}
                  type="button"
                  className={`filter ${filterTab === id ? "is-active" : ""}`}
                  onClick={() => setFilterTab(id)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    cursor: "pointer",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    letterSpacing: "0.03em",
                    padding: "9px 20px",
                    borderRadius: "999px",
                  }}
                >
                  {id === "LIVE" && (
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "50%",
                        background: "#dc2626",
                        display: "inline-block",
                        animation: "pulse 1.4s infinite",
                      }}
                    />
                  )}
                  <span>{label}</span>
                  <span
                    style={{
                      background: filterTab === id ? "rgba(255,255,255,0.25)" : "rgba(7,30,38,0.08)",
                      padding: "2px 8px",
                      borderRadius: "999px",
                      fontSize: "11px",
                      fontWeight: 800,
                    }}
                  >
                    {count}
                  </span>
                </button>
              ))}
            </div>

            {/* Academy & Branch Filter Bar Card */}
            <div
              className="w-100 p-3 p-md-4 rounded-4 shadow-sm bg-white border border-light-subtle"
              style={{
                boxShadow: "0 10px 30px -10px rgba(7, 30, 38, 0.08)",
                maxWidth: "100%",
              }}
            >
              <div className="row g-3 align-items-end">
                {/* Search input */}
                <div className="col-12 col-lg-4">
                  <label className="form-label small text-muted fw-bold mb-1 d-flex align-items-center gap-1">
                    <Search size={13} className="text-secondary" /> Search Fixtures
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
                      placeholder="Search by team, ground, tournament..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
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
                    <option value="all">All Academies ({matches.length} Matches)</option>
                    {allAcademyOptions.map((acad) => {
                      const count = matches.filter(
                        (m) => String(m.academy_id) === String(acad.id)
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
                    {availableBranches.map((br) => {
                      const brCount = matches.filter(
                        (m) =>
                          String(m.branch_id) === String(br.id) &&
                          (selectedAcademy === "all" || String(m.academy_id) === String(br.academy_id))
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
                      setFilterTab("ALL");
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
                    Showing <strong>{filteredMatches.length}</strong> matches
                  </span>
                  {selectedAcademyObj && (
                    <span className="badge rounded-pill bg-dark text-white px-3 py-1.5 small fw-normal d-inline-flex align-items-center gap-1">
                      <Building2 size={12} /> {selectedAcademyObj.name}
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

          {/* Match Cards Grid - Professional Clean Design */}
          <div className="matches-grid">
            {filteredMatches.length === 0 ? (
              <div
                style={{
                  gridColumn: "1 / -1",
                  textAlign: "center",
                  padding: "50px 20px",
                  background: "#ffffff",
                  borderRadius: "16px",
                  border: "1px dashed rgba(7,30,38,0.15)",
                }}
              >
                <Trophy size={42} style={{ margin: "0 auto 12px", opacity: 0.35, color: "var(--teal)" }} />
                <h4 style={{ margin: "0 0 6px", fontSize: "18px", fontWeight: 700, color: "var(--dark)" }}>
                  No Matches Found
                </h4>
                <p style={{ margin: "0 0 16px", fontSize: "14px", color: "var(--muted)" }}>
                  {hasActiveFilters
                    ? "No matches match the selected academy, branch, or search criteria."
                    : filterTab === "ALL"
                    ? "There are currently no active matches scheduled."
                    : `There are currently no matches in the ${filterTab} category.`}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-dark rounded-pill px-4 mx-auto"
                    onClick={() => {
                      setSelectedAcademy("all");
                      setSelectedBranch("all");
                      setSearchQuery("");
                      setFilterTab("ALL");
                    }}
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              filteredMatches.map((m, idx) => {
                const isLive = m.type === "live";
                const isUp = m.type === "up";
                const isRecent = m.type === "recent";
                const teamAGradient = getTeamGradient(m.team_a || m.team_a_name);
                const teamBGradient = getTeamGradient(m.team_b || m.team_b_name);

                return (
                  <article
                    key={m.id || idx}
                    className={`match-card ${
                      isLive ? "match-card--live" : isRecent ? "match-card--recent" : "match-card--upcoming"
                    }`}
                    data-reveal
                    style={{
                      "--d": idx % 3,
                      cursor: "pointer",
                    }}
                    onClick={() => handleCardClick(m)}
                    title="Click to view detailed match scorecard"
                  >
                    {/* Header: Trophy, Tournament, Academy, Status */}
                    <div className="match-card__header">
                      <div className="d-flex align-items-center gap-2 min-w-0 flex-grow-1">
                        <div className="match-card__trophy-icon">
                          <Trophy size={14} />
                        </div>
                        <div className="min-w-0 pe-2">
                          <div
                            className="match-card__tournament-title text-truncate"
                            title={m.tournament_name || m.match_type || "Match Fixture"}
                          >
                            {m.tournament_name || m.match_type || "Match Fixture"}
                          </div>
                          <div className="match-card__academy-subtitle text-truncate">
                            <Building2 size={11} className="text-danger flex-shrink-0" />
                            <span className="text-truncate">{m.academy_name}</span>
                            {m.branch_name && <span className="text-muted text-truncate">• {m.branch_name}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex-shrink-0">
                        {isLive ? (
                          <span className="match-card__status-tag match-card__status-tag--live">
                            <span className="dot" />
                            LIVE NOW
                          </span>
                        ) : isRecent ? (
                          <span className="match-card__status-tag match-card__status-tag--recent">
                            RESULT
                          </span>
                        ) : (
                          <span className="match-card__status-tag match-card__status-tag--upcoming">
                            UPCOMING
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Body: Two-Column Matchup (Teams on left, Score or Time Capsule on right) */}
                    <div className="match-card__body">
                      <div className="match-card__matchup-row">
                        {/* Left: Teams Column */}
                        <div className="match-card__teams-col">
                          {/* Team A */}
                          <div className="match-card__team-item">
                            <div className="match-card__team-avatar" style={{ background: teamAGradient }}>
                              {getTeamInitials(m.team_a || m.team_a_name)}
                            </div>
                            <span
                              className="match-card__team-name"
                              title={m.team_a || m.team_a_name}
                            >
                              {m.team_a || m.team_a_name}
                            </span>
                          </div>

                          {/* Center VS Divider */}
                          <div className="match-card__vs-divider">
                            <div className="match-card__vs-line" />
                            <span className="match-card__vs-badge">VS</span>
                            <div className="match-card__vs-line" />
                          </div>

                          {/* Team B */}
                          <div className="match-card__team-item">
                            <div className="match-card__team-avatar" style={{ background: teamBGradient }}>
                              {getTeamInitials(m.team_b || m.team_b_name)}
                            </div>
                            <span
                              className="match-card__team-name"
                              title={m.team_b || m.team_b_name}
                            >
                              {m.team_b || m.team_b_name}
                            </span>
                          </div>
                        </div>

                        {/* Right: Scores Box (Live/Recent) OR Time Capsule (Upcoming) */}
                        <div className="match-card__side-widget">
                          {isLive || isRecent ? (
                            <div className="match-card__scores-box">
                              <div className="match-card__score-item">
                                <span className="match-card__runs">{m.team_a_score || "-"}</span>
                                {m.team_a_overs && (
                                  <span className="match-card__overs">{m.team_a_overs}</span>
                                )}
                              </div>
                              <div className="match-card__score-item">
                                <span className="match-card__runs">
                                  {m.team_b_score || (isLive ? "Yet to bat" : "-")}
                                </span>
                                {m.team_b_overs && (
                                  <span className="match-card__overs">{m.team_b_overs}</span>
                                )}
                              </div>
                            </div>
                          ) : (
                            /* Upcoming Match Time Capsule - Fills the Right Side Elegantly! */
                            <div className="match-card__time-capsule">
                              <div className="match-card__capsule-date">
                                <Calendar size={12} className="text-success" />
                                <span>{formatCapsuleDate(m.match_date)}</span>
                              </div>
                              {m.match_time && (
                                <div className="match-card__capsule-time">
                                  <Clock size={11} />
                                  <span>{formatMatchTime(m.match_time)}</span>
                                </div>
                              )}
                              <span className="match-card__capsule-badge">
                                {m.overs ? `${m.overs} Ov` : m.match_type || "T20"}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Match Context / Situational Note Banner */}
                      {isLive && m.remarks ? (
                        <div className="match-card__note match-card__note--live">
                          <Radio size={13} className="flex-shrink-0 animate-pulse text-danger" />
                          <span className="text-truncate">{m.remarks}</span>
                        </div>
                      ) : isRecent && (m.result || m.remarks) ? (
                        <div className="match-card__note match-card__note--recent">
                          <Trophy size={13} className="text-warning flex-shrink-0" />
                          <span className="text-truncate">{m.result || m.remarks}</span>
                        </div>
                      ) : isUp && m.remarks ? (
                        <div className="match-card__note match-card__note--upcoming" title={m.remarks}>
                          <span className="text-truncate">{m.remarks}</span>
                        </div>
                      ) : null}
                    </div>

                    {/* Footer: Venue & Action Button */}
                    <div className="match-card__footer">
                      <div className="match-card__venue" title={m.venue || m.ground_name}>
                        <MapPin size={12} className="text-success flex-shrink-0" />
                        <span className="text-truncate">{m.ground_name || m.venue || "Academy Ground"}</span>
                      </div>

                      <div className="match-card__cta-btn">
                        <span>{isLive ? "Live Scorecard" : isRecent ? "Full Scorecard" : "View Scorecard"}</span>
                        <ArrowRight size={12} />
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Tournaments & Leagues Section */}
      <section className="section" id="tournaments">
        <div className="container">
          <div className="section-head" data-reveal>
            <span className="eyebrow">Tournaments</span>
            <h2 className="title">
              ACADEMY <em>CUPS &amp; LEAGUES</em>
            </h2>
          </div>
          <div className="table-wrap" data-reveal>
            <table>
              <thead>
                <tr>
                  <th>Tournament</th>
                  <th>Format</th>
                  <th>Dates</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {TOURNAMENTS.map((t, idx) => (
                  <tr key={idx}>
                    <td>
                      <b>{t.name}</b>
                    </td>
                    <td>{t.format}</td>
                    <td>{t.dates}</td>
                    <td>
                      <span className="tag" style={t.customTagStyle}>
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <CtaSection />

      {/* Match Detail & Scoreboard Modal */}
      <MatchScoreboardModal
        match={selectedMatch}
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedMatch(null);
        }}
      />
    </>
  );
}

export default function MatchesPage() {
  return (
    <Suspense
      fallback={
        <div className="py-5 text-center">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading cricket fixtures...</span>
          </div>
        </div>
      }
    >
      <MatchesContent />
    </Suspense>
  );
}
