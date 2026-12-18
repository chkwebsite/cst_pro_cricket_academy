import Link from "next/link";
import { CheckCircle2, Smartphone, ArrowRight } from "lucide-react";
import PageHeader from "../components/layout/PageHeader";
import {
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import MobileAppShowcaseSection from "../components/saas/MobileAppShowcaseSection";
import { MOBILE_APP_SCREENS } from "../data/platformData";

export const metadata = createWebsiteMetadata({
  title: "Cricket Academy Mobile App (Android APK)",
  description:
    "Manage attendance, fee receipts, player profiles, matches, and tournaments from anywhere with the CST Sports Flutter Android app for admins, coaches, and players.",
  path: "/mobile-app",
  keywords: [
    "Sports Academy Mobile App",
    "Cricket Academy Android App",
    "Academy Attendance App India",
    "Sports Fee Collection App",
    "Cricket Match Management App",
    "CST Sports Flutter App",
  ],
  ogTitle: "CST Sports Mobile App — Academy & Match Tools on Android",
  ogDescription:
    "Download the CST Sports Android APK for instant attendance marking, fee receipts, match scheduling, player messaging, and tournament updates.",
  twitterTitle: "CST Sports Android App for Academies & Players",
  twitterDescription:
    "Run your academy on the go with role-based mobile access for academy admins, coaches, staff, and registered players.",
});

export default function MobileAppPage() {
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Mobile App", path: "/mobile-app" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title="CST Sports Mobile App"
        eyebrow="Flutter Android Application"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Mobile App"
      />

      <MobileAppShowcaseSection />

      <section className="saas-section saas-section--white">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
            <span className="saas-eyebrow">7 Core Mobile Screens</span>
            <h2 className="saas-h2">Complete Mobile <em>Module Breakdown</em></h2>
            <p className="saas-lead">
              Built in Flutter with role-aware navigation, local SQLite cache, background synchronization, and instant player bell notifications.
            </p>
          </div>

          <div className="row g-4">
            {MOBILE_APP_SCREENS.map((screen) => (
              <div key={screen.id} className="col-md-6 col-lg-4">
                <div className="saas-card h-100">
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: "#FF6B35",
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                      }}
                    >
                      {screen.tag}
                    </span>
                    <Smartphone size={17} color="#10243A" />
                  </div>
                  <h3 className="saas-h3">{screen.title}</h3>
                  <p style={{ fontSize: "13px", color: "#687487", marginBottom: "14px" }}>
                    {screen.subtitle}
                  </p>
                  <ul className="list-unstyled d-grid gap-2 mb-0">
                    {screen.bullets.map((b) => (
                      <li
                        key={b}
                        className="d-flex align-items-start gap-2"
                        style={{ fontSize: "13px", color: "#142238" }}
                      >
                        <CheckCircle2
                          size={15}
                          color="#073F3A"
                          className="flex-shrink-0 mt-1"
                        />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center mt-5">
            <Link href="/contact#demo-form" className="saas-btn saas-btn--primary">
              <span>Request Guided Mobile App Demo</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
