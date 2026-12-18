"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Users,
  CreditCard,
  CalendarCheck,
  Trophy,
  UserCog,
  TrendingUp,
  CheckCircle2,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Smartphone,
  Bell,
  Activity,
} from "lucide-react";
import { useAppDownloadModal } from "../app-download/AppDownloadModalContext";
import styles from "./PlatformShowcaseSection.module.css";

const CAPABILITIES = [
  {
    step: "01",
    icon: Users,
    title: "Player & Admission Management",
    desc: "Digitize player registrations, admission numbers, age groups & guardian portals with our Cricket Academy Management Software.",
    href: "/register",
    linkLabel: "Explore module",
  },
  {
    step: "02",
    icon: CreditCard,
    title: "Fees & Payment Tracking",
    desc: "Built-in Sports Fee Management Software featuring a 12-month fee collection matrix, instant receipts & overdue reminders.",
    href: "/price",
    linkLabel: "Explore module",
  },
  {
    step: "03",
    icon: CalendarCheck,
    title: "Attendance & Batches",
    desc: "Organize morning, evening & weekend batches, track coach assignments, and record daily player roll-call in seconds.",
    href: "/programs",
    linkLabel: "Explore module",
  },
  {
    step: "04",
    icon: Trophy,
    title: "Matches & Tournaments",
    desc: "Manage turf ground bookings, tournament pools, live ball-by-ball scorecards, and real-time Net Run Rate (NRR) tables.",
    href: "/tournaments",
    linkLabel: "Explore module",
  },
  {
    step: "05",
    icon: UserCog,
    title: "Coach & Staff Management",
    desc: "Run role-based permissions, branch isolation, staff attendance & payroll inside one Sports Club Management Software.",
    href: "/coaches",
    linkLabel: "Explore module",
  },
  {
    step: "06",
    icon: TrendingUp,
    title: "Real-Time Insights",
    desc: "Monitor multi-branch revenue, batch occupancy & athlete growth on Cricket Academy Software India leaders trust.",
    href: "/about",
    linkLabel: "Explore module",
  },
];

const ROLE_CARDS = [
  {
    tag: "FOR COACHES",
    title: "From nets to match day.",
    desc: "Access assigned batches, mark daily attendance, run 1-on-1 drills, and track match squad readiness from any device.",
    image: "/images/website/program-high-performance.jpg",
    alt: "Coach monitoring player net sessions in Sports Academy Management System",
    href: "/coaches",
  },
  {
    tag: "FOR PLAYERS & PARENTS",
    title: "Keep your team moving.",
    desc: "Check attendance records, monthly fee status, admin messages, notification alerts, and live match scores instantly.",
    image: "/assets/img/about-1.jpg",
    alt: "Players accessing schedules and updates through Cricket Academy Software India",
    href: "/login",
  },
  {
    tag: "FOR DIRECTORS",
    title: "One view across your academy.",
    desc: "Control multi-branch academies, Sports Fee Management Software ledgers, grounds, and pro store stock cleanly.",
    image: "/images/website/program-one-to-one.jpg",
    alt: "Academy directors overseeing operations on Sports Club Management Software",
    href: "/price",
  },
];

const TESTIMONIALS = [
  {
    quote:
      "We replaced four manual fee registers with CST Sports Fee Management Software. Our 12-month collection visibility improved within the first week.",
    initials: "RK",
    name: "Rajesh Kulkarni",
    role: "Academy Director • Pune",
  },
  {
    quote:
      "Having batch attendance, turf ground slots, and live tournament scorecards inside one Sports Academy Management System saves our coaching staff hours daily.",
    initials: "VS",
    name: "Vikram Singhania",
    role: "Head Coach • Gurugram",
  },
  {
    quote:
      "As a multi-branch club, CST is the cleanest Cricket Academy Software India has built for managing coaches, admissions, and parent communication.",
    initials: "AM",
    name: "Anirudh Mehta",
    role: "Club Operations Manager • Bengaluru",
  },
];

