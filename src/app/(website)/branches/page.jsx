import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import BranchesGridSection from "../components/branches/BranchesGridSection";
import BranchFacilitiesSection from "../components/branches/BranchFacilitiesSection";
import BranchScheduleSection from "../components/branches/BranchScheduleSection";
import BranchVisitGuideSection from "../components/branches/BranchVisitGuideSection";
import BranchFaqSection from "../components/branches/BranchFaqSection";
import BranchCtaSection from "../components/branches/BranchCtaSection";

export const metadata = {
  title: "Multi-Branch Cricket Academy Management & Training Centers",
  description:
    "Discover registered cricket academy branches and manage multi-branch operations in CST Sports MIS — centralized branch control, turf pitches, batch schedules, coaches, and fee collections.",
  keywords: [
    "Multi Branch Cricket Academy Management",
    "Cricket Academy Branches",
    "Cricket Training Centers",
    "Academy Branch MIS Software",
    "Cricket Academy Campus Directory",
    "Multi Location Academy Operations",
  ],
  alternates: {
    canonical: "/branches",
  },
  openGraph: {
    title: "Multi-Branch Cricket Academy Management & Training Centers | CST Cricket Academy MIS",
    description:
      "Explore cricket academy branches and multi-location operations powered by CST Sports Cloud MIS.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/branches`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Multi-Branch Academy Management & Centers | CST Cricket Academy MIS",
    description:
      "Manage multiple cricket academy branches, grounds, batches, and staff from one cloud MIS.",
  },
};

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
