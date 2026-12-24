import Link from "next/link";
import { ArrowRight } from "lucide-react";
import PageHeader from "../components/layout/PageHeader";
import {
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import BlogPreviewGrid from "../components/saas/BlogPreviewGrid";

export const metadata = createWebsiteMetadata({
  title: "Sports Academy Management Blog & Guides",
  description:
    "Read practical guides on running a cricket academy digitally, tracking sports fees, automating player attendance, and managing multi-branch academies in India.",
  path: "/blog",
  keywords: [
    "Sports Academy Management Blog",
    "Cricket Academy Operations Guide",
    "How to Manage Sports Academy Fees",
    "Cricket Academy Software India Guide",
    "Multi Branch Academy Management Tips",
    "Academy Attendance Best Practices",
  ],
  ogTitle: "Insights & Guides for Sports Academy Owners | CST Sports Blog",
  ogDescription:
    "Actionable articles on digital fee tracking, batch attendance, tournament workflows, and multi-branch cricket academy management.",
  twitterTitle: "Sports Academy Management Blog | CST Sports MIS",
  twitterDescription:
    "Expert guides for sports academy owners, coaches, and sports club administrators in India.",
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
            <span className="saas-eyebrow">12 Educational Guides</span>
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
