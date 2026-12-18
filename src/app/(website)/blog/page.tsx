import Link from "next/link";
import { ArrowRight } from "lucide-react";
import PageHeader from "../components/layout/PageHeader";
import {
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import BlogPreviewGrid from "../components/saas/BlogPreviewGrid";

export const metadata = createWebsiteMetadata({
  title: "Sports Academy Insights & Blog — Management, Fees & Digital Operations",
  description:
    "Read expert guides on managing cricket academies digitally, tracking 12-month sports academy fees, automating attendance, and scaling multi-branch clubs in India.",
  path: "/blog",
  ogTitle: "Latest Insights for Sports Academy Owners | CST Sports Blog",
  ogDescription:
    "8 practical guides for sports academy owners, directors, and coaches on software, fees, attendance & growth.",
});

export default function BlogIndexPage() {
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title="Insights & Academy Playbooks"
        eyebrow="CST Sports Blog"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Blog"
      />

      <section className="saas-section">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "740px" }}>
            <span className="saas-eyebrow">8 Educational Guides</span>
            <h2 className="saas-h2">Latest Insights for <em>Sports Academy Owners.</em></h2>
            <p className="saas-lead">
              Actionable frameworks covering digital cricket academy administration, fee reconciliation, attendance workflows, and multi-branch growth in India.
            </p>
          </div>

          <BlogPreviewGrid />
        </div>
      </section>

      <section className="saas-section saas-section--dark text-center">
        <div className="saas-container" style={{ maxWidth: "740px" }}>
          <h2 className="saas-h2">Put These Best Practices <em>Into Action</em></h2>
          <p className="saas-lead mb-4">
            See how CST Sports MIS automates every operational checklist covered in our guides.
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
