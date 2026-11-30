import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import CoachesGridSection from "../components/coaches/CoachesGridSection";
import SupportExpertsSection from "../components/coaches/SupportExpertsSection";
import CtaSection from "../components/home/CtaSection";

export const metadata = {
  title: "Coach Management & Certified Cricket Mentors",
  description:
    "Manage cricket coaches, batch allocations, staff attendance, and payroll in CST Sports MIS, and explore BCCI & ICC certified batting, bowling, and fielding coaches.",
  keywords: [
    "Cricket Coach Management Software",
    "Academy Staff and Coach Roster",
    "BCCI Certified Cricket Coaches",
    "Coach Batch Allocation System",
    "Cricket Coaching Panel",
    "Cricket Academy Staff Payroll",
  ],
  alternates: {
    canonical: "/coaches",
  },
  openGraph: {
    title: "Coach Management & Certified Cricket Mentors | CST Cricket Academy MIS",
    description:
      "Explore certified cricket coaches and learn how CST Sports MIS streamlines coach assignments, attendance, and player training.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/coaches`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Coach Management & Certified Mentors | CST Cricket Academy MIS",
    description:
      "Coach rosters, batch assignments, and certified cricket mentors on CST Cricket Academy MIS.",
  },
};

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
