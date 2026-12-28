"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Database,
  ExternalLink,
  MapPin,
  PlusCircle,
  ShieldCheck,
  Trophy,
  Users,
} from "lucide-react";
import StatsDirectoryModal from "./StatsDirectoryModal";
import styles from "./StatsSection.module.css";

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
  const [activeModal, setActiveModal] = useState(null);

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
          id: "academies",
          icon: Building2,
          value: String(stats.academies),
          label: "Active Academies",
          sub: "Live tenants on CST Sports MIS",
          accentClass: styles.accentTeal,
          actionType: "modal",
          modalKey: "academies",
          actionLabel: "View Active Academies",
        },
        {
          id: "players",
          icon: Users,
          value: String(stats.players),
          label: "Registered Players",
          sub: "Verified active database records",
          accentClass: styles.accentBlue,
          actionType: "static",
          staticTag: "Verified Roster",
        },
        {
          id: "matches",
          icon: Trophy,
          value: String(stats.matches),
          label: "Managed Matches",
          sub: "Live & scheduled matches",
          accentClass: styles.accentAmber,
          actionType: "external-link",
          href: "/matches",
          actionLabel: "Open Matches",
        },
        {
          id: "branches",
          icon: MapPin,
          value: String(stats.branches),
          label: "Active Branches",
          sub: "Multi-campus academy locations",
          accentClass: styles.accentEmerald,
          actionType: "modal",
          modalKey: "branches",
          actionLabel: "View Active Branches",
        },
      ]
    : [
        {
          id: "architecture",
          icon: Building2,
          value: "Multi-Tenant",
          label: "Cloud Academy Architecture",
          sub: "Academy-wise isolated workspaces",
          accentClass: styles.accentTeal,
          actionType: "static",
          staticTag: "Cloud Ready",
        },
        {
          id: "portals",
          icon: Users,
          value: "Role-Based",
          label: "Unified Portals",
          sub: "Admins, Coaches, Staff & Players",
          accentClass: styles.accentBlue,
          actionType: "static",
          staticTag: "Access Control",
        },
        {
          id: "fees",
          icon: Trophy,
          value: "12-Month Matrix",
          label: "Structured Fee Control",
          sub: "Invoices, receipts & due tracking",
          accentClass: styles.accentAmber,
          actionType: "static",
          staticTag: "Automated Ledger",
        },
        {
          id: "sync",
          icon: ShieldCheck,
          value: "Web + Android",
          label: "Synchronized MIS Operations",
          sub: "Live & offline-resilient mobile app",
          accentClass: styles.accentEmerald,
          actionType: "static",
          staticTag: "Real-Time Sync",
        },
      ];

  return (
    <>
      <section
        className={styles.section}
        aria-label="Verified Platform Statistics"
      >
        <div className={`saas-container ${styles.inner}`}>
          <div className={styles.headerBar}>
            <span className={styles.eyebrowBadge}>
              <span className={styles.liveDot} aria-hidden="true" />
              <span>
                {stats.available
                  ? "Live Verified Database Metrics"
                  : "Cloud Platform Architecture"}
              </span>
            </span>

            {!stats.available && (
              <span className={styles.subNote}>
                <Database size={14} color="#5EE6D0" aria-hidden="true" />
                <span>Multi-branch SaaS architecture built for Indian academies</span>
              </span>
            )}
          </div>

          <div className={styles.tilesGrid}>
            {metricCards.map((item, idx) => {
              const Icon = item.icon;
              const tileStyle = { "--tile-index": idx };

              const cardContent = (
                <>
                  <div>
                    <div className={styles.tileTop}>
                      <span className={styles.tileLabel}>{item.label}</span>
                      <span className={styles.iconBox}>
                        <Icon size={18} aria-hidden="true" />
                      </span>
                    </div>

                    <div className={styles.tileValue}>{item.value}</div>
                    <div className={styles.tileSub}>{item.sub}</div>
                  </div>

                  <div className={styles.tileFooter}>
                    {item.actionType === "modal" && (
                      <>
                        <span className={styles.tileActionHint}>
                          <span>{item.actionLabel}</span>
                        </span>
                        <ArrowUpRight
                          size={14}
                          className={styles.tileActionArrow}
                          color="var(--tile-accent)"
                          aria-hidden="true"
                        />
                      </>
                    )}

                    {item.actionType === "external-link" && (
                      <>
                        <span className={styles.tileActionHint}>
                          <span>{item.actionLabel}</span>
                        </span>
                        <ExternalLink
                          size={14}
                          className={styles.tileActionArrow}
                          color="var(--tile-accent)"
                          aria-hidden="true"
                        />
                      </>
                    )}

                    {item.actionType === "static" && (
                      <span className={styles.tileStaticTag}>{item.staticTag}</span>
                    )}
                  </div>
                </>
              );

              if (item.actionType === "external-link") {
                return (
                  <div key={item.id}>
                    <Link
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${styles.tile} ${item.accentClass} ${styles.tileInteractive}`}
                      style={tileStyle}
                      aria-label={`${item.label} (${item.value}) — open matches page in a new tab`}
                    >
                      {cardContent}
                    </Link>
                  </div>
                );
              }

              if (item.actionType === "modal") {
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      onClick={() => setActiveModal(item.modalKey)}
                      className={`${styles.tile} ${item.accentClass} ${styles.tileInteractive}`}
                      style={tileStyle}
                      aria-label={`${item.label} (${item.value}) — open list popup`}
                    >
                      {cardContent}
                    </button>
                  </div>
                );
              }

              return (
                <div key={item.id}>
                  <div
                    className={`${styles.tile} ${item.accentClass} ${styles.tileStatic}`}
                    style={tileStyle}
                  >
                    {cardContent}
                  </div>
                </div>
              );
            })}

            <div className={styles.ctaGridItem}>
              <Link
                href="/create-academy"
                className={`${styles.tile} ${styles.tileCta}`}
                style={{ "--tile-index": metricCards.length }}
                aria-label="Create Academy — 7-Step Setup and 1-Month Free Trial"
              >
                <div>
                  <div className={styles.tileTop}>
                    <span className={styles.ctaEyebrow}>Launch Today</span>
                    <span className={styles.iconBox}>
                      <PlusCircle size={18} aria-hidden="true" />
                    </span>
                  </div>

                  <div className={styles.ctaTitle}>Create Academy</div>
                  <div className={styles.tileSub} style={{ color: "#FFE3D5" }}>
                    Onboard your academy in minutes
                  </div>
                </div>

                <div
                  className={styles.tileFooter}
                  style={{ borderTopColor: "rgba(255, 255, 255, 0.16)" }}
                >
                  <span
                    className={styles.tileActionHint}
                    style={{ color: "#5EE6D0" }}
                  >
                    <span>7-Step Setup &amp; Free Trial</span>
                  </span>
                  <ArrowRight
                    size={15}
                    className={styles.ctaArrow}
                    color="#5EE6D0"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {activeModal && (
        <StatsDirectoryModal
          key={activeModal}
          modalType={activeModal}
          onClose={() => setActiveModal(null)}
        />
      )}
    </>
  );
}
