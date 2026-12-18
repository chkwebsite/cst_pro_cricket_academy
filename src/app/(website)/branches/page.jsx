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
  title: "Multi-Branch Academy Campuses & Management",
  description:
    "Explore training branches managed through CST Sports MIS with branch-wise player rosters, batch schedules, fee collection, and centralized oversight.",
  path: "/branches",
  keywords: [
    "Multi Branch Academy Management",
    "Cricket Academy Branches India",
    "Sports Academy Campuses",
    "Branch Wise Fee Tracking",
    "Multi Location Sports Club Software",
    "Academy Branch Control",
  ],
  ogTitle: "Multi-Branch Academy Network | CST Sports MIS",
  ogDescription:
    "Centralized control for multi-branch academies: branch-level admissions, staff roles, batch schedules, and fee reports.",
  twitterTitle: "Multi-Branch Academy Management | CST Sports MIS",
  twitterDescription:
    "View partner academy branches and multi-location sports club controls inside CST Sports MIS.",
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
