import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Compass,
  FileCode2,
  GraduationCap,
  ShieldCheck,
  ShoppingBag,
  Trophy,
  UserCheck,
} from "lucide-react";
import PageHeader from "../components/layout/PageHeader";
import { createWebsiteMetadata } from "../components/lib/seo";
import { BLOG_ARTICLES } from "../data/blogData";

export const metadata = createWebsiteMetadata({
  title: "HTML Site Map & Page Directory",
  description:
    "Navigate all public pages, SaaS features, academy solutions, guides, pricing, support resources, and policy links across CST Sports MIS.",
  path: "/sitemap",
  includeCoreKeywords: false,
  keywords: [
    "CST Sports Sitemap",
    "Sports Academy Platform Pages",
    "CST Sports MIS Directory",
  ],
  ogTitle: "Site Map & Page Directory | CST Sports MIS",
  ogDescription:
    "Complete link directory for CST Sports MIS features, solutions, blog guides, academy tools, and policies.",
});

const SITEMAP_GROUPS = [
  {
    title: "Academy Overview",
    subtitle: "Learn about CST Sports, campuses, coaching team & gallery",
    icon: Compass,
    accent: "#063D43",
    links: [
      { label: "Home", href: "/", desc: "Main SaaS overview & demo enquiry" },
      { label: "About Us", href: "/about", desc: "Our vision, mission & technology story" },
      { label: "Platform Solutions", href: "/solutions", desc: "Cricket, football, multi-sports & clubs" },
      { label: "Software Features", href: "/features", desc: "All 15 MIS capabilities & modules" },
      { label: "Mobile App (Flutter)", href: "/mobile-app", desc: "7 Android app screens & APK installer" },
      { label: "Customer Reviews", href: "/reviews", desc: "Verified academy owner feedback" },
      { label: "Blog & Playbooks", href: "/blog", desc: `${BLOG_ARTICLES.length} sports academy management guides` },
      { label: "Facilities & Campus", href: "/facilities", desc: "Turf pitches, nets & academy infrastructure" },
      { label: "Hall of Fame", href: "/achievements", desc: "Academy trophies, milestones & honors" },
      { label: "Our Branches", href: "/branches", desc: "Campuses, timings & visit guide" },
      { label: "Associate Academies", href: "/academies", desc: "Verified partner academies directory" },
      { label: "Coaches & Experts", href: "/coaches", desc: "Certified coaching & support team" },
      { label: "Photo & Video Gallery", href: "/gallery", desc: "Practice & tournament highlights" },
      { label: "Contact Us & Demo", href: "/contact", desc: "Demo lead form, phone & map location" },
    ],
  },
  {
    title: "Coaching & Academy Plans",
    subtitle: "Programs, free trial bookings & academy SaaS plans",
    icon: GraduationCap,
    accent: "#E51E3A",
    links: [
      { label: "Coaching Programs", href: "/programs", desc: "Batches, skill levels & training modules" },
      { label: "Book a Free Trial", href: "/book-free-trial", desc: "Schedule your 1-day academy trial session" },
      { label: "SaaS Subscription Plans", href: "/price", desc: "Start a 1-month free trial cricket academy" },
      { label: "Create Academy & 7-Step Setup", href: "/create-academy", desc: "How to setup Cricket Academy & create academy form" },
      { label: "Pricing Overview", href: "/pricing", desc: "Program fees & academy subscription comparison" },
      { label: "Frequently Asked Questions", href: "/faq", desc: "Answers on admissions, fees & MIS setup" },
    ],
  },
  {
    title: "Matches, Tournaments & Grounds",
    subtitle: "Public ground availability, fixtures & match scorecards",
    icon: Trophy,
    accent: "#007A68",
    links: [
      { label: "Ground Booking & Availability", href: "/ground-booking", desc: "Check live slot availability & book turf" },
      { label: "My Slot Bookings", href: "/my-bookings", desc: "View & manage your ground reservations" },
      { label: "Live Matches & Scorecards", href: "/matches", desc: "Upcoming fixtures & completed scorecards" },
      { label: "Tournaments & Standings", href: "/tournaments", desc: "Points tables, NRR & tournament results" },
    ],
  },
  {
    title: "Pro Store & Orders",
    subtitle: "Cricket gear, bats, kits & checkout",
    icon: ShoppingBag,
    accent: "#071E26",
    links: [
      { label: "Pro Store", href: "/shop", desc: "Browse academy cricket gear & apparel" },
      { label: "Shopping Cart", href: "/cart", desc: "Review items ready for checkout" },
      { label: "Checkout", href: "/checkout", desc: "Complete your store order" },
      { label: "My Orders", href: "/orders", desc: "Track Pro Store order status & invoices" },
    ],
  },
  {
    title: "Account, Portal & Mobile App",
    subtitle: "Sign in, register or download the Android MIS app",
    icon: UserCheck,
    accent: "#0A4A55",
    links: [
      { label: "Portal Sign In", href: "/login", desc: "Academy admin, coach, player & public login" },
      { label: "Create an Account", href: "/register", desc: "Register with appointment ID or public access" },
      { label: "My Profile", href: "/profile", desc: "Manage your signed-in account details" },
      {
        label: "Download CST Academy MIS (APK)",
        href: "/images/uploads/flutter-apk/app-release.apk",
        desc: "Offline-first Android MIS installer",
        isDownload: true,
      },
    ],
  },
  {
    title: "Blog Guides & Articles",
    subtitle: "All published academy management, ERP, fee & attendance guides",
    icon: BookOpen,
    accent: "#FF6B35",
    links: BLOG_ARTICLES.map((post) => ({
      label: post.title,
      href: `/blog/${post.slug}`,
      desc: `${post.category} · ${post.readTime}`,
    })),
  },
  {
    title: "Policies, Rules & Sitemaps",
    subtitle: "Terms, privacy, academy rules & search engine index",
    icon: ShieldCheck,
    accent: "#425459",
    links: [
      { label: "Rules & Regulations", href: "/rules", desc: "Code of conduct & ground guidelines" },
      { label: "Privacy Policy", href: "/privacy-policy", desc: "Data privacy & security commitments" },
      { label: "Terms & Conditions", href: "/terms-conditions", desc: "Service & academy usage terms" },
      { label: "Refund & Cancellation Policy", href: "/refund-policy", desc: "Booking & fee refund terms" },
      { label: "Shipping Policy", href: "/shipping-policy", desc: "Pro Store shipping timelines" },
      { label: "XML Sitemap (SEO)", href: "/sitemap.xml", desc: "Machine-readable XML sitemap for search engines" },
      { label: "AI Directory (llms.txt)", href: "/llms.txt", desc: "Structured overview for AI & LLM crawlers" },
    ],
  },
];

