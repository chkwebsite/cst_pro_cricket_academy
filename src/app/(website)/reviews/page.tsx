import Link from "next/link";
import { ArrowRight } from "lucide-react";
import PageHeader from "../components/layout/PageHeader";
import {
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import VerifiedReviewsSection from "../components/saas/VerifiedReviewsSection";

export const metadata = createWebsiteMetadata({
  title: "Verified Academy Reviews & Testimonials",
  description:
    "Read genuine feedback from cricket and sports academy owners, directors, and head coaches using CST Sports MIS for admissions, fees, and match operations.",
  path: "/reviews",
  keywords: [
    "CST Sports Reviews",
    "Sports Academy Software Testimonials",
    "Cricket Academy Software India Reviews",
    "Academy Management System Feedback",
    "CST Sports MIS Customer Stories",
  ],
  ogTitle: "Verified Academy Owner Reviews | CST Sports MIS",
  ogDescription:
    "Authentic partner testimonials from sports academy founders and coaches running daily operations on CST Sports MIS.",
  twitterTitle: "Customer Reviews & Academy Feedback | CST Sports MIS",
  twitterDescription:
    "See how Indian cricket and multi-sport academies organize fees, attendance, and branches with CST Sports MIS.",
});

export default function ReviewsPage() {
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Reviews", path: "/reviews" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title="Academy Reviews"
        eyebrow="Verified Partner Feedback"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Reviews"
      />

      <VerifiedReviewsSection />

      <section className="saas-section saas-section--dark text-center">
        <div className="saas-container" style={{ maxWidth: "740px" }}>
          <h2 className="saas-h2">Experience CST Sports MIS With <em>Your Own Team</em></h2>
          <p className="saas-lead mb-4">
            Evaluate every module firsthand via our 1-Month Free Trial or book a live personalized demo.
          </p>
          <div className="d-flex flex-wrap justify-content-center gap-3">
            <Link href="/contact#demo-form" className="saas-btn saas-btn--primary">
              <span>Book a Free Demo</span>
              <ArrowRight size={16} />
            </Link>
            <Link href="/register" className="saas-btn saas-btn--outlineLight">
              <span>Start Free Trial</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
