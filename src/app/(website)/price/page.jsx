"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  Check,
  PhoneCall,
  HelpCircle,
  Building2,
  UserCheck,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Headphones,
  X,
} from "lucide-react";
import { useUser } from "@/app/next_panel/components/UserContext";
import AcademyForm, { getEmptyAcademy, buildAcademyFormData } from "@/app/next_panel/academies/AcademyForm";
import styles from "./Price.module.css";

const PLAN_PRESETS = [
  {
    months: 1,
    isFree: true,
    durationLabel: "1 MONTH FREE",
    badgeText: "FREE TRIAL",
    badgeType: "free",
    title: "One Month Free",
    defaultPrice: 0,
    pricePeriod: "/ 1st month",
    defaultDesc: "1-month free trial with full academy management access — no payment required.",
    cardStyle: "cardFree",
    isLight: false,
    defaultFeatures: [
      "Full player management",
      "Branch & batch management",
      "Player attendance & performance tracking",
      "Fee collection & status matrix",
      "Ground booking & schedule management",
      "Matches & tournament scorecard",
      "5-day grace period on expiry",
    ],
  },
  {
    months: 1,
    isFree: false,
    durationLabel: "1 MONTH",
    title: "Monthly",
    defaultPrice: 999,
    pricePeriod: "/ month",
    defaultDesc: "Standard 1-month comprehensive academy management access with core features.",
    cardStyle: "cardStandard",
    isLight: false,
    defaultFeatures: [
      "Full player management",
      "Branch & batch management",
      "Player attendance & performance tracking",
      "Fee collection & status matrix",
      "Ground booking & schedule management",
      "Matches & tournament scorecard",
      "5-day grace period on expiry",
    ],
  },
  {
    months: 3,
    isFree: false,
    durationLabel: "3 MONTHS",
    title: "Quarterly",
    defaultPrice: 2499,
    pricePeriod: "/ 3 months",
    defaultDesc: "3-month subscription plan with cost savings and full academy operations.",
    cardStyle: "cardStandard",
    isLight: false,
    defaultFeatures: [
      "Everything in Monthly",
      "Multi-branch, multi-coach support",
      "Tournament standings & leaderboards",
      "Player program fees matrix",
      "5-day grace period on expiry",
    ],
  },
  {
    months: 6,
    isFree: false,
    durationLabel: "6 MONTHS",
    badgeText: "MOST POPULAR",
    badgeType: "popular",
    title: "Half yearly",
    defaultPrice: 4999,
    pricePeriod: "/ 6 months",
    defaultDesc: "6-month mid-term subscription package with premium operations and analytics.",
    cardStyle: "cardFeatured",
    isLight: true,
    defaultFeatures: [
      "Everything in Quarterly",
      "Priority customer support",
      "Advanced financial analytics",
      "Staff & salary management",
      "5-day grace period on expiry",
    ],
  },
  {
    months: 12,
    isFree: false,
    durationLabel: "12 MONTHS",
    badgeText: "BEST VALUE",
    badgeType: "bestValue",
    title: "Yearly",
    defaultPrice: 9999,
    pricePeriod: "/ 12 months",
    defaultDesc: "Full 1-year annual subscription plan offering maximum savings and unlimited operations.",
    cardStyle: "cardRedBorder",
    isLight: false,
    defaultFeatures: [
      "Everything in Half yearly",
      "Maximum annual cost savings",
      "Dedicated account manager",
      "Custom academy branding & reports",
      "5-day grace period on expiry",
    ],
  },
];

