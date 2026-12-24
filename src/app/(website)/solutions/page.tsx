import Link from "next/link";
import { ArrowRight, ShieldCheck, Building2 } from "lucide-react";
import PageHeader from "../components/layout/PageHeader";
import {
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import SolutionsCardsGrid from "../components/saas/SolutionsCardsGrid";
import {
  MULTI_BRANCH_CAPABILITIES,
  SECURITY_PILLARS,
} from "../data/platformData";

export const metadata = createWebsiteMetadata({
  title: "Cricket ERP & Multi-Branch Academy Management Solutions",
  description:
    "Discover how CST Sports MIS serves single-ground coaching academies and multi-branch sports institutes with Cricket ERP, Sports ERP, centralized fees, matches, and grounds.",
  path: "/solutions",
  keywords: [
    "Sports ERP",
    "Cricket ERP",
    "ERP Software",
    "Multi Branch Academy Management Software",
    "Cricket Academy Management Software",
    "Cricket Management",
    "Academy Management",
    "Sports Management System",
  ],
  ogTitle: "Sports Academy, Club & Multi-Branch ERP Solutions | CST Sports MIS",
  ogDescription:
    "Tailored workflows for cricket academies, multi-branch organizations, and sports clubs needing branch isolation, fee automation, and ground management.",
  twitterTitle: "Academy & Sports Club ERP Solutions | CST Sports MIS",
  twitterDescription:
    "One Sports Academy Management System built for single-ground coaching centers and multi-branch sports academies.",
});

export default function SolutionsPage() {
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Solutions", path: "/solutions" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title="Solutions By Organization"
        eyebrow="Sports Academy & Club ERP"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Solutions"
      />

      <section className="saas-section">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
            <span className="saas-eyebrow">Built to Scale With You</span>
            <h2 className="saas-h2">One Platform for Every <em>Sports Academy.</em></h2>
            <p className="saas-lead">
              Each organization receives clean player, fee, batch, attendance, and staff tools—with dedicated match &amp; tournament scoring engineered for cricket.
            </p>
          </div>

          <SolutionsCardsGrid detailed />
        </div>
      </section>

      <section className="saas-section saas-section--white">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "720px" }}>
            <span className="saas-eyebrow">Multi-Branch Governance</span>
            <h2 className="saas-h2">
              Manage Multiple Academy Branches <em>From One Dashboard.</em>
            </h2>
          </div>

          <div className="row g-4">
            {MULTI_BRANCH_CAPABILITIES.map((item) => (
              <div key={item.title} className="col-md-6 col-lg-4">
                <div className="saas-card h-100">
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <Building2 size={18} color="#FF6B35" />
                    <h3 className="saas-h3 mb-0">{item.title}</h3>
                  </div>
                  <p style={{ fontSize: "13.5px", color: "#687487", lineHeight: "1.65", margin: 0 }}>
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="saas-section">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "700px" }}>
            <span className="saas-eyebrow">Data &amp; Access Controls</span>
            <h2 className="saas-h2">Your Academy <em>Data Matters.</em></h2>
          </div>

          <div className="row g-4">
            {SECURITY_PILLARS.map((sec) => (
              <div key={sec.title} className="col-md-6 col-lg-4">
                <div className="saas-card h-100">
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <ShieldCheck size={18} color="#073F3A" />
                    <h3 className="saas-h3 mb-0">{sec.title}</h3>
                  </div>
                  <p style={{ fontSize: "13.5px", color: "#687487", lineHeight: "1.65", margin: 0 }}>
                    {sec.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="saas-section saas-section--dark text-center">
        <div className="saas-container" style={{ maxWidth: "760px" }}>
          <h2 className="saas-h2">Configure CST Sports for <em>Your Organization</em></h2>
          <p className="saas-lead mb-4">
            Talk with our team about your coaching programs, branch count, and player strength.
          </p>
          <Link href="/contact#demo-form" className="saas-btn saas-btn--primary">
            <span>Book a Free Demo</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </>
  );
}
