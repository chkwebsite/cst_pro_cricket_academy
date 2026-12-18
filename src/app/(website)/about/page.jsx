import Link from "next/link";
import PageHeader from "../components/layout/PageHeader";
import {
  Building2,
  Users,
  CreditCard,
  Calendar,
  ShieldCheck,
  Layers,
  Trophy,
  Activity,
  CheckCircle2,
  Zap,
  BarChart3,
  Lock,
  ArrowRight,
  Sparkles,
  Server,
  Clock,
  UserCheck,
} from "lucide-react";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title:
    "About CST Sports — Cricket Academy Management Software India & Sports Academy Management System",
  description:
    "Discover CST Sports — Cricket Academy Software India built as an all-in-one Cricket Academy Management Software, Sports Academy Management System, Sports Club Management Software, and Sports Fee Management Software.",
  path: "/about",
  keywords: [
    "Sports Academy MIS Platform",
    "Multi Tenant Cricket Academy SaaS",
    "Player and Admission Management",
    "12 Month Fee Collection Matrix",
    "Batch and Attendance Engine",
    "Ground Booking and Scorecard System",
    "CST Sports Platform",
  ],
  ogTitle:
    "About CST Sports — Cricket Academy Management Software & Sports Academy Management System India",
  ogDescription:
    "Cricket Academy Software India unifying Sports Club Management Software, Sports Fee Management Software, player batches, ground bookings & match scorecards.",
  twitterDescription:
    "All-in-one Cricket Academy Management Software, Sports Academy Management System, Sports Club Management Software & Sports Fee Management Software in India.",
});

const MODULE_PILLARS = [
  {
    icon: Users,
    title: "Player & Admission Lifecycle",
    desc: "Complete digital student enrollment, official admission numbers, age-group categorization, parent contact records, and read-only official profiles.",
  },
  {
    icon: Calendar,
    title: "Batch & Attendance Engine",
    desc: "Real-time batch capacity controls, morning/evening slot scheduling, coach assignments, and quick daily digital roll-call attendance.",
  },
  {
    icon: CreditCard,
    title: "12-Month Fee Collection Matrix",
    desc: "End-to-end fee tracking across months with clear paid, partial, and overdue statuses, automated digital receipts, and cash/UPI reconciliations.",
  },
  {
    icon: Trophy,
    title: "Ground Booking & Scorecards",
    desc: "Instant turf pitch slot reservation with automated conflict resolution, tournament bracket tracking, and live match batting/bowling scorecards.",
  },
];

