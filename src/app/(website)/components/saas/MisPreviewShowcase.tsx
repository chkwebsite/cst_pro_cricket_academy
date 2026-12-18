"use client";

import React, { useState } from "react";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  CalendarCheck,
  Trophy,
  Building2,
  CheckCircle2,
  MessageSquare,
} from "lucide-react";

interface PreviewModule {
  id: string;
  label: string;
  icon: React.ElementType;
  headline: string;
  routePath: string;
  description: string;
  highlights: string[];
  columns: string[];
  sampleStructure: string[][];
}

const PREVIEW_MODULES: PreviewModule[] = [
  {
    id: "dashboard",
    label: "Admin Dashboard",
    icon: LayoutDashboard,
    headline: "Multi-Branch Command Center",
    routePath: "/next_panel",
    description:
      "Role-aware workspace giving Super Admins, Academy Admins, and Branch Admins live visibility over players, fees, matches, and subscription status.",
    highlights: [
      "Tenant-isolated KPI cards",
      "Dynamic role permissions menu",
      "Subscription status & grace notifications",
    ],
    columns: ["Workspace Module", "Access Roles", "Data Scope"],
    sampleStructure: [
      ["Admission Players & Enquiry", "Academy Admin, Branch Admin", "Branch & Academy Isolated"],
      ["12-Month Program Fee Matrix", "Academy Admin, Accountant", "Monthly Paid / Partial / Due"],
      ["Match & Tournament Engine", "Admin, Umpire, Scorer", "Fixture & Scorecard Ready"],
      ["Message Center Broadcast", "Super / Academy / Branch Admin", "Targeted Player Selection"],
    ],
  },
  {
    id: "players",
    label: "Players & Admissions",
    icon: Users,
    headline: "Digital Player Records & Onboarding",
    routePath: "/next_panel/Players/Players",
    description:
      "Manage complete student admission profiles, enquiry follow-ups, program allocations, and guardian contacts without paper files.",
    highlights: [
      "Auto admission numbers",
      "Batch & age-group assignments",
      "Built-in Player Portal credentials",
    ],
    columns: ["Admission Field", "Workflow Action", "Portal Sync"],
    sampleStructure: [
      ["Student Enquiry Intake", "Online / Walk-In Follow-Up", "Converted to Admission"],
      ["Branch & Program Selection", "Branch-Scoped Batches", "Active Roster Linked"],
      ["Player Account Linking", "Auto Role = Player", "Instant Web & Mobile Login"],
    ],
  },
  {
    id: "fees",
    label: "12-Month Fee Matrix",
    icon: CreditCard,
    headline: "Sports Fee Management Software",
    routePath: "/next_panel/player-fees-matrix",
    description:
      "Eliminate missed collections using the interactive 12-Month Program Fee Matrix alongside dedicated Match Fee and Ground Fee ledgers.",
    highlights: [
      "Monthly Due / Partial / Paid grid",
      "Digital payment receipts",
      "Cash, UPI & online modes",
    ],
    columns: ["Fee Stream", "Tracking View", "Settlement Mode"],
    sampleStructure: [
      ["Monthly Program Fees", "12-Month Matrix & Invoices", "Receipts with Reference ID"],
      ["Match & Tournament Fees", "Per-Match Collection Status", "Player Ledger Linked"],
      ["Ground Slot Bookings", "Booking Confirmation & Balance", "Calendar Slot Status"],
    ],
  },
  {
    id: "attendance",
    label: "Attendance & Coaches",
    icon: CalendarCheck,
    headline: "Batch & Staff Attendance Logs",
    routePath: "/next_panel/player-attendance",
    description:
      "Track daily player batch roll calls, coach schedules, 1-on-1 training drills, staff weekly offs, and salary records.",
    highlights: [
      "Batch-wise daily marking",
      "Coach workspace filtering",
      "Staff weekly off & salary ledger",
    ],
    columns: ["Attendance Ledger", "Marked By", "Visible To"],
    sampleStructure: [
      ["Player Batch Attendance", "Coach / Branch Admin", "Player Portal & Admin Reports"],
      ["1-on-1 Individual Training", "Assigned Coach", "Branch Oversight"],
      ["Staff Daily Roll Call", "Branch / Academy Admin", "Payroll & Weekly-Off Sync"],
    ],
  },
  {
    id: "tournaments",
    label: "Matches & Tournaments",
    icon: Trophy,
    headline: "Fixtures, Live Scorecards & NRR",
    routePath: "/next_panel/tournaments",
    description:
      "Schedule matches on turf grounds, verify 11+ player squads, score innings live, and auto-update tournament Net Run Rate (NRR) tables.",
    highlights: [
      "Academy & External Teams",
      "Live Innings 1 & Target Engine",
      "Automatic NRR Leaderboard",
    ],
    columns: ["Match Workflow", "Validation Check", "Result Output"],
    sampleStructure: [
      ["Squad Readiness Gate", "Minimum 11 Players Verified", "Match Scoring Unlocked"],
      ["Ball-by-Ball Scorecard", "Batter, Bowler & Dismissals", "Live Website Match Ticker"],
      ["Tournament Points Table", "Wins, Losses & Overs Calculation", "Ranked NRR Standings"],
    ],
  },
  {
    id: "branches",
    label: "Multi-Branch Control",
    icon: Building2,
    headline: "Branch Isolation & Messaging",
    routePath: "/next_panel/message-center",
    description:
      "Assign separate Branch Admins cleanly, scope Message Center alerts to specific branch players, and oversee every campus from HQ.",
    highlights: [
      "Zero cross-branch data leak",
      "Multi-branch player filtering",
      "Instant bell dropdown alerts",
    ],
    columns: ["Governance Feature", "Tenant Isolation Rule", "Benefit"],
    sampleStructure: [
      ["Branch User Assignments", "User_Branches Filter Enforced", "Focused Local Operations"],
      ["Targeted Message Center", "Multi-Select Active Players", "Resend Audit Preserved"],
      ["Consolidated Revenue", "Academy-Wide Financial Summary", "Single HQ View"],
    ],
  },
];

