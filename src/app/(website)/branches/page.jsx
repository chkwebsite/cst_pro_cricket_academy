import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import BranchesGridSection from "../components/branches/BranchesGridSection";
import BranchFacilitiesSection from "../components/branches/BranchFacilitiesSection";
import BranchScheduleSection from "../components/branches/BranchScheduleSection";
import BranchVisitGuideSection from "../components/branches/BranchVisitGuideSection";
import BranchFaqSection from "../components/branches/BranchFaqSection";
import BranchCtaSection from "../components/branches/BranchCtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Multi-Branch Sports Club & Cricket Academy Management Software",
  description:
    "Explore training branches powered by CST Cricket Academy Management Software and Sports Club Management Software — multi-branch Sports Academy Management System with centralized Sports Fee Management Software in India.",
  path: "/branches",
  keywords: [
    "Multi Branch Cricket Academy Management",
    "Cricket Academy Branches",
    "Cricket Training Centers",
    "Academy Branch MIS Software",
    "Cricket Academy Campus Directory",
    "Multi Location Academy Operations",
  ],
  ogTitle:
    "Multi-Branch Cricket Academy & Sports Club Management Software | CST Sports India",
  ogDescription:
    "Manage multiple cricket academy campuses, turf pitches, batch schedules, and Sports Fee Management Software across India.",
  twitterTitle:
    "Multi-Branch Sports Academy Management System & Centers | CST Sports",
  twitterDescription:
    "Cricket Academy Software India for multi-branch academies, Sports Club Management Software & branch fee control.",
});

export default function BranchesPage() {
  return (
    <>
      <PageHeader
        title="Our Branches"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Branches"
      />

      {/* 1. Branch Locator & Cards Grid */}
      <Suspense
        fallback={
          <div className="py-5 text-center bg-cream">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading branches...</span>
            </div>
          </div>
        }
      >
        <BranchesGridSection />
      </Suspense>

      {/* 2. World-Class Infrastructure & Amenities */}
      <BranchFacilitiesSection />

      {/* 3. Universal Batch Timings & Training Schedule */}
      <BranchScheduleSection />

      {/* 4. How to Visit & Enroll (Step-by-Step Guide) */}
      <BranchVisitGuideSection />

      {/* 5. Branch Frequently Asked Questions */}
      <BranchFaqSection />

      {/* 6. High-Converting Call to Action Banner */}
      <BranchCtaSection />
    </>
  );
}
