"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Users, Trophy, MapPin, ShieldCheck, PlusCircle, ArrowRight } from "lucide-react";

export default function StatsSection({ initialStats = null }) {
  const [stats, setStats] = useState(
    initialStats || {
      available: false,
      academies: 0,
      players: 0,
      matches: 0,
      branches: 0,
    }
  );

  useEffect(() => {
    if (initialStats?.available) return;
    let mounted = true;
    fetch("/api/public/platform-stats", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (mounted && json?.data) {
          setStats(json.data);
        }
      })
      .catch(() => {
        // Fallback smoothly to non-numeric benefit statements
      });
    return () => {
      mounted = false;
    };
  }, [initialStats]);

  const metricCards = stats.available
    ? [
        {
          icon: Building2,
          value: String(stats.academies),
          label: "Active Academies",
          sub: "Live tenants on CST Sports MIS",
        },
        {
          icon: Users,
          value: String(stats.players),
          label: "Registered Players",
          sub: "Verified active database records",
        },
        {
          icon: Trophy,
          value: String(stats.matches),
          label: "Managed Matches",
          sub: "Live & scheduled matches",
        },
        {
          icon: MapPin,
          value: String(stats.branches),
          label: "Active Branches",
          sub: "Multi-campus academy locations",
        },
      ]
    : [
        {
          icon: Building2,
          value: "Multi-Tenant",
          label: "Cloud Academy Architecture",
          sub: "Academy-wise isolated workspaces",
        },
        {
          icon: Users,
          value: "Role-Based",
          label: "Unified Portals",
          sub: "Admins, Coaches, Staff & Players",
        },
        {
          icon: Trophy,
          value: "12-Month Matrix",
          label: "Structured Fee Control",
          sub: "Invoices, receipts & due tracking",
        },
        {
          icon: ShieldCheck,
          value: "Web + Android",
          label: "Synchronized MIS Operations",
          sub: "Live & offline-resilient mobile app",
        },
      ];

  return (
    <section
      style={{
        background: "#10243A",
        color: "#FFFFFF",
        padding: "44px 0",
        borderBottom: "1px solid rgba(255,255,255,0.08)",
      }}
      aria-label="Verified Platform Statistics"
    >
      <div className="saas-container">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <span
            style={{
              fontSize: "11.5px",
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#5EE6D0",
            }}
          >
            {stats.available
              ? "Live Verified Database Metrics"
              : "Cloud Platform Architecture"}
          </span>
          <span style={{ fontSize: "12px", color: "#9FB0C4" }}>
            {stats.available
              ? "Real-time counts queried directly from MySQL"
              : "Multi-branch SaaS architecture built for Indian academies"}
          </span>
        </div>

        <div className="row g-3">
          {metricCards.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="col-6 col-md-4 col-lg">
                <div
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "14px",
                    padding: "18px 16px",
                    height: "100%",
                  }}
                >
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <span style={{ fontSize: "12px", color: "#B9C7D8", fontWeight: 600 }}>
                      {item.label}
                    </span>
                    <Icon size={17} color="#FF6B35" />
                  </div>
                  <div
                    style={{
                      fontSize: "clamp(1.4rem, 2.5vw, 2rem)",
                      fontWeight: 800,
                      color: "#FFFFFF",
                      lineHeight: 1.15,
                    }}
                  >
                    {item.value}
                  </div>
                  <div style={{ fontSize: "11.5px", color: "#9FB0C4", marginTop: "4px" }}>
                    {item.sub}
                  </div>
                </div>
              </div>
            );
          })}

          <div className="col-12 col-md-8 col-lg">
            <Link
              href="/create-academy"
              className="text-decoration-none d-block h-100"
              aria-label="Create Academy — 7-Step Setup and 1-Month Free Trial"
            >
              <div
                style={{
                  background: "linear-gradient(135deg, rgba(255,107,53,0.22) 0%, rgba(94,230,208,0.14) 100%)",
                  border: "1.5px solid rgba(255,107,53,0.65)",
                  borderRadius: "14px",
                  padding: "18px 16px",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <span style={{ fontSize: "12px", color: "#FFD5C2", fontWeight: 700 }}>
                    Launch Today
                  </span>
                  <PlusCircle size={18} color="#FF6B35" />
                </div>
                <div
                  style={{
                    fontSize: "clamp(1.25rem, 2vw, 1.55rem)",
                    fontWeight: 800,
                    color: "#FFFFFF",
                    lineHeight: 1.2,
                  }}
                >
                  Create Academy
                </div>
                <div
                  className="d-inline-flex align-items-center gap-1"
                  style={{ fontSize: "11.5px", color: "#5EE6D0", marginTop: "4px", fontWeight: 700 }}
                >
                  <span>7-Step Setup &amp; Free Trial</span>
                  <ArrowRight size={13} />
                </div>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
