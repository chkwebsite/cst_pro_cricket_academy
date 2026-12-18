import React from "react";
import Link from "next/link";
import {
  Users,
  UserPlus,
  CreditCard,
  CalendarCheck,
  Award,
  Briefcase,
  Building2,
  Trophy,
  Medal,
  Shield,
  MessageSquare,
  BarChart3,
  Lock,
  Sparkles,
  Wallet,
  ArrowRight,
  Check,
} from "lucide-react";
import { PLATFORM_FEATURES } from "../../data/platformData";

const ICON_MAP: Record<string, React.ElementType> = {
  Users,
  UserPlus,
  CreditCard,
  CalendarCheck,
  Award,
  Briefcase,
  Building2,
  Trophy,
  Medal,
  Shield,
  MessageSquare,
  BarChart3,
  Lock,
  Sparkles,
  Wallet,
};

export default function FeatureCardsGrid({
  limit,
  showHighlights = false,
}: {
  limit?: number;
  showHighlights?: boolean;
}) {
  const items = limit ? PLATFORM_FEATURES.slice(0, limit) : PLATFORM_FEATURES;

  return (
    <div className="row g-4">
      {items.map((feat) => {
        const Icon = ICON_MAP[feat.iconKey] || Users;
        const isComingSoon = feat.status === "Coming Soon";
        return (
          <div key={feat.id} id={feat.id} className="col-md-6 col-lg-4">
            <article className="saas-card h-100 d-flex flex-column justify-content-between">
              <div>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <span
                    style={{
                      width: "44px",
                      height: "44px",
                      borderRadius: "12px",
                      background: isComingSoon
                        ? "rgba(255, 107, 53, 0.14)"
                        : "rgba(16, 36, 58, 0.08)",
                      color: isComingSoon ? "#FF6B35" : "#10243A",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon size={21} />
                  </span>

                  <span
                    className="badge rounded-pill"
                    style={{
                      background: isComingSoon ? "#FFF7ED" : "#ECFDF5",
                      border: isComingSoon
                        ? "1px solid #FED7AA"
                        : "1px solid #A7F3D0",
                      color: isComingSoon ? "#9A3412" : "#073F3A",
                      fontSize: "11px",
                      fontWeight: 700,
                      padding: "5px 10px",
                    }}
                  >
                    {feat.status}
                  </span>
                </div>

                <h3 className="saas-h3">{feat.title}</h3>
                <p
                  style={{
                    fontSize: "13.5px",
                    lineHeight: "1.65",
                    color: "#687487",
                    marginBottom: showHighlights ? "14px" : "16px",
                  }}
                >
                  {feat.description}
                </p>

                {showHighlights && (
                  <ul className="list-unstyled d-grid gap-1 mb-3">
                    {feat.highlights.map((h) => (
                      <li
                        key={h}
                        className="d-flex align-items-center gap-2"
                        style={{ fontSize: "12.5px", color: "#142238", fontWeight: 500 }}
                      >
                        <Check size={14} color="#073F3A" className="flex-shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <Link
                href={feat.href}
                className="d-inline-flex align-items-center gap-2 text-decoration-none fw-bold"
                style={{ fontSize: "13px", color: "#FF6B35" }}
              >
                <span>Learn More</span>
                <ArrowRight size={14} />
              </Link>
            </article>
          </div>
        );
      })}
    </div>
  );
}
