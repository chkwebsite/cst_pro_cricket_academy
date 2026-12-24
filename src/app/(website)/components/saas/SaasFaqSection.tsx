"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, ArrowRight } from "lucide-react";
import { SAAS_FAQS } from "../../data/platformData";

export default function SaasFaqSection({
  heading = "Frequently Asked Questions",
  subheading = "Accurate answers covering CST Sports MIS setup, multi-branch access, fee tracking, mobile app downloads, and security.",
  showAllLink = true,
}: {
  heading?: string;
  subheading?: string;
  showAllLink?: boolean;
}) {
  const [openIdx, setOpenIdx] = useState<number>(0);
  const words = heading.trim().split(/\s+/).filter(Boolean);
  const headText = words.length > 1 ? words.slice(0, -1).join(" ") : heading;
  const accentWord = words.length > 1 ? words[words.length - 1] : "";

  return (
    <section className="saas-section" id="faqs">
      <div className="saas-container">
        <div className="row g-4 g-lg-5 align-items-start">
          <div className="col-lg-4">
            <span className="saas-eyebrow">FAQs</span>
            <h2 className="saas-h2">
              {accentWord ? (
                <>
                  {headText} <em>{accentWord}</em>
                </>
              ) : (
                heading
              )}
            </h2>
            <p className="saas-lead mb-4">{subheading}</p>
            {showAllLink && (
              <Link href="/faq" className="saas-btn saas-btn--outline">
                <span>View Full FAQ Page</span>
                <ArrowRight size={15} />
              </Link>
            )}
          </div>

          <div className="col-lg-8">
            <div className="d-grid gap-3">
              {SAAS_FAQS.map((item, idx) => {
                const isOpen = openIdx === idx;
                return (
                  <div
                    key={item.q}
                    style={{
                      background: "#FFFFFF",
                      border: isOpen
                        ? "1.5px solid #FF6B35"
                        : "1px solid #E3EAF3",
                      borderRadius: "14px",
                      overflow: "hidden",
                      transition: "border-color 0.2s ease",
                    }}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                      style={{
                        width: "100%",
                        background: "transparent",
                        border: "none",
                        padding: "18px 20px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "14px",
                        textAlign: "left",
                        fontSize: "15px",
                        fontWeight: 700,
                        color: "#142238",
                        cursor: "pointer",
                      }}
                    >
                      <span>{item.q}</span>
                      {isOpen ? (
                        <ChevronUp size={18} color="#FF6B35" className="flex-shrink-0" />
                      ) : (
                        <ChevronDown size={18} color="#687487" className="flex-shrink-0" />
                      )}
                    </button>

                    {isOpen && (
                      <div
                        style={{
                          padding: "0 20px 18px",
                          fontSize: "14px",
                          lineHeight: "1.7",
                          color: "#687487",
                        }}
                      >
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
