import React from "react";
import Link from "next/link";
import { CheckCircle2, ArrowRight, Info } from "lucide-react";
import { PLATFORM_SOLUTIONS } from "../../data/platformData";

export default function SolutionsCardsGrid({
  detailed = false,
}: {
  detailed?: boolean;
}) {
  return (
    <div className="row g-4">
      {PLATFORM_SOLUTIONS.map((sol) => (
        <div
          key={sol.id}
          id={sol.id}
          className={detailed ? "col-lg-6" : "col-md-6 col-lg-4"}
        >
          <article className="saas-card p-0 overflow-hidden h-100 d-flex flex-column justify-content-between">
            <div>
              <div style={{ aspectRatio: "16 / 9", overflow: "hidden", position: "relative" }}>
                <img
                  src={sol.image}
                  alt={sol.imageAlt}
                  width={640}
                  height={360}
                  loading="lazy"
                  decoding="async"
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
                <span
                  style={{
                    position: "absolute",
                    left: "14px",
                    bottom: "12px",
                    background: "rgba(16, 36, 58, 0.9)",
                    color: "#FFFFFF",
                    padding: "5px 11px",
                    borderRadius: "8px",
                    fontSize: "11px",
                    fontWeight: 700,
                  }}
                >
                  {sol.subtitle}
                </span>
              </div>

              <div className="p-4 pb-3">
                <h3 className="saas-h3">{sol.title}</h3>
                <p
                  style={{
                    fontSize: "13.5px",
                    lineHeight: "1.65",
                    color: "#687487",
                    marginBottom: "14px",
                  }}
                >
                  {sol.description}
                </p>

                <ul className="list-unstyled d-grid gap-2 mb-3">
                  {sol.capabilities.map((cap) => (
                    <li
                      key={cap}
                      className="d-flex align-items-start gap-2"
                      style={{ fontSize: "13px", color: "#142238", fontWeight: 500 }}
                    >
                      <CheckCircle2
                        size={15}
                        color="#073F3A"
                        className="flex-shrink-0 mt-1"
                      />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>

                <div
                  className="p-2 px-3 rounded-3 d-flex align-items-start gap-2"
                  style={{
                    background: "#F7F9FC",
                    border: "1px solid #E3EAF3",
                    fontSize: "12px",
                    color: "#475569",
                  }}
                >
                  <Info size={14} className="flex-shrink-0 mt-1" color="#10243A" />
                  <span>{sol.scopeNote}</span>
                </div>
              </div>
            </div>

            <div className="px-4 pb-4 pt-2">
              <Link
                href={detailed ? "/contact#demo-form" : sol.href}
                className="d-inline-flex align-items-center gap-2 text-decoration-none fw-bold"
                style={{ fontSize: "13.5px", color: "#FF6B35" }}
              >
                <span>{detailed ? "Book Solution Demo" : "Explore Solution"}</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </article>
        </div>
      ))}
    </div>
  );
}
