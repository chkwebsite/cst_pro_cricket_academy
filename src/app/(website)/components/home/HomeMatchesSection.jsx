"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import MatchScoreboardModal from "../matches/MatchScoreboardModal";
import {
  Calendar,
  Clock,
  MapPin,
  Trophy,
  Activity,
  Building2,
  ArrowRight,
  RefreshCw,
  Radio,
  Flame,
  Filter,
  RotateCcw,
} from "lucide-react";

// Fallback matches across different academies ensuring pristine UI at all times
const FALLBACK_MATCHES = [
  {
    id: 101,
    academy_id: 1,
    branch_id: 1,
    academy_name: "CST Premier Academy",
    branch_name: "Main Campus",
    status: "Live",
    match_type: "T20 Championship",
    team_a_name: "CST Warriors",
    team_a_code: "CW",
    team_a_score: "186/4",
    team_a_overs: "(17.2 ov)",
    team_b_name: "Apex Titans",
    team_b_code: "AT",
    team_b_score: "142/8",
    team_b_overs: "(16.0 ov)",
    ground_name: "Main Stadium Ground · Pitch 1",
    match_date: new Date().toISOString().slice(0, 10),
    match_time: "09:30:00",
    remarks: "Target: 187 · CST Warriors elected to bat",
    toss_winner_team_name: "CST Warriors",
    toss_decision: "Bat",
    isLive: true,
    isUpcoming: false,
  },
  {
    id: 102,
    academy_id: 2,
    branch_id: 3,
    academy_name: "Sports Mantra Cricket Academy",
    branch_name: "Match Arena",
    status: "Live",
    match_type: "Inter-Academy Super Cup",
    team_a_name: "Delhi Challengers",
    team_a_code: "DC",
    team_a_score: "204/6",
    team_a_overs: "(20.0 ov)",
    team_b_name: "Gurugram Strikers",
    team_b_code: "GS",
    team_b_score: "168/5",
    team_b_overs: "(18.1 ov)",
    ground_name: "South Pavilion Oval",
    match_date: new Date().toISOString().slice(0, 10),
    match_time: "14:00:00",
    remarks: "Gurugram Strikers need 37 runs from 11 balls",
    toss_winner_team_name: "Gurugram Strikers",
    toss_decision: "Bowl",
    isLive: true,
    isUpcoming: false,
  },
  {
    id: 201,
    academy_id: 1,
    branch_id: 1,
    academy_name: "CST Premier Academy",
    branch_name: "Main Campus",
    status: "Scheduled",
    match_type: "Weekend Super League",
    team_a_name: "CST Royal XI",
    team_a_code: "CRX",
    team_b_name: "Noida Super Kings",
    team_b_code: "NSK",
    ground_name: "Turf Oval 1 · Floodlit",
    match_date: "2026-12-05",
    match_time: "08:30:00",
    match_fee: "1200",
    remarks: "Round 4 · T20 League Stage",
    isLive: false,
    isUpcoming: true,
  },
  {
    id: 202,
    academy_id: 1,
    branch_id: 2,
    academy_name: "CST Premier Academy",
    branch_name: "Dhananjay Campus",
    status: "Scheduled",
    match_type: "Junior State Trophy",
    team_a_name: "CST Junior Colts",
    team_a_code: "CJC",
    team_b_name: "Haryana Colts",
    team_b_code: "HC",
    ground_name: "Campus Arena 2",
    match_date: "2026-12-10",
    match_time: "10:00:00",
    match_fee: "1000",
    remarks: "Under-16 Knockout Fixture",
    isLive: false,
    isUpcoming: true,
  },
  {
    id: 203,
    academy_id: 2,
    branch_id: 3,
    academy_name: "Sports Mantra Cricket Academy",
    branch_name: "Match Arena",
    status: "Scheduled",
    match_type: "Friendly Fixture",
    team_a_name: "Metro Stars XI",
    team_a_code: "MSX",
    team_b_name: "Apex Youngsters",
    team_b_code: "AY",
    ground_name: "Turf Ground 3",
    match_date: "2026-12-18",
    match_time: "15:30:00",
    remarks: "40 Overs Practice Match",
    isLive: false,
    isUpcoming: true,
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
  if (!dateStr) return "TBD";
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

export default function HomeMatchesSection() {
  const [activeTab, setActiveTab] = useState("UPCOMING");
  const [selectedAcademy, setSelectedAcademy] = useState("all");
  const [selectedBranch, setSelectedBranch] = useState("all");
  const [academies, setAcademies] = useState([]);
  const [branches, setBranches] = useState([]);
  const [matches, setMatches] = useState(FALLBACK_MATCHES);
  const [refreshing, setRefreshing] = useState(false);
  const [hasRealData, setHasRealData] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const parseMatches = useCallback((data) => {
    return data
      .filter((m) => {
        const rawStatus = (m.status || "").trim().toLowerCase();
        return rawStatus !== "cancelled" && rawStatus !== "canceled";
      })
      .map((m) => {
        const rawStatus = (m.status || "").trim().toLowerCase();
        const isToday = isTodayDate(m.match_date);

        const isLive =
          rawStatus === "live" ||
          rawStatus === "in progress" ||
          (isToday && rawStatus !== "completed" && rawStatus !== "scheduled");

        const isUpcoming =
          rawStatus === "scheduled" ||
          rawStatus === "upcoming" ||
          (!isLive && rawStatus !== "completed");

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
          team_a_name: m.team_a_name || "Team A",
          team_a_code: m.team_a_code,
          team_a_score: teamAScore,
          team_a_overs: teamAOvers,
          team_b_name: m.team_b_name || "Team B",
          team_b_code: m.team_b_code,
          team_b_score: teamBScore,
          team_b_overs: teamBOvers,
          ground_name: m.ground_name || "Academy Ground",
          match_date: m.match_date,
          match_time: m.match_time,
          remarks: m.remarks,
          status: m.status || (isLive ? "Live" : "Scheduled"),
          toss_winner_team_name: m.toss_winner_team_name,
          toss_decision: m.toss_decision,
          isLive,
          isUpcoming,
          isCompleted,
        };
      });
  }, []);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/matches?exclude_status=Cancelled&scope=all");
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          const parsed = parseMatches(json.data);
          if (parsed.length > 0) {
            setMatches(parsed);
            setHasRealData(true);
          }
        }
      }
    } catch {
      // Ignore
    } finally {
      setRefreshing(false);
    }
  };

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
            const parsed = parseMatches(json.data);
            if (parsed.length > 0) {
              setMatches(parsed);
              setHasRealData(true);
              // If there are live matches, default tab to LIVE, otherwise UPCOMING
              const hasLive = parsed.some((m) => m.isLive);
              if (hasLive) setActiveTab("LIVE");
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
      } catch {
        // Fallback remains intact
      }
    }

    fetchData();

    // Auto-refresh live scores every 30 seconds
    const interval = setInterval(fetchData, 30000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [parseMatches]);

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

  // Filter matches by selected academy & branch
  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      const matchAcademy =
        selectedAcademy === "all" || String(m.academy_id) === String(selectedAcademy);

      const matchBranch =
        selectedBranch === "all" ||
        String(m.branch_id) === String(selectedBranch) ||
        !m.branch_id;

      return matchAcademy && matchBranch;
    });
  }, [matches, selectedAcademy, selectedBranch]);

  // Partition into live and upcoming matches
  const liveMatches = useMemo(() => {
    return filteredMatches.filter((m) => m.isLive);
  }, [filteredMatches]);

  const upcomingMatches = useMemo(() => {
    return filteredMatches.filter((m) => m.isUpcoming);
  }, [filteredMatches]);

  const displayedMatches = activeTab === "LIVE" ? liveMatches : upcomingMatches;

  // Build target URL for inner page /matches flowing with selected academy and branch
  const targetLink = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedAcademy && selectedAcademy !== "all") {
      params.set("academy_id", selectedAcademy);
    }
    if (selectedBranch && selectedBranch !== "all") {
      params.set("branch_id", selectedBranch);
    }
    const qs = params.toString();
    return qs ? `/matches?${qs}` : "/matches";
  }, [selectedAcademy, selectedBranch]);

  return (
    <section className="matches-section" id="matches">
      {/* Decorative radial ambient glow */}
      <div className="matches-section__bg-accent" />
      <div className="matches-section__bg-accent-2" />

      <div className="container">
        {/* Section Header */}
        <div
          className="section-head section-head--left"
          data-reveal
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: "24px",
            maxWidth: "none",
            marginBottom: "24px",
          }}
        >
          <div>
            <span
              className="eyebrow"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <Flame size={14} style={{ color: "var(--red)" }} />
              Matches &amp; Events
            </span>
            <h2 className="title" style={{ marginTop: "10px" }}>
              LIVE &amp; UPCOMING <em>MATCHES</em>
            </h2>
            <p className="lead" style={{ marginTop: "8px", maxWidth: "680px" }}>
              Real-time scores, tournament fixtures, and inter-academy battles across all grounds.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
            <Link
              className="link-arrow"
              href={targetLink}
              style={{ fontSize: "14px", fontWeight: 700 }}
              title="View all fixtures on dedicated matches page with selected academy filters"
            >
              All Fixtures &amp; Tournaments{" "}
              <ArrowRight size={15} style={{ verticalAlign: "middle", marginLeft: "4px" }} />
            </Link>
          </div>
        </div>

        {/* Control Bar: Dual Tabs (Live / Upcoming) + Live Sync */}
        <div className="matches-ctrl-bar mb-3">
          {/* Two Primary Tabs */}
          <div className="matches-tabs-group" role="tablist" aria-label="Match Tabs">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "LIVE"}
              className={`matches-tab-btn ${activeTab === "LIVE" ? "is-active-live" : ""}`}
              onClick={() => setActiveTab("LIVE")}
            >
              <span className="live-pulse-dot" />
              <span>Live Matches</span>
              <span className="matches-tab-badge">{liveMatches.length}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "UPCOMING"}
              className={`matches-tab-btn ${activeTab === "UPCOMING" ? "is-active-upcoming" : ""}`}
              onClick={() => setActiveTab("UPCOMING")}
            >
              <Calendar size={14} />
              <span>Upcoming</span>
              <span className="matches-tab-badge">{upcomingMatches.length}</span>
            </button>
          </div>

          {/* Quick Refresh Status */}
          <div style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshing}
              title="Refresh live match scores"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                border: "1px solid var(--line)",
                background: "#fff",
                borderRadius: "999px",
                padding: "6px 14px",
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--muted)",
                cursor: "pointer",
              }}
            >
              <RefreshCw
                size={12}
                style={{
                  animation: refreshing ? "spin 1s linear infinite" : "none",
                  color: "var(--green-d)",
                }}
              />
              <span>{refreshing ? "Updating..." : "Live Sync"}</span>
            </button>
          </div>
        </div>

        {/* Academy & Branch Dropdown Filter Bar */}
        <div
          className="p-3 p-md-3 rounded-4 bg-white border border-light-subtle mb-4 shadow-sm"
          data-reveal
          style={{
            boxShadow: "0 8px 24px -8px rgba(7, 30, 38, 0.08)",
          }}
        >
          <div className="row g-2 align-items-center">
            {/* Filter Badge / Header */}
            

            {/* Academy Dropdown */}
            <div className="col-12 col-sm-6 col-md-4">
              <div className="position-relative">
                <select
                  className="form-select form-select-sm rounded-pill px-3 py-1.5 fw-medium shadow-none border"
                  value={selectedAcademy}
                  onChange={(e) => {
                    setSelectedAcademy(e.target.value);
                    setSelectedBranch("all");
                  }}
                  style={{
                    backgroundColor: "#f8fafc",
                    borderColor: selectedAcademy !== "all" ? "var(--forest, #071e26)" : "#e2e8f0",
                    fontSize: "0.84rem",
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
            </div>

            {/* Branch Dropdown (Dependent on Academy) */}
            <div className="col-12 col-sm-6 col-md-4">
              <div className="position-relative">
                <select
                  className="form-select form-select-sm rounded-pill px-3 py-1.5 fw-medium shadow-none border"
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  disabled={availableBranches.length === 0}
                  style={{
                    backgroundColor: "#f8fafc",
                    borderColor: selectedBranch !== "all" ? "var(--forest, #071e26)" : "#e2e8f0",
                    fontSize: "0.84rem",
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
            </div>

            {/* Active Counter & Reset Button */}
            <div className="col-12 col-md-auto ms-md-auto d-flex align-items-center gap-2 justify-content-between justify-content-md-end">
              <span className="small text-muted fw-medium" style={{ fontSize: "0.8rem" }}>
                Showing <strong>{displayedMatches.length}</strong> {activeTab === "LIVE" ? "live" : "upcoming"}
              </span>
              {(selectedAcademy !== "all" || selectedBranch !== "all") && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger rounded-pill px-3 py-0.5 d-inline-flex align-items-center gap-1"
                  style={{ fontSize: "0.75rem" }}
                  onClick={() => {
                    setSelectedAcademy("all");
                    setSelectedBranch("all");
                  }}
                >
                  <RotateCcw size={11} /> Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Match Cards Grid - Professional Responsive Redesign */}
        {displayedMatches.length > 0 ? (
          <div className="matches-grid">
            {displayedMatches.map((m, idx) => {
              const isLive = m.isLive;
              const isRecent = m.isCompleted;
              const teamAGradient = getTeamGradient(m.team_a_name);
              const teamBGradient = getTeamGradient(m.team_b_name);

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
                  onClick={() => {
                    setSelectedMatch(m);
                    setIsModalOpen(true);
                  }}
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
                            {getTeamInitials(m.team_a_name)}
                          </div>
                          <span
                            className="match-card__team-name"
                            title={m.team_a_name}
                          >
                            {m.team_a_name}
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
                            {getTeamInitials(m.team_b_name)}
                          </div>
                          <span
                            className="match-card__team-name"
                            title={m.team_b_name}
                          >
                            {m.team_b_name}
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
                    ) : isRecent && m.remarks ? (
                      <div className="match-card__note match-card__note--recent">
                        <Trophy size={13} className="text-warning flex-shrink-0" />
                        <span className="text-truncate">{m.remarks}</span>
                      </div>
                    ) : !isLive && !isRecent && m.remarks ? (
                      <div className="match-card__note match-card__note--upcoming" title={m.remarks}>
                        <span className="text-truncate">{m.remarks}</span>
                      </div>
                    ) : null}
                  </div>

                  {/* Card Footer: Ground & Action Prompt */}
                  <div className="match-card__footer">
                    <div
                      className="match-card__venue"
                      title={m.ground_name || "Academy Ground"}
                    >
                      <MapPin size={12} className="text-success flex-shrink-0" />
                      <span className="text-truncate">{m.ground_name || "Academy Ground"}</span>
                    </div>

                    <div className="match-card__cta-btn">
                      <span>{isLive ? "Live Scorecard" : isRecent ? "Full Scorecard" : "View Scorecard"}</span>
                      <ArrowRight size={12} />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="matches-empty-card" data-reveal>
            <div className="matches-empty-icon">
              <Trophy size={36} />
            </div>
            <h3 className="matches-empty-title">
              {activeTab === "LIVE" ? "No Matches Currently Live" : "No Upcoming Fixtures Scheduled"}
            </h3>
            <p className="matches-empty-desc">
              {activeTab === "LIVE"
                ? "There are currently no active matches underway for the selected academy and branch. Browse upcoming scheduled fixtures below to see when the action starts!"
                : "No upcoming fixtures are currently listed for this academy or branch selection. Check back soon or view our complete tournament schedule."}
            </p>
            <div className="d-flex align-items-center justify-content-center gap-2 flex-wrap">
              {(selectedAcademy !== "all" || selectedBranch !== "all") && (
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => {
                    setSelectedAcademy("all");
                    setSelectedBranch("all");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "8px 18px",
                    borderRadius: "999px",
                    fontSize: "13px",
                  }}
                >
                  <RotateCcw size={13} />
                  Reset Filters
                </button>
              )}
              {activeTab === "LIVE" && (
                <button
                  type="button"
                  className="btn btn--navy"
                  onClick={() => setActiveTab("UPCOMING")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 22px",
                    borderRadius: "999px",
                    fontSize: "14px",
                  }}
                >
                  <Calendar size={15} />
                  View Upcoming Fixtures
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Match Detail & Scoreboard Modal */}
      <MatchScoreboardModal
        match={selectedMatch}
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedMatch(null);
        }}
      />
    </section>
  );
}
