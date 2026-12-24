import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  XCircle,
  Building2,
  ShieldCheck,
  UserPlus,
  LayoutDashboard,
  Sparkles,
  Lock,
  Server,
  KeyRound,
  Database,
  Layers,
  Trophy,
} from "lucide-react";
import {
  buildFaqSchema,
  createWebsiteMetadata,
} from "./components/lib/seo";
import {
  BEFORE_AFTER_COMPARISON,
  HOW_IT_WORKS_STEPS,
  MULTI_BRANCH_CAPABILITIES,
  SAAS_FAQS,
  SECURITY_PILLARS,
} from "./data/platformData";
import { BLOG_ARTICLES } from "./data/blogData";
import {
  getVerifiedPlatformStats,
  getVerifiedSubscriptionPlans,
} from "@/app/components/lib/public-platform-data";
import StatsSection from "./components/home/StatsSection";
import AppDownloadButtons from "./components/app-download/AppDownloadButtons";
import FeatureCardsGrid from "./components/saas/FeatureCardsGrid";
import SolutionsCardsGrid from "./components/saas/SolutionsCardsGrid";
import MisPreviewShowcase from "./components/saas/MisPreviewShowcase";
import MobileAppShowcaseSection from "./components/saas/MobileAppShowcaseSection";
import SaasPricingSection from "./components/saas/SaasPricingSection";
import VerifiedReviewsSection from "./components/saas/VerifiedReviewsSection";
import BlogPreviewGrid from "./components/saas/BlogPreviewGrid";
import SaasFaqSection from "./components/saas/SaasFaqSection";
import DemoEnquiryForm from "./components/saas/DemoEnquiryForm";

export const dynamic = "force-dynamic";

export const metadata = createWebsiteMetadata({
  title: {
    absolute: "CST Sports MIS – Cricket Academy Management Software & Sports ERP",
  },
  description:
    "Cloud Cricket Academy Management Software, Cricket ERP & Sports Management System for player admissions, 12-month fee tracking, attendance, grounds, matches & tournaments.",
  path: "/",
  keywords: [
    "Cricket Academy Management Software",
    "Cricket Academy Software",
    "Cricket Academy Management System",
    "Cricket Academy MIS",
    "Sports Academy Management Software",
    "Sports Management System",
    "Cricket ERP",
    "Sports ERP",
    "Academy Fee Management Software",
    "Cricket Ground Management",
    "Cricket Match Management Software",
    "Cricket Tournament Management Software",
  ],
  ogTitle: "CST Sports MIS – Cricket Academy Management Software & Sports ERP",
  ogDescription:
    "Run your academy on CST Sports MIS: streamline player admissions, 12-month fees, match fees, digital attendance, own & external grounds, scorecards, and tournaments.",
  twitterTitle: "CST Sports MIS – Cricket Academy Management Software & Sports ERP",
  twitterDescription:
    "Cloud Cricket Academy MIS, Cricket ERP, and Sports Management System for Indian cricket and multi-sport academies.",
});

const SECURITY_ICONS = [KeyRound, Lock, Building2, Server, ShieldCheck, Database];
const STEP_ICONS = [Sparkles, UserPlus, LayoutDashboard];

