import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import CoachesGridSection from "../components/coaches/CoachesGridSection";
import SupportExpertsSection from "../components/coaches/SupportExpertsSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Coach Management | Sports Club & Cricket Academy Management Software",
  description:
    "Streamline coach rosters, batch allocations, attendance, and staff payroll with CST Sports Academy Management System & Cricket Academy Software India.",
  path: "/coaches",
  keywords: [
    "Cricket Coach Management Software",
    "Academy Staff and Coach Roster",
    "BCCI Certified Cricket Coaches",
    "Coach Batch Allocation System",
    "Cricket Coaching Panel",
    "Cricket Academy Staff Payroll",
  ],
  ogTitle:
    "Coach Management & Mentors | Cricket Academy Management Software India",
  ogDescription:
    "Explore BCCI-certified mentors and manage academy staff inside CST Sports Club Management Software & Sports Academy Management System.",
  twitterTitle: "Coach Management | CST Cricket Academy Software India",
  twitterDescription:
    "Coach rosters, batch assignments & attendance inside CST Cricket Academy Management Software.",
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
