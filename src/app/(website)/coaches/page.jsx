import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import CoachesGridSection from "../components/coaches/CoachesGridSection";
import SupportExpertsSection from "../components/coaches/SupportExpertsSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Coach Management & Certified Cricket Mentors",
  description:
    "Manage cricket coaches, batch allocations, staff attendance, and payroll in CST Sports MIS, and explore BCCI & ICC certified batting, bowling, and fielding coaches.",
  path: "/coaches",
  keywords: [
    "Cricket Coach Management Software",
    "Academy Staff and Coach Roster",
    "BCCI Certified Cricket Coaches",
    "Coach Batch Allocation System",
    "Cricket Coaching Panel",
    "Cricket Academy Staff Payroll",
  ],
  ogTitle: "Coach Management & Certified Cricket Mentors | CST Cricket Academy MIS",
  ogDescription:
    "Explore certified cricket coaches and learn how CST Sports MIS streamlines coach assignments, attendance, and player training.",
  twitterTitle: "Coach Management & Certified Mentors | CST Cricket Academy MIS",
  twitterDescription:
    "Coach rosters, batch assignments, and certified cricket mentors on CST Cricket Academy MIS.",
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