export default async function HomePage() {
  const [verifiedStats, verifiedPlans] = await Promise.all([
    getVerifiedPlatformStats(),
    getVerifiedSubscriptionPlans(),
  ]);

  const faqSchema = buildFaqSchema(SAAS_FAQS);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      {/* 5. HERO SECTION */}
      <section
        className="saas-section saas-section--dark"
        style={{ paddingTop: "64px", paddingBottom: "76px" }}
      >
        <div className="saas-container">
          <div className="row g-5 align-items-center">
            <div className="col-lg-6">
              <span className="saas-eyebrow">
                Cricket Academy Management Software &amp; Sports ERP
              </span>
              <h1 className="saas-h1">
                RUN YOUR CRICKET &amp; SPORTS ACADEMY <em>SMARTER.</em>
              </h1>
              <p className="saas-lead mb-4">
                One cloud Cricket Academy MIS to manage players, admissions, 12-month fees, batch attendance, coaches, own &amp; external grounds, matches, and tournaments.
              </p>

              <div className="saas-hero-cta-group mb-3">
                <Link href="/contact#demo-form" className="saas-btn saas-btn--primary">
                  <span>Book a Free Demo</span>
                  <ArrowRight size={16} />
                </Link>
                <Link href="/features" className="saas-btn saas-btn--outlineLight">
                  <span>Explore Features</span>
                </Link>
              </div>

              <div className="mb-3">
                <AppDownloadButtons variant="hero" />
              </div>

              <div
                className="d-flex flex-wrap gap-3 pt-2"
                style={{ fontSize: "13px", color: "#D2DCE8" }}
              >
                <span className="d-inline-flex align-items-center gap-1">
                  <CheckCircle2 size={15} color="#5EE6D0" /> 1-Month Free Trial
                </span>
                <span className="d-inline-flex align-items-center gap-1">
                  <CheckCircle2 size={15} color="#5EE6D0" /> Multi-Branch Ready
                </span>
                <span className="d-inline-flex align-items-center gap-1">
                  <CheckCircle2 size={15} color="#5EE6D0" /> Web + Flutter Android App
                </span>
              </div>
            </div>

            {/* Hero Software Interface Preview + Sports Photography */}
            <div className="col-lg-6">
              <div
                style={{
                  background: "#FFFFFF",
                  borderRadius: "20px",
                  overflow: "hidden",
                  border: "1px solid rgba(255,255,255,0.16)",
                  boxShadow: "0 30px 64px -18px rgba(0,0,0,0.45)",
                  color: "#142238",
                }}
              >
                <div
                  style={{
                    background: "#0B1726",
                    color: "#FFFFFF",
                    padding: "12px 18px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: "12px",
                  }}
                >
                  <span className="fw-bold d-inline-flex align-items-center gap-2">
                    <LayoutDashboard size={15} color="#FF6B35" />
                    CST Sports Cloud MIS Preview
                  </span>
                  <span style={{ color: "#5EE6D0", fontWeight: 600 }}>
                    Role-Based Multi-Tenant Workspace
                  </span>
                </div>

                <div className="p-3 p-sm-4">
                  <div className="row g-3 align-items-center">
                    <div className="col-sm-6">
                      <div
                        style={{
                          borderRadius: "14px",
                          overflow: "hidden",
                          aspectRatio: "4 / 3",
                        }}
                      >
                        <img
                          src="/assets/img/about-1.jpg"
                          alt="Cricket academy coaching operations synchronized with CST Sports MIS"
                          width={640}
                          height={480}
                          fetchPriority="high"
                          decoding="async"
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            display: "block",
                          }}
                        />
                      </div>
                    </div>

                    <div className="col-sm-6 d-grid gap-2">
                      <div
                        style={{
                          background: "#F7F9FC",
                          border: "1px solid #E3EAF3",
                          borderRadius: "12px",
                          padding: "10px 12px",
                        }}
                      >
                        <div style={{ fontSize: "11px", color: "#687487", fontWeight: 600 }}>
                          12-Month Fee Matrix
                        </div>
                        <div style={{ fontSize: "13.5px", color: "#073F3A", fontWeight: 700 }}>
                          Invoices, Dues &amp; Receipts
                        </div>
                      </div>
                      <div
                        style={{
                          background: "#F7F9FC",
                          border: "1px solid #E3EAF3",
                          borderRadius: "12px",
                          padding: "10px 12px",
                        }}
                      >
                        <div style={{ fontSize: "11px", color: "#687487", fontWeight: 600 }}>
                          Admissions &amp; Attendance
                        </div>
                        <div style={{ fontSize: "13.5px", color: "#142238", fontWeight: 700 }}>
                          Batches, Coaches &amp; Staff
                        </div>
                      </div>
                      <div
                        style={{
                          background: "#FFF7ED",
                          border: "1px solid #FED7AA",
                          borderRadius: "12px",
                          padding: "10px 12px",
                        }}
                      >
                        <div style={{ fontSize: "11px", color: "#9A3412", fontWeight: 600 }}>
                          Match &amp; Tournament Engine
                        </div>
                        <div style={{ fontSize: "13.5px", color: "#142238", fontWeight: 700 }}>
                          Live Scorecards &amp; NRR Tables
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. TRUST & STATISTICS SECTION (Verified Live MySQL Metrics Only) */}
      <StatsSection initialStats={verifiedStats} />

      {/* 7. ABOUT US SECTION */}
      <section className="saas-section saas-section--white" id="about-us">
        <div className="saas-container">
          <div className="row g-5 align-items-center">
            <div className="col-lg-6">
              <div
                style={{
                  borderRadius: "20px",
                  overflow: "hidden",
                  border: "1px solid #E3EAF3",
                  boxShadow: "0 20px 44px -18px rgba(16, 36, 58, 0.16)",
                }}
              >
                <img
                  src="/assets/img/about-1.jpg"
                  alt="CST Sports Academy Management Software guiding cricket academy coaching operations"
                  width={800}
                  height={536}
                  loading="lazy"
                  decoding="async"
                  style={{ width: "100%", height: "auto", display: "block" }}
                />
              </div>
            </div>

            <div className="col-lg-6">
              <span className="saas-eyebrow">About CST Sports</span>
              <h2 className="saas-h2">
                Empowering Sports Academies <em>Through Technology.</em>
              </h2>
              <p className="saas-lead mb-3" style={{ fontSize: "15.5px" }}>
                CST Sports is an Indian Sports Technology company delivering a cloud-based{" "}
                <strong>Sports Academy Management System</strong> built around the day-to-day realities of academies, coaches, and sports clubs.
              </p>
              <p style={{ fontSize: "14.5px", color: "#687487", lineHeight: "1.7", marginBottom: "18px" }}>
                Academy owners frequently lose operational clarity to manual registers, scattered chat sheets, delayed monthly fee reminders, conflicting turf bookings, and untracked staff attendance. CST Sports replaces fragmented workflows with one centralized MySQL-backed web portal and Flutter mobile app.
              </p>

              <div className="row g-3 mb-4">
                <div className="col-sm-6">
                  <div
                    className="p-3 h-100 rounded-4"
                    style={{ background: "#F7F9FC", border: "1px solid #E3EAF3" }}
                  >
                    <h3 className="saas-h3" style={{ fontSize: "15px" }}>
                      Our Vision
                    </h3>
                    <p style={{ fontSize: "13px", color: "#687487", margin: 0, lineHeight: "1.6" }}>
                      Equip every academy and sports club in India with affordable, enterprise-grade digital governance.
                    </p>
                  </div>
                </div>
                <div className="col-sm-6">
                  <div
                    className="p-3 h-100 rounded-4"
                    style={{ background: "#F7F9FC", border: "1px solid #E3EAF3" }}
                  >
                    <h3 className="saas-h3" style={{ fontSize: "15px" }}>
                      Our Mission
                    </h3>
                    <p style={{ fontSize: "13px", color: "#687487", margin: 0, lineHeight: "1.6" }}>
                      Give coaches and owners back their time by automating admissions, 12-month fee collection, attendance, and scoring.
                    </p>
                  </div>
                </div>
              </div>

              <Link href="/about" className="saas-btn saas-btn--navy">
                <span>Read Full Platform Story</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. SOFTWARE FEATURES SECTION (15 Features) */}
      <section className="saas-section" id="features">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
            <span className="saas-eyebrow">15 Core MIS Capabilities</span>
            <h2 className="saas-h2">Everything Your Sports <em>Academy Needs.</em></h2>
            <p className="saas-lead">
              Every module works inside one integrated Sports Academy Management Software—and upcoming features like automated WhatsApp alerts are clearly labeled.
            </p>
          </div>

          <FeatureCardsGrid />

          <div className="d-flex flex-wrap justify-content-center gap-3 mt-5">
            <Link href="/features" className="saas-btn saas-btn--navy">
              <span>Explore Detailed Feature Specifications</span>
              <ArrowRight size={16} />
            </Link>
            <Link href="/price" className="saas-btn saas-btn--outline">
              <span>Compare Subscription Plans</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 9. SOLUTIONS SECTION */}
      <section className="saas-section saas-section--white" id="solutions">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
            <span className="saas-eyebrow">Tailored For Sports Organizations</span>
            <h2 className="saas-h2">One Platform for Every <em>Sports Academy.</em></h2>
            <p className="saas-lead">
              Configure CST Sports MIS around your sport, campus footprint, and coaching workflows without claiming unsupported sport modules.
            </p>
          </div>

          <SolutionsCardsGrid />
        </div>
      </section>

      {/* 10 & 11. PLAYER & ACADEMY + MATCH & TOURNAMENT SHOWCASE */}
      <section className="saas-section" id="showcase">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "780px" }}>
            <span className="saas-eyebrow">Interactive Platform Walkthrough</span>
            <h2 className="saas-h2">
              Manage Matches. Organize Tournaments. <em>Track Performance.</em>
            </h2>
            <p className="saas-lead">
              Switch between live implemented CST Sports MIS workflows across Player Records, Admission Tracking, 12-Month Fee Collections, Attendance, Coaches, Matches &amp; Tournament Standings.
            </p>
          </div>

          <MisPreviewShowcase />

          <div className="row g-4 mt-3">
            <div className="col-md-6">
              <div className="saas-card h-100 d-flex align-items-start gap-3">
                <span
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "12px",
                    background: "rgba(7, 63, 58, 0.1)",
                    color: "#073F3A",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Layers size={20} />
                </span>
                <div>
                  <h3 className="saas-h3">
                    Player, Admission &amp; Fee Synchronization
                  </h3>
                  <p style={{ fontSize: "13.5px", color: "#687487", margin: 0, lineHeight: "1.65" }}>
                    Enquiry approvals create admission profiles cleanly, generate program fee rows across 12 months, and assign student logins automatically.
                  </p>
                </div>
              </div>
            </div>

            <div className="col-md-6">
              <div className="saas-card h-100 d-flex align-items-start gap-3">
                <span
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "12px",
                    background: "rgba(255, 107, 53, 0.12)",
                    color: "#FF6B35",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Trophy size={20} />
                </span>
                <div>
                  <h3 className="saas-h3">
                    Matches, Squads &amp; Tournament Standings
                  </h3>
                  <p style={{ fontSize: "13.5px", color: "#687487", margin: 0, lineHeight: "1.65" }}>
                    Enforce 11-player squad validation before match scoring, track innings targets, and sync fixtures &amp; NRR points tables to the public website.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="d-flex flex-wrap justify-content-center gap-3 mt-4">
            <Link href="/matches" className="saas-btn saas-btn--outline">
              <span>Live Match Scorecards</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/tournaments" className="saas-btn saas-btn--outline">
              <span>Tournaments &amp; NRR Tables</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/ground-booking" className="saas-btn saas-btn--outline">
              <span>Ground Slot Booking</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/academies" className="saas-btn saas-btn--outline">
              <span>Partner Academies</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* 12. MULTI-BRANCH MANAGEMENT */}
      <section className="saas-section saas-section--white" id="multi-branch">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
            <span className="saas-eyebrow">Multi-Tenant Architecture</span>
            <h2 className="saas-h2">
              Manage Multiple Academy Branches <em>From One Dashboard.</em>
            </h2>
            <p className="saas-lead">
              Scale across campuses with centralized oversight while giving every Branch Admin an isolated local workspace.
            </p>
          </div>

          <div className="row g-4">
            {MULTI_BRANCH_CAPABILITIES.map((item, idx) => (
              <div key={item.title} className="col-md-6 col-lg-4">
                <div className="saas-card h-100">
                  <div className="d-flex align-items-center justify-content-between mb-3">
                    <span
                      style={{
                        width: "36px",
                        height: "36px",
                        borderRadius: "10px",
                        background: "#10243A",
                        color: "#FFFFFF",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "13px",
                        fontWeight: 800,
                      }}
                    >
                      0{idx + 1}
                    </span>
                    <Building2 size={18} color="#073F3A" />
                  </div>
                  <h3 className="saas-h3">{item.title}</h3>
                  <p style={{ fontSize: "13.5px", color: "#687487", lineHeight: "1.65", margin: 0 }}>
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center mt-4">
            <Link
              href="/branches"
              className="d-inline-flex align-items-center gap-2 text-decoration-none fw-bold"
              style={{ fontSize: "14px", color: "#FF6B35" }}
            >
              <span>Explore Multi-Branch Campuses &amp; Directory</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* 13. MOBILE APPLICATION SHOWCASE */}
      <MobileAppShowcaseSection />

      {/* 14. BEFORE & AFTER CST SPORTS */}
      <section className="saas-section saas-section--white" id="comparison">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "700px" }}>
            <span className="saas-eyebrow">Why Digitize Now</span>
            <h2 className="saas-h2">Life Before vs. After <em>CST Sports MIS</em></h2>
            <p className="saas-lead">
              Compare fragmented manual administration against structured cloud operations.
            </p>
          </div>

          <div className="row g-4">
            <div className="col-lg-6">
              <div
                className="h-100 p-4 p-lg-5 rounded-4"
                style={{
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                }}
              >
                <div
                  className="fw-bold mb-3"
                  style={{ fontSize: "13px", letterSpacing: "0.08em", color: "#991B1B" }}
                >
                  WITHOUT CST SPORTS
                </div>
                <ul className="list-unstyled d-grid gap-3 mb-0">
                  {BEFORE_AFTER_COMPARISON.without.map((item) => (
                    <li
                      key={item}
                      className="d-flex align-items-start gap-2"
                      style={{ fontSize: "15px", color: "#7F1D1D", fontWeight: 500 }}
                    >
                      <XCircle size={19} color="#DC2626" className="flex-shrink-0 mt-1" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="col-lg-6">
              <div
                className="h-100 p-4 p-lg-5 rounded-4"
                style={{
                  background: "#ECFDF5",
                  border: "1px solid #A7F3D0",
                }}
              >
                <div
                  className="fw-bold mb-3"
                  style={{ fontSize: "13px", letterSpacing: "0.08em", color: "#065F46" }}
                >
                  WITH CST SPORTS
                </div>
                <ul className="list-unstyled d-grid gap-3 mb-0">
                  {BEFORE_AFTER_COMPARISON.withCst.map((item) => (
                    <li
                      key={item}
                      className="d-flex align-items-start gap-2"
                      style={{ fontSize: "15px", color: "#064E3B", fontWeight: 600 }}
                    >
                      <CheckCircle2 size={19} color="#059669" className="flex-shrink-0 mt-1" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 15. HOW CST SPORTS WORKS */}
      <section className="saas-section" id="how-it-works">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
            <span className="saas-eyebrow">Simple Onboarding</span>
            <h2 className="saas-h2">
              Get Your Academy Digitally Organized <em>In 3 Simple Steps.</em>
            </h2>
          </div>

          <div className="row g-4">
            {HOW_IT_WORKS_STEPS.map((item, idx) => {
              const Icon = STEP_ICONS[idx] || Sparkles;
              return (
                <div key={item.step} className="col-lg-4">
                  <div className="saas-card h-100 text-center p-4">
                    <div
                      className="d-inline-flex align-items-center justify-content-center mb-3"
                      style={{
                        width: "56px",
                        height: "56px",
                        borderRadius: "16px",
                        background: "#10243A",
                        color: "#FFFFFF",
                      }}
                    >
                      <Icon size={25} color="#FF6B35" />
                    </div>
                    <div
                      style={{
                        fontSize: "12px",
                        fontWeight: 800,
                        letterSpacing: "0.08em",
                        color: "#FF6B35",
                        marginBottom: "6px",
                      }}
                    >
                      STEP {item.step}
                    </div>
                    <h3 className="saas-h3">{item.title}</h3>
                    <p style={{ fontSize: "13.5px", color: "#687487", lineHeight: "1.65", margin: 0 }}>
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 16. SECURITY & DATA MANAGEMENT */}
      <section className="saas-section saas-section--white" id="security">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "700px" }}>
            <span className="saas-eyebrow">Implemented Safeguards</span>
            <h2 className="saas-h2">Your Academy <em>Data Matters.</em></h2>
            <p className="saas-lead">
              Built-in engineering safeguards protecting every academy tenant, player record, and fee transaction cleanly.
            </p>
          </div>

          <div className="row g-4">
            {SECURITY_PILLARS.map((sec, idx) => {
              const Icon = SECURITY_ICONS[idx % SECURITY_ICONS.length];
              return (
                <div key={sec.title} className="col-md-6 col-lg-4">
                  <div className="saas-card h-100">
                    <div className="d-flex align-items-center gap-3 mb-3">
                      <span
                        style={{
                          width: "40px",
                          height: "40px",
                          borderRadius: "10px",
                          background: "rgba(7, 63, 58, 0.1)",
                          color: "#073F3A",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={20} />
                      </span>
                      <h3 className="saas-h3 mb-0">{sec.title}</h3>
                    </div>
                    <p style={{ fontSize: "13.5px", color: "#687487", lineHeight: "1.65", margin: 0 }}>
                      {sec.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 17. PRICING SECTION (Live Subscription Config from MySQL) */}
      <SaasPricingSection plans={verifiedPlans} />

      {/* 18. ACADEMY TESTIMONIALS */}
      <VerifiedReviewsSection />

      {/* 19. BLOG & SEO CONTENT PREVIEW */}
      <section className="saas-section" id="blog-insights">
        <div className="saas-container">
          <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-5">
            <div style={{ maxWidth: "660px" }}>
              <span className="saas-eyebrow">Resources &amp; Playbooks</span>
              <h2 className="saas-h2 mb-2">
                Latest Insights for <em>Sports Academy Owners.</em>
              </h2>
              <p className="saas-lead">
                Practical guides on digital cricket academy management, fee structures, attendance, and multi-branch growth.
              </p>
            </div>
            <Link href="/blog" className="saas-btn saas-btn--outline">
              <span>View All {BLOG_ARTICLES.length} Articles</span>
              <ArrowRight size={15} />
            </Link>
          </div>

          <BlogPreviewGrid limit={4} />
        </div>
      </section>

      {/* 20. FAQ SECTION */}
      <SaasFaqSection />

      {/* 21. FINAL CALL TO ACTION */}
      <section className="saas-section saas-section--dark text-center">
        <div className="saas-container" style={{ maxWidth: "820px" }}>
          <span className="saas-eyebrow">Get Started Today</span>
          <h2 className="saas-h2">Ready to Transform Your <em>Sports Academy?</em></h2>
          <p className="saas-lead mb-4">
            Start managing your academy smarter with CST Sports.
          </p>
          <div className="saas-hero-cta-group saas-hero-cta-group--center">
            <Link href="/contact#demo-form" className="saas-btn saas-btn--primary">
              <span>Book a Free Demo</span>
              <ArrowRight size={16} />
            </Link>
            <Link href="/register" className="saas-btn saas-btn--outlineLight">
              <span>1-Month Free Trial</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 22. DEMO ENQUIRY FORM ON HOMEPAGE */}
      <section className="saas-section">
        <div className="saas-container" style={{ maxWidth: "920px" }}>
          <DemoEnquiryForm />
        </div>
      </section>
    </>
  );
}