function formatRupee(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString("en-IN")}`;
}

function normalizeIndianPhoneDigits(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits;
}

function formatDisplayPhone(rawPhone) {
  const clean = String(rawPhone || "").trim();
  const digits = clean.replace(/\D/g, "");
  if (digits.length === 10) return `+91 ${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+91 ${digits.slice(2)}`;
  return clean || "+91 8285831503";
}

function toTelHref(rawPhone) {
  const fullDigits = normalizeIndianPhoneDigits(rawPhone);
  return fullDigits ? `tel:+${fullDigits}` : "tel:+918285831503";
}

function toWhatsAppHref(rawPhone, message) {
  const fullDigits = normalizeIndianPhoneDigits(rawPhone) || "918285831503";
  return `https://wa.me/${fullDigits}?text=${encodeURIComponent(message)}`;
}

function formatPlanTitle(title) {
  const clean = String(title || "").trim();
  if (!clean) return "Subscription Plan";
  return /\bplan\b/i.test(clean) ? clean : `${clean} Plan`;
}

function buildPlanCard(dbPlan, baseMonthlyPrice) {
  const months = Number(dbPlan.duration_months) || 1;
  const price = Number(dbPlan.price) || 0;
  const isFree = price === 0;

  const preset =
    PLAN_PRESETS.find((p) => p.months === months && Boolean(p.isFree) === isFree) ||
    PLAN_PRESETS.find((p) => !p.isFree && p.months === 1);

  const durationLabel = isFree
    ? `${months} MONTH${months > 1 ? "S" : ""} FREE`
    : preset?.durationLabel || `${months} MONTH${months > 1 ? "S" : ""}`;

  let subText = "Billed monthly";
  if (isFree) {
    subText = "Free trial · Instant academy & admin setup";
  } else if (months > 1) {
    const monthlyEquiv = Math.round(price / months);
    const normalCost = baseMonthlyPrice * months;
    const savings = normalCost > price ? Math.round(((normalCost - price) / normalCost) * 100) : 17;
    subText = `≈ ${formatRupee(monthlyEquiv)} / month · Save ${savings}%`;
  }

  return {
    id: dbPlan.id,
    isFromDb: true,
    isFree,
    months,
    durationLabel,
    badgeText: isFree ? "FREE TRIAL" : preset?.badgeText || null,
    badgeType: isFree ? "free" : preset?.badgeType || null,
    title: dbPlan.plan_name || preset?.title || `${months} Month Plan`,
    price,
    pricePeriod: isFree ? `/ ${months} month${months > 1 ? "s" : ""}` : preset?.pricePeriod || `/ ${months} months`,
    description: dbPlan.description || preset?.defaultDesc || "",
    cardStyle: isFree ? "cardFree" : preset?.cardStyle || "cardStandard",
    isLight: isFree ? false : Boolean(preset?.isLight),
    features:
      Array.isArray(dbPlan.features) && dbPlan.features.length > 0
        ? dbPlan.features
        : preset?.defaultFeatures || [],
    subText,
  };
}

