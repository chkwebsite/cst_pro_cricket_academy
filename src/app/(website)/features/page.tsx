import Link from "next/link";
import { ArrowRight } from "lucide-react";
import PageHeader from "../components/layout/PageHeader";
import {
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import FeatureCardsGrid from "../components/saas/FeatureCardsGrid";
import MisPreviewShowcase from "../components/saas/MisPreviewShowcase";

export const metadata = createWebsiteMetadata({
  title: "15 Academy Management Modules, Cricket ERP & MIS Features",
  description:
    "Explore 15 live modules in CST Sports MIS: Cricket ERP, player management, 12-month fee software, match fee management, digital attendance, ground management, and tournaments.",
  path: "/features",
  keywords: [
    "Sports Academy ERP Software",
    "Cricket ERP",
    "Sports ERP",
    "Cricket Player Management Software",
    "Cricket Attendance Management System",
    "Cricket Academy Fee Management Software",
    "Match Fee Management",
    "Cricket Ground Management",
    "Cricket Team Management",
    "Cricket Academy MIS",
  ],
  ogTitle: "CST Sports MIS Features — 15 Modules & Cricket ERP Capabilities",
  ogDescription:
    "Player records, admissions, 12-month fee matrix, match fees, digital attendance, own & external ground management, tournaments, and RBAC.",
  twitterTitle: "15 Cricket ERP & Academy Management Features | CST Sports MIS",
  twitterDescription:
    "See every implemented module inside CST Sports MIS, from player onboarding and fee collection to external ground bookings and live scorecards.",
});

export default function FeaturesPage() {
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Features", path: "/features" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title="Software Features"
        eyebrow="15 Integrated MIS Modules"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Features"
      />

      <section className="saas-section">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
            <span className="saas-eyebrow">Built for Academy Operations</span>
            <h2 className="saas-h2">Everything Your Sports <em>Academy Needs.</em></h2>
            <p className="saas-lead">
              Every card reflects real live functionality inside CST Sports MIS. Upcoming WhatsApp Business automation is explicitly labeled Coming Soon.
            </p>
          </div>

          <FeatureCardsGrid showHighlights />
        </div>
      </section>

      <section className="saas-section saas-section--white">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "720px" }}>
            <span className="saas-eyebrow">Interactive Preview</span>
            <h2 className="saas-h2">Inside the CST Sports <em>MIS Portal</em></h2>
            <p className="saas-lead">
              Inspect module workflows across Admin Dashboard, Players, Fee Matrix, Attendance, Matches, and Multi-Branch Control.
            </p>
          </div>
          <MisPreviewShowcase />
        </div>
      </section>

      <section className="saas-section saas-section--dark text-center">
        <div className="saas-container" style={{ maxWidth: "760px" }}>
          <h2 className="saas-h2">Ready to Test Every <em>Module Live?</em></h2>
          <p className="saas-lead mb-4">
            Launch a 1-month free trial or schedule a guided walkthrough for your academy team.
          </p>
          <div className="d-flex flex-wrap justify-content-center gap-3">
            <Link href="/contact#demo-form" className="saas-btn saas-btn--primary">
              <span>Book a Free Demo</span>
              <ArrowRight size={16} />
            </Link>
            <Link href="/price" className="saas-btn saas-btn--outlineLight">
              <span>Compare Subscription Plans</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
