import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import ProgramsListSection from "../components/programs/ProgramsListSection";
import CtaSection from "../components/home/CtaSection";

export const metadata = {
  title: "Coaching Programs, Batches & Fee Structure Management",
  description:
    "Explore structured cricket coaching programs, age-group batches, and program fee management powered by CST Cricket Academy MIS — covering beginner, junior, high-performance, and 1-on-1 training.",
  keywords: [
    "Cricket Coaching Programs",
    "Cricket Batch Management",
    "Cricket Academy Program Fees",
    "Junior Cricket Training Batches",
    "Age Group Cricket Programs",
    "Academy Admission and Batch Software",
    "1 on 1 Cricket Coaching",
  ],
  alternates: {
    canonical: "/programs",
  },
  openGraph: {
    title: "Coaching Programs, Batches & Fee Structure Management | CST Cricket Academy MIS",
    description:
      "Explore cricket coaching programs, age-group batches, and digital program fee tracking managed through CST Sports Cloud MIS.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/programs`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Coaching Programs & Batch Management | CST Cricket Academy MIS",
    description:
      "Structured cricket coaching programs, batch scheduling, and fee management.",
  },
};

export default function ProgramsPage() {
  return (
    <>
      <PageHeader
        title="Find Your Perfect Program"
        eyebrow="Coaching Programs"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Coaching Programs"
      />
      <Suspense
        fallback={
          <div className="py-5 text-center">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading coaching programs...</span>
            </div>
          </div>
        }
      >
        <ProgramsListSection />
      </Suspense>
      <CtaSection />
    </>
  );
}
