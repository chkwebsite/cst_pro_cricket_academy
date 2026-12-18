"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import PageHeader from "../components/layout/PageHeader";
import {
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Phone,
  Search,
  ArrowRight,
} from "lucide-react";
import { COMPANY_CONTACT, SAAS_FAQS } from "../data/platformData";

export default function FaqPage() {
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [openIdx, setOpenIdx] = useState(0);

  const categories = useMemo(
    () => ["ALL", ...Array.from(new Set(SAAS_FAQS.map((f) => f.category)))],
    []
  );

  const filteredFaqs = useMemo(() => {
    return SAAS_FAQS.filter((item) => {
      const matchesCat =
        selectedCategory === "ALL" || item.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.q.toLowerCase().includes(q) ||
        item.a.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

  return (
    <>
      <PageHeader
        title="Frequently Asked Questions"
        eyebrow="CST Sports MIS Help Center"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="FAQs"
      />

      <section className="saas-section">
        <div className="saas-container" style={{ maxWidth: "960px" }}>
          <div className="mb-4">
            <div className="input-group input-group-lg mb-3 shadow-sm">
              <span className="input-group-text bg-white border-end-0">
                <Search size={18} color="#687487" />
              </span>
              <input
                type="search"
                className="form-control border-start-0"
                placeholder="Search questions (multi-branch, fees, WhatsApp, mobile app, plans...)"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setOpenIdx(0);
                }}
              />
            </div>

            <div className="d-flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      setOpenIdx(0);
                    }}
                    className="btn btn-sm rounded-pill px-3 fw-semibold"
                    style={{
                      background: active ? "#10243A" : "#FFFFFF",
                      color: active ? "#FFFFFF" : "#142238",
                      border: "1px solid #E3EAF3",
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="d-grid gap-3 mb-5">
            {filteredFaqs.map((item, idx) => {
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
                      gap: "12px",
                      textAlign: "left",
                      fontSize: "15.5px",
                      fontWeight: 700,
                      color: "#142238",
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

          <div
            className="p-4 p-md-5 rounded-4 text-center text-white"
            style={{ background: "linear-gradient(135deg, #10243A 0%, #073F3A 100%)" }}
          >
            <h3 className="saas-h3 text-white mb-2">Still Have Specific Questions?</h3>
            <p style={{ fontSize: "14px", color: "#D2DCE8", marginBottom: "20px" }}>
              Speak with our team directly or request a personalized software demo.
            </p>
            <div className="d-flex flex-wrap justify-content-center gap-3">
              <Link href="/contact#demo-form" className="saas-btn saas-btn--primary">
                <span>Book a Free Demo</span>
                <ArrowRight size={15} />
              </Link>
              <a
                href={`tel:${COMPANY_CONTACT.phone.replace(/[^0-9+]/g, "")}`}
                className="saas-btn saas-btn--outlineLight"
              >
                <Phone size={15} />
                <span>Call {COMPANY_CONTACT.phone}</span>
              </a>
              <a
                href="https://wa.me/918285831503"
                target="_blank"
                rel="noopener noreferrer"
                className="saas-btn saas-btn--outlineLight"
              >
                <MessageCircle size={15} />
                <span>WhatsApp Support</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