export default function PricePage() {
  const { user } = useUser();
  const [plans, setPlans] = useState([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [showInquiryModal, setShowInquiryModal] = useState(false);
  const [superAdminContact, setSuperAdminContact] = useState({
    phone: "8285831503",
    alternatePhone: "9971109868",
  });

  // Free Plan -> Create Academy Modal State
  const [showCreateAcademyModal, setShowCreateAcademyModal] = useState(false);
  const [selectedFreePlan, setSelectedFreePlan] = useState(null);
  const [academyValues, setAcademyValues] = useState(getEmptyAcademy());
  const [academyLogoFile, setAcademyLogoFile] = useState(null);
  const [creatingAcademy, setCreatingAcademy] = useState(false);
  const [academyError, setAcademyError] = useState(null);
  const [createdResult, setCreatedResult] = useState(null);

  // Fetch registered Super Admin contact number
  useEffect(() => {
    let cancelled = false;

    async function loadSuperAdminContact() {
      try {
        const res = await fetch("/api/public/super-admin-contact");
        const json = await res.json();
        if (!cancelled && res.ok && json.success && json.data) {
          setSuperAdminContact({
            phone: json.data.phone || "8285831503",
            alternatePhone: json.data.alternate_phone || "9971109868",
          });
        }
      } catch {
        // Default fallback contact numbers already initialized
      }
    }

    loadSuperAdminContact();
    return () => {
      cancelled = true;
    };
  }, []);

  // Close paid-plan contact modal on Escape key & lock page scroll
  useEffect(() => {
    if (!showInquiryModal) return;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setShowInquiryModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showInquiryModal]);

  // Fetch live configured plans from database
  useEffect(() => {
    let cancelled = false;

    async function loadPlans() {
      setPlansLoading(true);
      try {
        const res = await fetch("/api/subscription-plans?status=1");
        const json = await res.json();

        if (!cancelled && res.ok && json.success && Array.isArray(json.data) && json.data.length > 0) {
          const dbPlans = json.data;
          const paidMonthlyPlan =
            dbPlans.find((p) => Number(p.duration_months) === 1 && Number(p.price) > 0) || { price: 999 };
          const baseMonthlyPrice = Number(paidMonthlyPlan.price) || 999;

          const cards = dbPlans.map((dbPlan) => buildPlanCard(dbPlan, baseMonthlyPrice));
          setPlans(cards);
          return;
        }
      } catch (err) {
        console.warn("Using preset subscription plans:", err?.message);
      } finally {
        if (!cancelled) {
          setPlansLoading(false);
        }
      }

      // Fallback preset
      if (!cancelled) {
        const fallback = PLAN_PRESETS.map((preset, index) => {
          let subText = "Billed monthly";
          if (preset.isFree) {
            subText = "Free trial · Instant academy & admin setup";
          } else if (preset.months > 1) {
            const monthlyEquiv = Math.round(preset.defaultPrice / preset.months);
            subText = `≈ ${formatRupee(monthlyEquiv)} / month · Save 17%`;
          }
          return {
            ...preset,
            id: `preset-${index}`,
            isFromDb: false,
            price: preset.defaultPrice,
            description: preset.defaultDesc,
            features: preset.defaultFeatures,
            subText,
          };
        });
        setPlans(fallback);
      }
    }

    loadPlans();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleOpenInquiry = (plan) => {
    setSelectedPlan(plan);
    setShowInquiryModal(true);
  };

  const handleOpenFreeAcademyModal = (plan) => {
    setSelectedFreePlan(plan);
    setAcademyValues(getEmptyAcademy());
    setAcademyLogoFile(null);
    setAcademyError(null);
    setCreatedResult(null);
    setShowCreateAcademyModal(true);
  };

  const handleCreateFreeAcademy = async (e) => {
    e.preventDefault();
    setCreatingAcademy(true);
    setAcademyError(null);

    try {
      const formData = buildAcademyFormData(academyValues, academyLogoFile);
      if (selectedFreePlan?.isFromDb && selectedFreePlan?.id) {
        formData.append("plan_id", String(selectedFreePlan.id));
      }

      const res = await fetch("/api/public/register-academy", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        if (json?.errors) {
          setAcademyError({ errors: json.errors });
        } else {
          setAcademyError(json?.message || "Failed to create academy. Please check your details.");
        }
        return;
      }

      setCreatedResult(json.data);
    } catch (err) {
      setAcademyError(err?.message || "Failed to create academy.");
    } finally {
      setCreatingAcademy(false);
    }
  };

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.container}>
        {/* Top Hero Section */}
        <div className={styles.heroHeader}>
          <div className={styles.pillBadge}>
            <Sparkles className={styles.pillIcon} />
            <span>Cricket Academy Software India • Sports Academy Management System</span>
          </div>

          <h1 className={styles.mainHeading}>
            Simple plans for every <br />
            <span className={styles.highlightText}>academy &amp; sports club</span>
          </h1>

          <p className={styles.subHeading}>
            All-in-one Cricket Academy Management Software, Sports Club Management Software, and automated Sports Fee
            Management Software — player admissions, attendance, 12-month fee matrices, ground slots &amp; live scorecards.
          </p>
        </div>

        {/* Pricing Cards Grid / Loading State */}
        {plansLoading ? (
          <div role="status" aria-live="polite" aria-label="Loading subscription plans">
            <div className={styles.loadingBar}>
              <span className={styles.loadingSpinner} aria-hidden="true" />
              <span>Loading subscription plans...</span>
            </div>
            <div className={styles.pricingGrid}>
              {[0, 1, 2, 3, 4].map((idx) => (
                <div key={idx} className={styles.skeletonCard} aria-hidden="true">
                  <div className="d-flex justify-content-between align-items-center">
                    <div className={styles.skeletonLine} style={{ width: "42%", height: "14px" }} />
                    <div className={styles.skeletonLine} style={{ width: "28%", height: "20px", borderRadius: "50px" }} />
                  </div>
                  <div className={styles.skeletonLine} style={{ width: "68%", height: "26px" }} />
                  <div className={styles.skeletonLine} style={{ width: "100%", height: "13px" }} />
                  <div className={styles.skeletonLine} style={{ width: "85%", height: "13px", marginBottom: "8px" }} />
                  <div className={styles.skeletonLine} style={{ width: "55%", height: "36px" }} />
                  <div className={styles.skeletonLine} style={{ width: "75%", height: "12px", marginBottom: "8px" }} />
                  <div className={styles.skeletonLine} style={{ width: "100%", height: "42px", borderRadius: "8px", marginBottom: "10px" }} />
                  <div className={styles.divider} style={{ marginBottom: "8px" }} />
                  {[0, 1, 2, 3, 4].map((fIdx) => (
                    <div key={fIdx} className={styles.skeletonLine} style={{ width: `${92 - fIdx * 6}%`, height: "13px" }} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : (
        <div className={styles.pricingGrid}>
          {plans.map((plan) => {
            const isLight = plan.isLight;

            return (
              <div
                key={plan.id}
                className={`${styles.pricingCard} ${styles[plan.cardStyle]}`}
              >
                {/* Top Bar with Duration & Optional Badge */}
                <div className={styles.cardTopBar}>
                  <span
                    className={`${styles.durationLabel} ${
                      isLight ? styles.durationLabelLight : ""
                    }`}
                  >
                    {plan.durationLabel}
                  </span>

                  {plan.badgeText && (
                    <span
                      className={
                        plan.badgeType === "popular"
                          ? styles.badgePopular
                          : plan.badgeType === "free"
                          ? styles.badgeFree
                          : styles.badgeBestValue
                      }
                    >
                      {plan.badgeText}
                    </span>
                  )}
                </div>

                {/* Plan Title */}
                <h3
                  className={`${styles.planTitle} ${
                    isLight ? styles.planTitleLight : ""
                  }`}
                >
                  {plan.title}
                </h3>

                {/* Plan Description */}
                <p
                  className={`${styles.planDesc} ${
                    isLight ? styles.planDescLight : ""
                  }`}
                >
                  {plan.description}
                </p>

                {/* Price Block */}
                <div className={styles.priceBlock}>
                  <div className={styles.priceRow}>
                    <span
                      className={`${styles.priceAmount} ${
                        isLight ? styles.priceAmountLight : ""
                      }`}
                    >
                      {plan.isFree ? "FREE" : formatRupee(plan.price)}
                    </span>
                    <span
                      className={`${styles.pricePeriod} ${
                        isLight ? styles.pricePeriodLight : ""
                      }`}
                    >
                      {plan.pricePeriod}
                    </span>
                  </div>

                  <div
                    className={`${styles.priceSubText} ${
                      isLight
                        ? styles.priceSubYellow
                        : plan.isFree || plan.months > 1
                        ? styles.priceSubGreen
                        : ""
                    }`}
                  >
                    {plan.subText}
                  </div>
                </div>

                {/* CTA Action Button */}
                {plan.isFree ? (
                  <button
                    type="button"
                    onClick={() => handleOpenFreeAcademyModal(plan)}
                    className={`${styles.btnAction} ${styles.btnActionFree}`}
                  >
                    <span>Create Free Academy</span>
                    <ArrowRight size={15} />
                  </button>
                ) : user?.isSuperAdmin ? (
                  <Link
                    href="/next_panel/academy-subscriptions"
                    className={`${styles.btnAction} ${
                      isLight ? styles.btnActionRed : ""
                    }`}
                  >
                    <span>Assign in Panel</span>
                    <ArrowRight size={15} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenInquiry(plan)}
                    className={`${styles.btnAction} ${
                      isLight ? styles.btnActionRed : ""
                    }`}
                  >
                    <span>Get started</span>
                    <ArrowRight size={15} />
                  </button>
                )}

                {/* Divider */}
                <div
                  className={`${styles.divider} ${
                    isLight ? styles.dividerLight : ""
                  }`}
                />

                {/* Included Features Section */}
                <div
                  className={`${styles.includedHeading} ${
                    isLight ? styles.includedHeadingLight : ""
                  }`}
                >
                  WHAT&apos;S INCLUDED
                </div>

                <ul className={styles.featuresList}>
                  {(plan.features || []).map((feat, idx) => (
                    <li
                      key={idx}
                      className={`${styles.featureItem} ${
                        isLight ? styles.featureItemLight : ""
                      }`}
                    >
                      <span
                        className={`${styles.checkIcon} ${
                          isLight ? styles.checkIconLight : ""
                        }`}
                      >
                        ✓
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        )}

        {/* Footer Notes Under Cards */}
        <div className={styles.footerNotes}>
          <span className={styles.noteItem}>All plans include a 5-day grace period on expiry</span>
          <span className={styles.noteItem}>No hidden fees</span>
          <span className={styles.noteItem}>Savings shown against the monthly plan</span>
        </div>

        {/* Optional FAQ Section */}
        <div style={{ maxWidth: "860px", margin: "90px auto 30px" }}>
          <div className="text-center mb-4">
            <span
              className="text-uppercase fw-bold"
              style={{ color: "#d7263d", fontSize: "0.78rem", letterSpacing: "0.08em" }}
            >
              Frequently Asked Questions
            </span>
            <h2 className="saas-h2 mt-1">
              Got Questions About <em>Academy Subscriptions?</em>
            </h2>
          </div>

          <div className="d-flex flex-column gap-3">
            {[
              {
                q: "How does the Academy-Wise SaaS subscription work?",
                a: "Each sports academy registered on our platform is assigned an independent subscription plan (One Month Free, Monthly, Quarterly, Half-Yearly, or Yearly). Start instantly with the 1-month free trial or contact Super Admin to upgrade.",
              },
              {
                q: "What happens when our academy subscription reaches its expiry date?",
                a: "A 5-day grace period is automatically activated. During the grace period, academy admins, coaches, and staff can continue using all modules while receiving friendly reminders to renew. After the grace period expires, non-player access is temporarily paused, while enrolled players maintain read-only access to view their match stats and fee receipts.",
              },
              {
                q: "Can we upgrade our plan from Monthly to Yearly at any time?",
                a: "Yes! You can upgrade your subscription at any time. When you renew or upgrade to a longer duration plan, the new validity period seamlessly extends from your current end date without losing any operational records.",
              },
              {
                q: "Can each branch within our academy have separate access?",
                a: "Yes. Our platform includes built-in Tenant Isolation. Branch Admins only see batches, grounds, coaches, and players assigned to their branch, while Academy Admins have a bird's-eye view of all branches under their organization.",
              },
            ].map((faq, idx) => (
              <div
                key={idx}
                className="p-4 rounded-4 bg-white border border-light-subtle shadow-sm"
              >
                <h6 className="fw-bold text-dark d-flex align-items-center gap-2 mb-2">
                  <HelpCircle size={18} className="text-primary flex-shrink-0" />
                  <span>{faq.q}</span>
                </h6>
                <p className="text-muted small mb-0 ps-4">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom CTA Card */}
        <div
          className="rounded-4 p-5 text-center text-white my-5 shadow"
          style={{ background: "#062f38" }}
        >
          <h3 className="fw-bold text-white mb-2">Ready to Upgrade Your Academy?</h3>
          <p className="text-white-50 mb-4" style={{ maxWidth: "580px", margin: "0 auto" }}>
            Connect with our academy onboarding specialists today. We will set up your academy profile, import existing
            player data, and get your coaching staff up and running in minutes.
          </p>
          <div className="d-flex flex-wrap gap-3 justify-content-center">
            <a
              href={toTelHref(superAdminContact.phone)}
              className="btn btn-light fw-bold px-4 py-2.5 rounded-pill shadow-sm d-inline-flex align-items-center gap-2 text-dark"
            >
              <PhoneCall size={16} />
              <span>Call: {formatDisplayPhone(superAdminContact.phone)}</span>
            </a>
            <Link
              href="/contact"
              className="btn btn-outline-light fw-bold px-4 py-2.5 rounded-pill d-inline-flex align-items-center gap-2"
            >
              <span>Contact Us</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>

      {/* Create Academy Modal (Triggered by Free Plan) */}
      {showCreateAcademyModal && selectedFreePlan && (
        <div
          className="modal show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.65)", zIndex: 1055 }}
        >
          <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div
              className="modal-content rounded-4 border-0 shadow-lg overflow-hidden"
            >
              <div className="modal-header border-bottom p-4" style={{ background: "#062f38", color: "#ffffff" }}>
                <div className="d-flex align-items-center gap-3">
                  <div className="rounded-3 bg-success bg-opacity-25 p-2 text-success-emphasis d-flex align-items-center justify-content-center">
                    <Building2 size={22} className="text-white" />
                  </div>
                  <div>
                    <span
                      className="small text-white-50 text-uppercase fw-bold"
                      style={{ fontSize: "0.7rem", letterSpacing: "0.06em" }}
                    >
                      Free Trial Academy Registration
                    </span>
                    <h5 className="modal-title fw-bold text-white mb-0">
                      Create Your Academy ({selectedFreePlan.title})
                    </h5>
                    <span className="small text-info fw-semibold">
                      1 Month Free Trial · Instant Academy Admin Account Setup
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowCreateAcademyModal(false)}
                  disabled={creatingAcademy}
                />
              </div>

              <div className="modal-body p-4">
                {createdResult ? (
                  <div className="py-3">
                    <div className="text-center mb-4">
                      <div className="rounded-circle bg-success text-white d-inline-flex p-3 mb-3 shadow">
                        <Check size={32} strokeWidth={3} />
                      </div>
                      <h4 className="fw-bold text-dark mb-1">Academy &amp; Admin Account Created!</h4>
                      <p className="text-muted small mb-0">
                        Your academy <strong>{createdResult.academy?.academy_name}</strong> is live with{" "}
                        <strong>{createdResult.subscription?.plan_name}</strong>.
                      </p>
                    </div>

                    <div className="row g-3 mb-4">
                      <div className="col-md-6">
                        <div className="p-3 rounded-3 bg-light border h-100">
                          <div className="d-flex align-items-center gap-2 mb-2 text-dark fw-bold small">
                            <UserCheck size={16} className="text-success" />
                            <span>Academy Admin Account</span>
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Name:</strong> {createdResult.admin?.name}
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Login Email:</strong> {createdResult.admin?.email}
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Appointment No:</strong>{" "}
                            <span className="font-monospace fw-semibold text-dark">
                              {createdResult.admin?.appointment_no}
                            </span>
                          </div>
                          <div className="small text-secondary">
                            <strong>Role:</strong> {createdResult.admin?.user_type}
                          </div>
                        </div>
                      </div>

                      <div className="col-md-6">
                        <div className="p-3 rounded-3 bg-light border h-100">
                          <div className="d-flex align-items-center gap-2 mb-2 text-dark fw-bold small">
                            <ShieldCheck size={16} className="text-primary" />
                            <span>Subscription Details</span>
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Academy Code:</strong>{" "}
                            <span className="font-monospace">{createdResult.academy?.academy_code}</span>
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Plan:</strong> {createdResult.subscription?.plan_name} (FREE)
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Valid From:</strong> {createdResult.subscription?.start_date}
                          </div>
                          <div className="small text-secondary">
                            <strong>Valid Till:</strong> {createdResult.subscription?.end_date}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="d-flex flex-wrap justify-content-center gap-2">
                      <Link
                        href="/login?tab=academy"
                        className="btn btn-primary px-4 py-2 rounded-pill fw-semibold d-inline-flex align-items-center gap-2"
                      >
                        <span>Sign In as Academy Admin</span>
                        <ArrowRight size={15} />
                      </Link>
                      <button
                        type="button"
                        className="btn btn-outline-secondary px-4 py-2 rounded-pill"
                        onClick={() => setShowCreateAcademyModal(false)}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                ) : (
                  <AcademyForm
                    formId="freeAcademyForm"
                    values={academyValues}
                    onChange={setAcademyValues}
                    onSubmit={handleCreateFreeAcademy}
                    error={academyError}
                    loading={creatingAcademy}
                    onLogoFileChange={setAcademyLogoFile}
                    hideStatus={true}
                    showAdminPassword={true}
                  />
                )}
              </div>

              {!createdResult && (
                <div className="modal-footer border-top px-4 py-3 bg-light">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setShowCreateAcademyModal(false)}
                    disabled={creatingAcademy}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="freeAcademyForm"
                    className="btn btn-success fw-semibold px-4 d-inline-flex align-items-center gap-2"
                    disabled={creatingAcademy}
                  >
                    {creatingAcademy ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status"></span>
                        <span>Creating Academy &amp; Admin...</span>
                      </>
                    ) : (
                      <>
                        <span>Create Academy &amp; Admin Account</span>
                        <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Paid Plan Onboarding Contact Modal (For All Paid Plans) */}
      {showInquiryModal && selectedPlan && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="paidPlanContactModalTitle"
          onClick={() => setShowInquiryModal(false)}
        >
          <div
            className={styles.modalDialog}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div className={styles.modalHeaderLeft}>
                <div className={styles.modalIconBox}>
                  <Headphones size={22} />
                </div>
                <div>
                  <span className={styles.modalEyebrow}>
                    Academy Subscription Activation Desk
                  </span>
                  <h5 id="paidPlanContactModalTitle" className={styles.modalTitle}>
                    {formatPlanTitle(selectedPlan.title)} — {formatRupee(selectedPlan.price)}{" "}
                    {selectedPlan.pricePeriod}
                  </h5>
                  <span className={styles.modalSubMeta}>{selectedPlan.subText}</span>
                </div>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                aria-label="Close modal"
                onClick={() => setShowInquiryModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className={styles.modalBody}>
              <h6 className={styles.modalIntroTitle}>
                Activate Your Academy Under the {formatPlanTitle(selectedPlan.title)}
              </h6>
              <p className={styles.modalIntroDesc}>
                Paid subscription plans are activated directly by our{" "}
                <strong>Super Admin Onboarding Team</strong> to ensure verified academy setup,
                multi-branch provisioning, data migration support, and official subscription
                billing. Contact us on either number below for instant activation.
              </p>

              <div className={styles.contactCardsGrid}>
                <div className={styles.contactCardPrimary}>
                  <div>
                    <span className={styles.contactPillPrimary}>
                      Primary · Super Admin
                    </span>
                    <div className={styles.contactLabel}>Registered Official Number</div>
                    <div className={styles.contactNumber}>
                      {formatDisplayPhone(superAdminContact.phone)}
                    </div>
                  </div>
                  <div className={styles.contactBtnRow}>
                    <a
                      href={toTelHref(superAdminContact.phone)}
                      className={styles.callPrimaryBtn}
                    >
                      <PhoneCall size={14} />
                      <span>Call Now</span>
                    </a>
                    <a
                      href={toWhatsAppHref(
                        superAdminContact.phone,
                        `Hello, I would like to activate the ${formatPlanTitle(
                          selectedPlan.title
                        )} (${formatRupee(selectedPlan.price)} ${
                          selectedPlan.pricePeriod
                        }) subscription plan for my cricket academy.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.whatsappBtn}
                    >
                      <i className="bi bi-whatsapp"></i>
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>

                <div className={styles.contactCardAlt}>
                  <div>
                    <span className={styles.contactPillAlt}>
                      Alternate · Onboarding Desk
                    </span>
                    <div className={styles.contactLabel}>Alternate Contact Number</div>
                    <div className={styles.contactNumber}>
                      {formatDisplayPhone(superAdminContact.alternatePhone)}
                    </div>
                  </div>
                  <div className={styles.contactBtnRow}>
                    <a
                      href={toTelHref(superAdminContact.alternatePhone)}
                      className={styles.callAltBtn}
                    >
                      <PhoneCall size={14} />
                      <span>Call Alternate</span>
                    </a>
                    <a
                      href={toWhatsAppHref(
                        superAdminContact.alternatePhone,
                        `Hello, I would like to activate the ${formatPlanTitle(
                          selectedPlan.title
                        )} (${formatRupee(selectedPlan.price)} ${
                          selectedPlan.pricePeriod
                        }) subscription plan for my cricket academy.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.whatsappBtn}
                    >
                      <i className="bi bi-whatsapp"></i>
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </div>

              <div className={styles.assuranceBox}>
                <div className={styles.assuranceHeading}>
                  What Happens When You Connect With Us
                </div>
                <div className={styles.assuranceGrid}>
                  <div className={styles.assuranceItem}>
                    <CheckCircle2 size={16} className="text-success flex-shrink-0 mt-0.5" />
                    <div>
                      <strong>Instant Provisioning</strong>
                      Academy tenant, branches &amp; admin login go live within minutes.
                    </div>
                  </div>
                  <div className={styles.assuranceItem}>
                    <CheckCircle2 size={16} className="text-success flex-shrink-0 mt-0.5" />
                    <div>
                      <strong>Guided Onboarding</strong>
                      Setup help for coaching programs, batches, staff &amp; fee matrices.
                    </div>
                  </div>
                  <div className={styles.assuranceItem}>
                    <CheckCircle2 size={16} className="text-success flex-shrink-0 mt-0.5" />
                    <div>
                      <strong>5-Day Grace Protection</strong>
                      Official invoice with zero hidden fees &amp; renewal grace buffer.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <div className={styles.supportHours}>
                <Clock size={14} />
                <span>Support Hours: Mon – Sat, 9:00 AM – 8:00 PM IST</span>
              </div>
              <div className={styles.modalFooterActions}>
                {plans.some((p) => p.isFree) && (
                  <button
                    type="button"
                    className={styles.freeTrialSwitchBtn}
                    onClick={() => {
                      const free = plans.find((p) => p.isFree);
                      setShowInquiryModal(false);
                      if (free) handleOpenFreeAcademyModal(free);
                    }}
                  >
                    Start 1-Month Free Trial Instead
                  </button>
                )}
                <button
                  type="button"
                  className={styles.closeOutlineBtn}
                  onClick={() => setShowInquiryModal(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
