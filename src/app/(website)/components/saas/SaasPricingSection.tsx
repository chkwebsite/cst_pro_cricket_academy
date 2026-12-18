"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Star, ArrowRight, PhoneCall } from "lucide-react";
import type { VerifiedSubscriptionPlan } from "@/app/components/lib/public-platform-data";

type BillingOption = "monthly" | "quarterly" | "half_yearly" | "yearly";

const BILLING_LABELS: { key: BillingOption; label: string; months: number }[] = [
  { key: "monthly", label: "Monthly", months: 1 },
  { key: "quarterly", label: "Quarterly", months: 3 },
  { key: "half_yearly", label: "Half-Yearly", months: 6 },
  { key: "yearly", label: "Yearly", months: 12 },
];

function formatInr(val: number) {
  return `₹${Number(val).toLocaleString("en-IN")}`;
}

export default function SaasPricingSection({
  plans,
}: {
  plans: VerifiedSubscriptionPlan[];
}) {
  const [selectedBilling, setSelectedBilling] = useState<BillingOption>("monthly");

  const paidByMonths = new Map<number, VerifiedSubscriptionPlan>();
  let freeTrialPlan: VerifiedSubscriptionPlan | null = null;
  for (const p of plans) {
    if (p.price === 0) {
      freeTrialPlan = p;
    } else {
      paidByMonths.set(p.duration_months, p);
    }
  }

  const monthlyPlan = paidByMonths.get(1);
  const quarterlyPlan = paidByMonths.get(3);
  const halfYearlyPlan = paidByMonths.get(6);
  const yearlyPlan = paidByMonths.get(12);

  const activeDurationMonths =
    BILLING_LABELS.find((b) => b.key === selectedBilling)?.months ?? 1;
  const activeDbPlan = paidByMonths.get(activeDurationMonths) || monthlyPlan;

  const tiers = [
    {
      name: "STARTER",
      audience: "For Small & Single-Branch Academies",
      badge: freeTrialPlan ? "Starts with 1-Month Free Trial (₹0)" : "Monthly Core Plan",
      recommended: false,
      planRef:
        selectedBilling === "monthly" && freeTrialPlan
          ? freeTrialPlan
          : monthlyPlan,
      priceText:
        selectedBilling === "monthly" && freeTrialPlan
          ? `${formatInr(freeTrialPlan.price)} Free Trial, then ${formatInr(monthlyPlan?.price ?? 999)}`
          : formatInr(monthlyPlan?.price ?? 999),
      periodText: "/ 1 month",
      summary:
        monthlyPlan?.description ||
        "Essential academy digitalization with player admissions, attendance & fees.",
      features: monthlyPlan?.features?.length
        ? monthlyPlan.features
        : [
            "Full Player Management",
            "Branch & Batch Management",
            "Player Attendance Tracking",
            "Fee Collection Matrix",
          ],
      ctaLabel: "Start Free Trial",
      ctaHref: "/register",
    },
    {
      name: "PROFESSIONAL",
      audience: "For Growing Multi-Batch Academies",
      badge: "Recommended",
      recommended: true,
      planRef:
        selectedBilling === "half_yearly"
          ? halfYearlyPlan
          : selectedBilling === "quarterly"
          ? quarterlyPlan
          : selectedBilling === "yearly"
          ? yearlyPlan
          : halfYearlyPlan || quarterlyPlan,
      priceText: formatInr(
        (selectedBilling === "quarterly"
          ? quarterlyPlan?.price
          : selectedBilling === "yearly"
          ? yearlyPlan?.price
          : halfYearlyPlan?.price) ?? 4999
      ),
      periodText:
        selectedBilling === "quarterly"
          ? "/ 3 months"
          : selectedBilling === "yearly"
          ? "/ 12 months"
          : "/ 6 months",
      summary:
        (selectedBilling === "quarterly"
          ? quarterlyPlan?.description
          : halfYearlyPlan?.description) ||
        "Complete multi-branch operations, fee matrix analytics & tournament tools.",
      features: (
        selectedBilling === "quarterly"
          ? quarterlyPlan?.features
          : halfYearlyPlan?.features
      )?.length
        ? selectedBilling === "quarterly"
          ? quarterlyPlan!.features
          : halfYearlyPlan!.features
        : [
            "Multi-Branch & Multi-Coach Support",
            "Player Program Fees Matrix",
            "Staff & Salary Management",
            "Priority Support",
          ],
      ctaLabel: "Choose Plan & Onboard",
      ctaHref: "/price",
    },
    {
      name: "ENTERPRISE",
      audience: "For Large & Multi-Branch Academies",
      badge: "Annual Coverage",
      recommended: false,
      planRef: yearlyPlan || activeDbPlan,
      priceText: yearlyPlan ? formatInr(yearlyPlan.price) : "Custom Quote",
      periodText: yearlyPlan ? "/ 12 months" : "",
      summary:
        yearlyPlan?.description ||
        "Full-year academy license with dedicated onboarding & multi-city governance.",
      features: yearlyPlan?.features?.length
        ? yearlyPlan.features
        : [
            "Everything in Half Yearly Plan",
            "Dedicated Account Manager",
            "Custom Academy Branding & Reports",
            "5-Day Grace Period on Expiry",
          ],
      ctaLabel: "Contact Sales",
      ctaHref: "/contact#demo-form",
    },
  ];

  return (
    <section className="saas-section" id="pricing">
      <div className="saas-container">
        <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
          <span className="saas-eyebrow">Verified DB Subscription Plans</span>
          <h2 className="saas-h2">Simple &amp; Flexible Pricing for <em>Every Academy.</em></h2>
          <p className="saas-lead mb-4">
            Transparent pricing loaded directly from our active subscription configuration—choose Monthly, Quarterly, Half-Yearly, or Yearly billing with a 1-Month Free Trial.
          </p>

          {/* Billing Cycle Toggle */}
          <div
            className="d-inline-flex flex-wrap justify-content-center gap-2 p-2 rounded-4"
            style={{ background: "#FFFFFF", border: "1px solid #E3EAF3" }}
            role="group"
            aria-label="Billing Cycle Toggle"
          >
            {BILLING_LABELS.map((opt) => {
              const active = selectedBilling === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedBilling(opt.key)}
                  style={{
                    border: "none",
                    borderRadius: "10px",
                    padding: "8px 16px",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer",
                    background: active ? "#10243A" : "transparent",
                    color: active ? "#FFFFFF" : "#142238",
                    transition: "all 0.18s ease",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 Plan Tier Cards backed by real cst_subscription_plans */}
        <div className="row g-4 align-items-stretch mb-5">
          {tiers.map((tier) => (
            <div key={tier.name} className="col-lg-4">
              <div
                style={{
                  height: "100%",
                  background: tier.recommended ? "#10243A" : "#FFFFFF",
                  color: tier.recommended ? "#FFFFFF" : "#142238",
                  border: tier.recommended
                    ? "2px solid #FF6B35"
                    : "1px solid #E3EAF3",
                  borderRadius: "20px",
                  padding: "30px 26px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  boxShadow: tier.recommended
                    ? "0 24px 50px -16px rgba(16, 36, 58, 0.35)"
                    : "0 8px 26px -14px rgba(16, 36, 58, 0.08)",
                }}
              >
                <div>
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: 800,
                        letterSpacing: "0.09em",
                        color: tier.recommended ? "#FFAD8F" : "#FF6B35",
                      }}
                    >
                      {tier.name}
                    </span>
                    <span
                      className="badge rounded-pill"
                      style={{
                        background: tier.recommended
                          ? "#FF6B35"
                          : "rgba(7, 63, 58, 0.08)",
                        color: tier.recommended ? "#FFFFFF" : "#073F3A",
                        padding: "6px 11px",
                        fontSize: "11px",
                        fontWeight: 700,
                      }}
                    >
                      {tier.recommended && <Star size={11} className="me-1" />}
                      {tier.badge}
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: "13px",
                      color: tier.recommended ? "#D2DCE8" : "#687487",
                      marginBottom: "14px",
                    }}
                  >
                    {tier.audience}
                  </div>

                  <div className="d-flex align-items-baseline flex-wrap gap-2 mb-3">
                    <span style={{ fontSize: "28px", fontWeight: 800 }}>
                      {tier.priceText}
                    </span>
                    <span
                      style={{
                        fontSize: "13px",
                        color: tier.recommended ? "#B9C7D8" : "#687487",
                      }}
                    >
                      {tier.periodText}
                    </span>
                  </div>

                  <p
                    style={{
                      fontSize: "13.5px",
                      lineHeight: "1.6",
                      color: tier.recommended ? "#CBD5E1" : "#687487",
                      marginBottom: "20px",
                    }}
                  >
                    {tier.summary}
                  </p>

                  <ul className="list-unstyled d-grid gap-2 mb-4">
                    {tier.features.map((feat) => (
                      <li
                        key={feat}
                        className="d-flex align-items-start gap-2"
                        style={{
                          fontSize: "13.5px",
                          color: tier.recommended ? "#F1F5F9" : "#142238",
                        }}
                      >
                        <Check
                          size={16}
                          color={tier.recommended ? "#5EE6D0" : "#073F3A"}
                          className="flex-shrink-0 mt-1"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="d-grid gap-2">
                  <Link
                    href={tier.ctaHref}
                    className={`saas-btn w-100 ${
                      tier.recommended ? "saas-btn--primary" : "saas-btn--navy"
                    }`}
                  >
                    <span>{tier.ctaLabel}</span>
                    <ArrowRight size={15} />
                  </Link>
                  <Link
                    href="/contact#demo-form"
                    className={`saas-btn w-100 ${
                      tier.recommended
                        ? "saas-btn--outlineLight"
                        : "saas-btn--outline"
                    }`}
                  >
                    <PhoneCall size={14} />
                    <span>Contact Sales</span>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Exact Database Plan Comparison Table */}
        {plans.length > 0 && (
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E3EAF3",
              borderRadius: "16px",
              padding: "24px",
            }}
          >
            <h3 className="saas-h3 mb-3">
              Official Billing Cycle Comparison (Live Subscription Database)
            </h3>
            <div className="table-responsive">
              <table className="table align-middle mb-0" style={{ fontSize: "13.5px" }}>
                <thead>
                  <tr style={{ background: "#F7F9FC", color: "#10243A" }}>
                    <th>Plan Name</th>
                    <th>Duration</th>
                    <th>Price (INR)</th>
                    <th>Included Modules &amp; Highlights</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((p) => (
                    <tr key={p.id}>
                      <td className="fw-bold text-dark">{p.plan_name}</td>
                      <td>
                        {p.duration_months} month{p.duration_months > 1 ? "s" : ""}
                      </td>
                      <td className="fw-bold" style={{ color: "#073F3A" }}>
                        {formatInr(p.price)}
                      </td>
                      <td className="text-muted">
                        {p.features.slice(0, 3).join(" • ") || p.description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