const SHOWCASE_FAQS = [
  {
    q: "What is CST Sports Cricket Academy Management Software?",
    a: "CST Sports is an all-in-one cloud Cricket Academy Management Software and Sports Academy Management System designed for Indian academies and clubs to manage players, batches, fees, coaches, grounds, matches, and tournaments.",
  },
  {
    q: "How is attendance and monthly fee tracking managed?",
    a: "Our Sports Fee Management Software includes a 12-Month Fee Collection Matrix tracking Paid, Partial, Due, and Overdue fees alongside one-tap daily batch attendance and instant digital receipts.",
  },
  {
    q: "Can multi-branch clubs use one Sports Club Management Software?",
    a: "Yes. Every branch runs with strict multi-tenant data isolation—Branch Admins oversee local operations while Academy Admins have full multi-branch visibility.",
  },
  {
    q: "Is there a mobile app for academy admins, coaches, and players?",
    a: "Yes! Our companion Android app syncs directly with the cloud portal for attendance, fees, grounds, live scorecards, and real-time player notifications.",
  },
  {
    q: "Can we start with a free trial before choosing a paid SaaS plan?",
    a: "Yes. Every academy can launch with a full-featured 1-month free trial (₹0) with zero lock-in, then upgrade anytime to Monthly, Quarterly, Half-Yearly, or Yearly plans.",
  },
];

