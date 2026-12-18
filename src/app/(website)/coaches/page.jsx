import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import CoachesGridSection from "../components/coaches/CoachesGridSection";
import SupportExpertsSection from "../components/coaches/SupportExpertsSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Academy Coaches & Staff Management",
  description:
    "Meet certified coaches and see how CST Sports MIS streamlines coach profiles, batch allocations, attendance permissions, and academy staff coordination.",
  path: "/coaches",
  keywords: [
    "Cricket Coach Management Software",
    "Sports Academy Coaches Directory",
    "Coach Batch Allocation System",
    "Academy Staff Management",
    "BCCI Certified Cricket Coaches",
    "Cricket Coaching Panel",
  ],
  ogTitle: "Coach Profiles & Staff Management | CST Sports MIS",
  ogDescription:
    "Organize coaching staff, assign training batches, and manage branch-level staff access in CST Sports MIS.",
  twitterTitle: "Academy Coaches & Staff Management | CST Sports MIS",
  twitterDescription:
    "Explore academy coaches and streamlined coach-batch assignments on CST Sports MIS.",
});

export default function CoachesPage() {
  return (
    <>
      <PageHeader
        title="Learn From The Best"
        eyebrow="Our Team"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Coaches"
      />
      <Suspense fallback={<div className="text-center py-5 text-white">Loading coaches panel...</div>}>
        <CoachesGridSection />
      </Suspense>
      <SupportExpertsSection />
      <CtaSection />
    </>
  );
}
