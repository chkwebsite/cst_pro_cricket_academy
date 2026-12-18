import React from "react";
import Link from "next/link";
import { Building2, MapPin, MessageSquareQuote, Info } from "lucide-react";

const PLACEHOLDER_SLOTS = [
  {
    slot: "Partner Academy #1",
    academyName: "Partner Academy Logo & Name (Pending Publication)",
    person: "Academy Owner / Head Coach (Pending Consent)",
    location: "India",
    review:
      "Verified academy review slot reserved for published customer feedback covering player admissions, batch scheduling, and 12-month fee tracking.",
  },
  {
    slot: "Partner Academy #2",
    academyName: "Partner Multi-Branch Club (Pending Publication)",
    person: "Academy Director (Pending Consent)",
    location: "India",
    review:
      "Verified customer feedback slot reserved for published multi-branch operations and role-based access experience.",
  },
  {
    slot: "Partner Academy #3",
    academyName: "Partner Training Institute (Pending Publication)",
    person: "Head Coach / Administrator (Pending Consent)",
    location: "India",
    review:
      "Verified review slot reserved for published experience across match scorecards, tournament standings, and mobile app usage.",
  },
];

export default function VerifiedReviewsSection() {
  return (
    <section className="saas-section saas-section--white" id="reviews">
      <div className="saas-container">
        <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
          <span className="saas-eyebrow">Customer Testimonials</span>
          <h2 className="saas-h2">What Academy Owners Say About <em>CST Sports.</em></h2>
          <p className="saas-lead mb-3">
            We publish only genuine, verified reviews from academy owners and head coaches using CST Sports MIS.
          </p>

          <div
            className="d-inline-flex align-items-center gap-2 px-3 py-2 rounded-3"
            style={{
              background: "#FFF7ED",
              border: "1px solid #FED7AA",
              color: "#9A3412",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            <Info size={16} className="flex-shrink-0" />
            <span>
              Development Placeholder: Genuine customer testimonials are currently being collected with signed academy consent. No unverified ratings or fabricated reviews are displayed.
            </span>
          </div>
        </div>

        <div className="row g-4">
          {PLACEHOLDER_SLOTS.map((item) => (
            <div key={item.slot} className="col-lg-4">
              <div
                className="saas-card h-100 d-flex flex-column justify-content-between"
                style={{ borderStyle: "dashed", borderColor: "#CBD5E1" }}
              >
                <div>
                  <div className="d-flex align-items-center justify-content-between mb-3">
                    <span
                      className="badge rounded-pill"
                      style={{
                        background: "#F1F5F9",
                        color: "#475569",
                        fontSize: "11px",
                        fontWeight: 700,
                        padding: "5px 10px",
                      }}
                    >
                      {item.slot} • Placeholder
                    </span>
                    <MessageSquareQuote size={18} color="#94A3B8" />
                  </div>

                  <p
                    style={{
                      fontSize: "14px",
                      lineHeight: "1.65",
                      color: "#687487",
                      fontStyle: "italic",
                      marginBottom: "18px",
                    }}
                  >
                    &ldquo;{item.review}&rdquo;
                  </p>
                </div>

                <div
                  className="pt-3 d-flex align-items-center gap-3"
                  style={{ borderTop: "1px solid #E3EAF3" }}
                >
                  <div
                    style={{
                      width: "44px",
                      height: "44px",
                      borderRadius: "10px",
                      background: "#F1F5F9",
                      color: "#10243A",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                    aria-label="Academy logo placeholder"
                  >
                    <Building2 size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "13.5px",
                        fontWeight: 700,
                        color: "#142238",
                      }}
                    >
                      {item.academyName}
                    </div>
                    <div style={{ fontSize: "12px", color: "#687487" }}>
                      {item.person}
                    </div>
                    <div
                      className="d-inline-flex align-items-center gap-1"
                      style={{ fontSize: "11.5px", color: "#073F3A", fontWeight: 600 }}
                    >
                      <MapPin size={11} />
                      <span>{item.location}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="text-center mt-4">
          <Link href="/contact#demo-form" className="saas-btn saas-btn--outline">
            Partner Academy? Share Verified Feedback
          </Link>
        </div>
      </div>
    </section>
  );
}