const STAKEHOLDER_ROLES = [
  {
    role: "Academy Admin & Directors",
    tagline: "Total Governance & Multi-Branch Oversight",
    desc: "Oversee all academy branches, monitor daily fee collections, manage staff and coaches, track grounds, and configure organizational master data.",
    features: ["Branch & Ground Management", "12-Month Financial Matrix", "Staff & Coach Allocations", "Academy SaaS Subscriptions"],
  },
  {
    role: "Coaches & Fitness Trainers",
    tagline: "Batch Rosters & Player Development",
    desc: "Access dedicated coach workspaces to review enrolled players, mark batch attendance, organize 1:1 training drills, and monitor players with fee dues.",
    features: ["Assigned Batch Rosters", "Daily Attendance Marking", "1:1 Training Schedules", "Player Dues Insights"],
  },
  {
    role: "Accounts & Financial Staff",
    tagline: "Seamless Payment Operations",
    desc: "Generate instant PDF receipts, record multi-mode fee payments (Cash, UPI, NEFT, Cheque), monitor collection trends, and audit outstanding dues.",
    features: ["Digital Fee Invoices", "Multi-Mode Payment Logging", "Monthly Collection Matrices", "Audit Trails & History"],
  },
  {
    role: "Players & Parents",
    tagline: "Dedicated Player Dashboard",
    desc: "Cadets and parents get dedicated, mobile-friendly portals to view enrolled batches, verify attendance records, check match fixtures, and review fee receipts.",
    features: ["Personal Attendance Record", "Match & Fixture Scorecards", "Official Digital Receipts", "Primary Academy Details"],
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        title="About CST Sports Platform"
        eyebrow="The SaaS Academy Management Cloud"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="About Us"
      />

      {/* Our Story / Platform Origin */}
      <section className="section">
        <div className="container split">
          <div
            className="media ratio-43"
            style={{ borderRadius: "26px", boxShadow: "var(--shadow)" }}
            data-reveal="left"
          >
            <img
              src="/assets/img/about-1.jpg"
              alt="CST Sports Academy Management System in action"
              loading="lazy"
              width="1000"
              height="670"
            />
          </div>
          <div className="prose" data-reveal="right">
            <span className="eyebrow">Our Vision &amp; Platform</span>
            <h2 className="title">
              THE OPERATING SYSTEM FOR <em>MODERN SPORTS ACADEMIES</em>
            </h2>
            <p>
              Traditional cricket academies and sports clubs have long struggled with paper admission registers, manual cash diaries, untracked monthly fee dues, and conflicting ground bookings.
            </p>
            <p>
              <strong>CST Sports</strong> was engineered to solve this challenge. Built as a cloud-native <strong>Cricket Academy Management Software</strong> and <strong>Sports Academy Management System</strong>, it stands out as reliable <strong>Cricket Academy Software India</strong> academies and sports organizations depend on — combining <strong>Sports Club Management Software</strong> and automated <strong>Sports Fee Management Software</strong> in one secure workspace.
            </p>
            <p>
              Whether operating a single coaching facility or managing multi-city branch networks, CST Sports provides academy owners, coaches, and administrators with the tools to run professional, scalable, and data-driven sports organizations.
            </p>
          </div>
        </div>
      </section>

      {/* Architectural Capabilities Spotlight */}
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container grid grid--2">
          <figure className="card" style={{ margin: 0, overflow: "hidden" }} data-reveal>
            <div className="media ratio-43">
              <img
                src="/assets/img/about-2.jpg"
                alt="Structured batch coaching and player progress monitoring"
                loading="lazy"
                width="1000"
                height="746"
              />
            </div>
            <figcaption style={{ padding: "24px 28px" }}>
              <div className="d-flex align-items-center gap-2 mb-2 text-primary fw-bold small">
                <Building2 size={16} />
                <span>Multi-Tenant Architecture</span>
              </div>
              <b style={{ fontSize: "1.15rem" }}>Multi-Branch Data Isolation</b>
              <p style={{ color: "var(--muted)", fontSize: "14px", marginTop: "8px", lineHeight: "1.6" }}>
                Strict tenant isolation guarantees that each academy and branch operates with complete data confidentiality. Branch admins manage local operations, while academy directors maintain centralized control.
              </p>
            </figcaption>
          </figure>

          <figure className="card" style={{ margin: 0, overflow: "hidden", "--d": 1 }} data-reveal>
            <div className="media ratio-43">
              <img
                src="/assets/img/about-3.jpg"
                alt="Coach guiding young cricketer with performance metrics"
                loading="lazy"
                width="1000"
                height="746"
              />
            </div>
            <figcaption style={{ padding: "24px 28px" }}>
              <div className="d-flex align-items-center gap-2 mb-2 text-danger fw-bold small">
                <CreditCard size={16} />
                <span>Smart Financial Intelligence</span>
              </div>
              <b style={{ fontSize: "1.15rem" }}>12-Month Program Fee Matrix</b>
              <p style={{ color: "var(--muted)", fontSize: "14px", marginTop: "8px", lineHeight: "1.6" }}>
                Say goodbye to missed dues. Our real-time matrix visualizes paid, partial, and overdue fees for every student month-by-month, complete with instant PDF receipts and automated collection logging.
              </p>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Platform Pillars / Core Modules */}
      <section className="section section--cream" id="modules">
        <div className="container">
          <div className="section-head" data-reveal>
            <span className="eyebrow">Platform Capabilities</span>
            <h2 className="title">
              BUILT FOR <em>ACADEMY EXCELLENCE</em>
            </h2>
            <p className="lead text-muted" style={{ maxWidth: "680px", margin: "0 auto" }}>
              Everything your coaching academy, club, or sports institution needs to run smoothly every single day.
            </p>
          </div>
          <div className="grid grid--4">
            {MODULE_PILLARS.map((m, idx) => {
              const IconComp = m.icon;
              return (
                <div className="feature" data-reveal style={{ "--d": idx }} key={idx}>
                  <div className="feature__icon" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <IconComp size={24} />
                  </div>
                  <h3>{m.title}</h3>
                  <p>{m.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Multi-Role Stakeholder Workspaces */}
      <section className="section section--dark" id="roles">
        <div className="container">
          <div className="section-head" data-reveal>
            <span className="eyebrow">Dedicated Experiences</span>
            <h2 className="title">
              DESIGNED FOR <em>EVERY STAKEHOLDER</em>
            </h2>
            <p className="lead text-white-50" style={{ maxWidth: "680px", margin: "0 auto" }}>
              Customized role-based interfaces with precise permissions for administrators, coaches, accountants, and cadets.
            </p>
          </div>

          <div className="row g-4">
            {STAKEHOLDER_ROLES.map((st, idx) => (
              <div key={idx} className="col-12 col-md-6">
                <div
                  className="card p-4 p-md-5 rounded-4 d-flex flex-column justify-content-between h-100"
                  data-reveal
                  style={{
                    "--d": idx,
                    background: "rgba(255, 255, 255, 0.06)",
                    backgroundColor: "rgba(255, 255, 255, 0.06)",
                    border: "1px solid rgba(255, 255, 255, 0.14)",
                    boxShadow: "0 12px 32px rgba(0, 0, 0, 0.18)",
                  }}
                >
                  <div>
                    <div className="d-flex align-items-center justify-content-between mb-3">
                      <span
                        className="badge px-3 py-2 rounded-pill"
                        style={{
                          background: "rgba(0, 188, 212, 0.16)",
                          color: "#5ee6d0",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          letterSpacing: "0.06em",
                        }}
                      >
                        {st.role}
                      </span>
                      <span className="font-monospace small" style={{ color: "rgba(255, 255, 255, 0.55)" }}>
                        0{idx + 1}
                      </span>
                    </div>
                    <h3 className="fw-bold text-white mb-2" style={{ fontSize: "1.3rem" }}>
                      {st.tagline}
                    </h3>
                    <p className="mb-4" style={{ fontSize: "0.92rem", lineHeight: 1.65, color: "rgba(255, 255, 255, 0.78)" }}>
                      {st.desc}
                    </p>
                  </div>

                  <div className="pt-3" style={{ borderTop: "1px solid rgba(255, 255, 255, 0.14)" }}>
                    <span
                      className="text-uppercase small fw-bold d-block mb-2"
                      style={{ fontSize: "0.7rem", letterSpacing: "0.08em", color: "rgba(255, 255, 255, 0.6)" }}
                    >
                      Key Modules
                    </span>
                    <div className="row g-2">
                      {st.features.map((f, i) => (
                        <div
                          key={i}
                          className="col-sm-6 d-flex align-items-center gap-2 small"
                          style={{ fontSize: "0.82rem", color: "rgba(255, 255, 255, 0.85)" }}
                        >
                          <CheckCircle2 size={14} style={{ color: "#5ee6d0", flexShrink: 0 }} />
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Enterprise Security & Cloud Guarantees */}
      <section className="section" id="security">
        <div className="container">
          <div className="section-head" data-reveal>
            <span className="eyebrow">Cloud Infrastructure</span>
            <h2 className="title">
              ENTERPRISE <em>RELIABILITY &amp; TRUST</em>
            </h2>
            <p className="lead">
              Rest easy knowing your academy&apos;s data, financial records, and student rosters are protected by modern cloud engineering.
            </p>
          </div>

          <div className="grid grid--3">
            <div className="card feature" data-reveal style={{ "--d": 0, background: "#fff", padding: "32px 24px" }}>
              <div className="feature__icon" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Server size={24} />
              </div>
              <h3>99.9% Cloud Uptime</h3>
              <p>Reliable cloud infrastructure with automated database backups, 256-bit SSL encryption, and high availability.</p>
            </div>

            <div className="card feature" data-reveal style={{ "--d": 1, background: "#fff", padding: "32px 24px" }}>
              <div className="feature__icon" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Clock size={24} />
              </div>
              <h3>5-Day Grace Period</h3>
              <p>Built-in expiration safeguards ensuring your daily academy sessions and pitch bookings proceed smoothly without sudden cut-offs.</p>
            </div>

            <div className="card feature" data-reveal style={{ "--d": 2, background: "#fff", padding: "32px 24px" }}>
              <div className="feature__icon" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Zap size={24} />
              </div>
              <h3>Zero Hardware Overhead</h3>
              <p>100% web &amp; mobile responsive cloud application. Access your academy from any desktop, laptop, tablet, or smartphone without installations.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Call to Action: Subscription Plans & Demo */}
      <section className="section section--dark" style={{ background: "linear-gradient(135deg, #062f38 0%, #0a4a55 100%)", color: "#ffffff", padding: "75px 0" }}>
        <div className="container text-center" data-reveal="zoom">
          <div className="d-inline-flex p-3 rounded-circle bg-white text-primary mb-3 shadow">
            <Sparkles size={28} />
          </div>
          <h2 className="title text-white mb-2">
            Ready to Digitize Your <em>Sports Academy?</em>
          </h2>
          <p className="text-white-50 mb-4" style={{ maxWidth: "620px", margin: "0 auto", fontSize: "1.05rem" }}>
            Join forward-thinking sports academies across India. Pick a flexible SaaS subscription plan or speak with our platform onboarding team today.
          </p>
          <div className="d-flex flex-wrap gap-3 justify-content-center">
            <Link
              href="/price"
              className="btn btn-light fw-bold px-4 py-2.5 rounded-pill shadow-sm d-inline-flex align-items-center gap-2 text-dark"
            >
              <span>View SaaS Plans &amp; Pricing</span>
              <ArrowRight size={16} />
            </Link>
            <Link
              href="/contact"
              className="btn btn-outline-light fw-bold px-4 py-2.5 rounded-pill d-inline-flex align-items-center gap-2"
            >
              <span>Schedule Live Demo</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