export default function SiteMapPage() {
  return (
    <>
      <PageHeader
        title="Site Map"
        eyebrow="WEBSITE DIRECTORY"
        current="Site Map"
      />

      <section className="section section--cream">
        <div className="container">
          <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
            <div>
              <span className="eyebrow">COMPLETE NAVIGATION</span>
              <h2 className="title mt-2" style={{ fontSize: "clamp(26px, 3vw, 38px)" }}>
                ALL CST SPORTS <em>PAGES</em>
              </h2>
              <p className="text-muted mt-2 mb-0" style={{ maxWidth: "680px" }}>
                Quickly jump to any public section of the CST Cricket Academy website, MIS
                registration portals, live match boards, and policy pages.
              </p>
            </div>

            <a
              href="/sitemap.xml"
              className="btn btn--outline btn--sm d-inline-flex align-items-center gap-2"
            >
              <FileCode2 size={16} />
              <span>View sitemap.xml</span>
            </a>
          </div>

          <div
            className="grid"
            style={{
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))",
              gap: "24px",
            }}
          >
            {SITEMAP_GROUPS.map((group) => {
              const IconComp = group.icon;
              return (
                <article
                  key={group.title}
                  className="bg-white rounded-4 p-4 shadow-sm d-flex flex-column"
                  style={{
                    border: "1px solid var(--line)",
                    borderTop: `4px solid ${group.accent}`,
                  }}
                >
                  <div className="d-flex align-items-start gap-3 mb-3 pb-3 border-bottom">
                    <div
                      className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0 text-white"
                      style={{
                        width: "42px",
                        height: "42px",
                        backgroundColor: group.accent,
                      }}
                    >
                      <IconComp size={20} />
                    </div>
                    <div>
                      <h3
                        className="fw-bold mb-1"
                        style={{ fontSize: "1.12rem", color: "var(--navy)" }}
                      >
                        {group.title}
                      </h3>
                      <p className="small text-muted mb-0">{group.subtitle}</p>
                    </div>
                  </div>

                  <ul className="d-flex flex-column gap-2 mb-0 ps-0" style={{ listStyle: "none" }}>
                    {group.links.map((item) => {
                      const content = (
                        <div className="d-flex align-items-start justify-content-between gap-2 p-2 rounded-3 sitemap-link-row">
                          <div>
                            <div
                              className="fw-semibold"
                              style={{ fontSize: "0.94rem", color: "var(--navy)" }}
                            >
                              {item.label}
                            </div>
                            <div className="small text-muted" style={{ fontSize: "0.79rem" }}>
                              {item.desc}
                            </div>
                          </div>
                          <ArrowUpRight
                            size={16}
                            className="flex-shrink-0 mt-1"
                            style={{ color: group.accent }}
                          />
                        </div>
                      );

                      if (item.isDownload) {
                        return (
                          <li key={item.href}>
                            <a href={item.href} download="app-release.apk">
                              {content}
                            </a>
                          </li>
                        );
                      }

                      if (item.href === "/sitemap.xml" || item.href === "/llms.txt") {
                        return (
                          <li key={item.href}>
                            <a href={item.href}>{content}</a>
                          </li>
                        );
                      }

                      return (
                        <li key={item.href}>
                          <Link href={item.href}>{content}</Link>
                        </li>
                      );
                    })}
                  </ul>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