export default function PlatformShowcaseSection() {
  const { openQrModal } = useAppDownloadModal();
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <div className={styles.wrapper} id="platform-overview">
      {/* 1. 6-Card Platform Capabilities Grid */}
      <section className={styles.capabilitiesBand}>
        <div className={styles.container}>
          <div className={styles.centerHead}>
            <span className={styles.eyebrow}>
              CRICKET ACADEMY MANAGEMENT SOFTWARE
            </span>
            <h2 className={styles.h2}>
              Everything your academy needs to move forward.
            </h2>
            <p className={styles.subtitle}>
              Purpose-built Sports Academy Management System bringing together
              admissions, Sports Club Management Software, and automated Sports
              Fee Management Software in India.
            </p>
          </div>

          <div className={styles.capGrid}>
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.step} className={styles.capCard}>
                  <div>
                    <div className={styles.capTop}>
                      <span className={styles.capIconBox}>
                        <Icon size={20} />
                      </span>
                      <span className={styles.capStep}>{item.step}</span>
                    </div>
                    <h3 className={styles.capTitle}>{item.title}</h3>
                    <p className={styles.capDesc}>{item.desc}</p>
                  </div>
                  <Link href={item.href} className={styles.actionLink}>
                    <span>{item.linkLabel}</span>
                    <ArrowRight size={14} />
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Split Showcase ("YOUR ACADEMY IN SYNC.") */}
      <section className={styles.syncBand}>
        <div className={styles.container}>
          <div className={styles.syncGrid}>
            <div className={styles.syncMediaWrap}>
              <div className={styles.syncPhotoCard}>
                <img
                  src="/images/uploads/grounds/Untitled-7.jpg"
                  alt="Floodlit cricket academy ground synchronized with CST Sports Academy Management System"
                  loading="lazy"
                />
                <div className={styles.syncPhotoOverlay}>
                  <span className={styles.syncPhotoMini}>YOUR ACADEMY</span>
                  <div className={styles.syncPhotoHeading}>IN SYNC.</div>
                </div>
              </div>

              <div className={styles.syncFloatBadge}>
                <span className={styles.syncFloatIcon}>
                  <Activity size={18} />
                </span>
                <div>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#0b1b2b",
                    }}
                  >
                    Season in sync
                  </div>
                  <div style={{ fontSize: "11px", color: "#64748b" }}>
                    Cloud MIS live across branches
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.syncCopy}>
              <span className={styles.eyebrow}>
                SPORTS ACADEMY MANAGEMENT SYSTEM
              </span>
              <h2 className={styles.h2}>
                Helping sports academies spend more time on what matters.
              </h2>
              <p>
                Running a modern academy involves juggling admissions, monthly
                fees, coaching batches, turf ground bookings, and tournament
                fixtures. As leading{" "}
                <strong>Cricket Academy Software India</strong> directors
                rely on, CST Sports brings every workflow into one digital hub.
              </p>
              <p>
                Our integrated <strong>Sports Club Management Software</strong>{" "}
                and <strong>Sports Fee Management Software</strong> cut admin
                paperwork so coaches focus on developing players.
              </p>

              <ul className={styles.checkList}>
                <li>
                  <CheckCircle2 size={17} color="#e51e3a" />
                  <span>Organize players, age groups &amp; match squads</span>
                </li>
                <li>
                  <CheckCircle2 size={17} color="#e51e3a" />
                  <span>
                    Automate attendance &amp; 12-month fee tracking
                  </span>
                </li>
                <li>
                  <CheckCircle2 size={17} color="#e51e3a" />
                  <span>Coordinate branches, grounds &amp; tournaments</span>
                </li>
              </ul>

              <Link href="/about" className={styles.actionLink}>
                <span>Learn our approach</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Three Stakeholder Photo Cards */}
      <section className={styles.rolesBand}>
        <div className={styles.container}>
          <div className={styles.centerHead}>
            <span className={styles.eyebrow}>
              SPORTS CLUB MANAGEMENT SOFTWARE
            </span>
            <h2 className={styles.h2}>
              A better way to manage every kind of academy.
            </h2>
            <p className={styles.subtitle}>
              Purpose-built role workspaces connecting coaches, players, parents,
              and multi-branch academy directors.
            </p>
          </div>

          <div className={styles.rolesGrid}>
            {ROLE_CARDS.map((card) => (
              <div key={card.tag} className={styles.roleCard}>
                <img src={card.image} alt={card.alt} loading="lazy" />
                <div className={styles.roleOverlay}>
                  <span className={styles.roleTag}>{card.tag}</span>
                  <h3 className={styles.roleTitle}>{card.title}</h3>
                  <p className={styles.roleDesc}>{card.desc}</p>
                  <Link href={card.href} className={styles.roleLink}>
                    <span>Explore platform</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Dark Mobile App Showcase Banner */}
      <section className={styles.mobileBand}>
        <div className={styles.container}>
          <div className={styles.mobileGrid}>
            <div>
              <span className={styles.eyebrow}>MOBILE APP &amp; PORTALS</span>
              <h2 className={`${styles.h2} ${styles.h2Light}`}>
                Stay connected beyond the office.
              </h2>
              <p className={`${styles.subtitle} ${styles.subtitleLight}`}>
                Run your Cricket Academy Management Software right from the
                ground with the CST Sports Android app—built for quick
                attendance, fee receipts, message alerts, and live scoring.
              </p>

              <ul className={styles.mobileChecks}>
                <li>
                  <CheckCircle2 size={17} color="#5ee6d0" />
                  <span>Instant mobile roll-call &amp; coach rosters</span>
                </li>
                <li>
                  <CheckCircle2 size={17} color="#5ee6d0" />
                  <span>Live Sports Fee Management Software notifications</span>
                </li>
                <li>
                  <CheckCircle2 size={17} color="#5ee6d0" />
                  <span>Works seamlessly across web &amp; Android</span>
                </li>
              </ul>

              <button
                type="button"
                className={styles.mobileBtn}
                onClick={openQrModal}
              >
                <Smartphone size={17} />
                <span>Get access on mobile app</span>
                <ArrowRight size={15} />
              </button>
            </div>

            <div className={styles.phonesStage} aria-hidden="true">
              <div className={styles.phoneBack}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#0b1b2b",
                  }}
                >
                  <span>CST SPORTS</span>
                  <span style={{ color: "#e51e3a" }}>MIS</span>
                </div>
                <div style={{ fontSize: "11px", color: "#64748b", marginTop: "12px" }}>
                  Attendance Rate
                </div>
                <div className={styles.phoneMetric}>92%</div>
                <div style={{ fontSize: "11px", color: "#10b981", fontWeight: 600 }}>
                  Active morning &amp; turf batches
                </div>
                <div className={styles.phonePill}>
                  <strong>Fee Collection</strong>
                  <div style={{ color: "#64748b", fontSize: "11px" }}>
                    12-Month Matrix synced
                  </div>
                </div>
              </div>

              <div className={styles.phoneFront}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: "8px",
                  }}
                >
                  <img
                    src="/images/website/CSTCricketAcademyLogo.png"
                    alt="CST Sports Mobile App"
                    style={{ height: "22px", width: "auto" }}
                  />
                  <Bell size={15} color="#e51e3a" />
                </div>
                <div
                  style={{
                    fontSize: "13px",
                    fontWeight: 700,
                    color: "#0b1b2b",
                    marginBottom: "8px",
                  }}
                >
                  Academy Alerts
                </div>
                <div className={`${styles.phonePill} ${styles.phonePillAccent}`}>
                  <div style={{ fontWeight: 700, color: "#0b1b2b" }}>
                    Match Schedule Ready
                  </div>
                  <div style={{ color: "#64748b", fontSize: "11px" }}>
                    Turf Oval 1 • Today 4:00 PM
                  </div>
                </div>
                <div className={`${styles.phonePill} ${styles.phonePillTeal}`}>
                  <div style={{ fontWeight: 700, color: "#0b1b2b" }}>
                    Fee Receipt Sent
                  </div>
                  <div style={{ color: "#64748b", fontSize: "11px" }}>
                    Updated on Player Portal
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Academy & Club Testimonials */}
      <section className={styles.testimonialsBand}>
        <div className={styles.container}>
          <div className={styles.centerHead}>
            <span className={styles.eyebrow}>TRUSTED ACROSS INDIA</span>
            <h2 className={styles.h2}>
              Built around the realities of academy life.
            </h2>
            <p className={styles.subtitle}>
              See why directors and coaches rely on CST Cricket Academy Software
              India and Sports Club Management Software every day.
            </p>
          </div>

          <div className={styles.testiGrid}>
            {TESTIMONIALS.map((item) => (
              <article key={item.name} className={styles.testiCard}>
                <div>
                  <div className={styles.stars} aria-label="5 out of 5 stars">
                    ★★★★★
                  </div>
                  <p className={styles.quote}>&ldquo;{item.quote}&rdquo;</p>
                </div>
                <div className={styles.authorRow}>
                  <span className={styles.avatarBadge}>{item.initials}</span>
                  <div>
                    <div
                      style={{
                        fontSize: "13.5px",
                        fontWeight: 700,
                        color: "#0b1b2b",
                      }}
                    >
                      {item.name}
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                      {item.role}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 6. 2-Column Platform FAQ */}
      <section className={styles.faqBand}>
        <div className={styles.container}>
          <div className={styles.faqGrid}>
            <div>
              <span className={styles.eyebrow}>COMMON QUESTIONS</span>
              <h2 className={styles.h2}>
                Answers to help you get in the game.
              </h2>
              <p
                className={styles.subtitle}
                style={{ marginBottom: "20px" }}
              >
                Explore how our Cricket Academy Management Software, Sports
                Academy Management System, and Sports Fee Management Software
                fit your academy workflow.
              </p>
              <Link href="/faq" className={styles.actionLink}>
                <span>See all FAQs</span>
                <ArrowRight size={14} />
              </Link>
            </div>

            <div className={styles.faqList}>
              {SHOWCASE_FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className={`${styles.faqItem} ${
                      isOpen ? styles.faqItemOpen : ""
                    }`}
                  >
                    <button
                      type="button"
                      className={styles.faqBtn}
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    >
                      <span>{item.q}</span>
                      {isOpen ? (
                        <ChevronUp size={17} color="#e51e3a" />
                      ) : (
                        <ChevronDown size={17} color="#64748b" />
                      )}
                    </button>
                    {isOpen && <div className={styles.faqAnswer}>{item.a}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