export default function MisPreviewShowcase({
  initialTab = "dashboard",
}: {
  initialTab?: string;
}) {
  const [activeId, setActiveId] = useState(initialTab);
  const current =
    PREVIEW_MODULES.find((m) => m.id === activeId) || PREVIEW_MODULES[0];

  return (
    <div
      style={{
        background: "#FFFFFF",
        border: "1px solid #E3EAF3",
        borderRadius: "20px",
        overflow: "hidden",
        boxShadow: "0 20px 50px -18px rgba(16, 36, 58, 0.16)",
      }}
    >
      {/* Interactive Module Tabs */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px",
          padding: "16px 20px",
          background: "#10243A",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
        }}
        role="tablist"
        aria-label="CST Sports MIS Modules"
      >
        {PREVIEW_MODULES.map((mod) => {
          const Icon = mod.icon;
          const isSelected = mod.id === current.id;
          return (
            <button
              key={mod.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveId(mod.id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "9px 14px",
                borderRadius: "10px",
                border: "none",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
                background: isSelected ? "#FF6B35" : "rgba(255,255,255,0.08)",
                color: "#FFFFFF",
                transition: "background-color 0.18s ease",
              }}
            >
              <Icon size={15} />
              <span>{mod.label}</span>
            </button>
          );
        })}
      </div>

      {/* Preview Body modeled from actual next_panel layout */}
      <div className="p-4 p-lg-5">
        <div className="row g-4 align-items-center">
          <div className="col-lg-5">
            <span
              className="badge rounded-pill mb-2"
              style={{
                background: "rgba(7, 63, 58, 0.1)",
                color: "#073F3A",
                fontSize: "11px",
                fontWeight: 700,
                padding: "6px 12px",
              }}
            >
              MIS Module Route: {current.routePath}
            </span>
            <h3 className="saas-h3" style={{ fontSize: "24px", marginBottom: "10px" }}>
              {current.headline}
            </h3>
            <p
              style={{
                fontSize: "14.5px",
                color: "#687487",
                lineHeight: "1.7",
                marginBottom: "18px",
              }}
            >
              {current.description}
            </p>
            <ul className="list-unstyled d-grid gap-2 mb-0">
              {current.highlights.map((h) => (
                <li
                  key={h}
                  className="d-flex align-items-center gap-2"
                  style={{ fontSize: "13.5px", fontWeight: 600, color: "#142238" }}
                >
                  <CheckCircle2 size={16} color="#073F3A" className="flex-shrink-0" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-lg-7">
            <div
              style={{
                background: "#F7F9FC",
                border: "1px solid #DCE5F0",
                borderRadius: "16px",
                overflow: "hidden",
              }}
            >
              {/* Mock Browser / Portal Top Bar */}
              <div
                style={{
                  background: "#10243A",
                  color: "#FFFFFF",
                  padding: "10px 16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: "12px",
                }}
              >
                <div className="d-flex align-items-center gap-2">
                  <span
                    style={{
                      width: "9px",
                      height: "9px",
                      borderRadius: "50%",
                      background: "#FF6B35",
                      display: "inline-block",
                    }}
                  />
                  <span style={{ fontWeight: 700 }}>CST Sports Cloud MIS</span>
                </div>
                <span
                  style={{
                    color: "#94A3B8",
                    fontFamily: "monospace",
                    fontSize: "11px",
                  }}
                >
                  https://cstsports.in{current.routePath}
                </span>
              </div>

              {/* Portal Table Architecture Preview */}
              <div className="p-3">
                <div className="d-flex align-items-center justify-content-between mb-3 px-1">
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#142238" }}>
                    {current.label} — Implemented Workflow Architecture
                  </span>
                  <span
                    className="d-inline-flex align-items-center gap-1"
                    style={{ fontSize: "11px", fontWeight: 700, color: "#073F3A" }}
                  >
                    <MessageSquare size={12} /> Active Module
                  </span>
                </div>

                <div className="table-responsive">
                  <table className="table table-sm mb-0" style={{ fontSize: "12.5px" }}>
                    <thead>
                      <tr style={{ background: "#EBF1F8", color: "#10243A" }}>
                        {current.columns.map((col) => (
                          <th key={col} className="py-2 px-3 border-0 fw-bold">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {current.sampleStructure.map((row) => (
                        <tr key={row[0]} style={{ background: "#FFFFFF" }}>
                          <td className="py-2 px-3 fw-semibold text-dark">{row[0]}</td>
                          <td className="py-2 px-3 text-muted">{row[1]}</td>
                          <td className="py-2 px-3" style={{ color: "#073F3A", fontWeight: 600 }}>
                            {row[2]}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
