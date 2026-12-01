import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import ProgramsListSection from "../components/programs/ProgramsListSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Coaching Programs, Batches & Fee Structure Management",
  description:
    "Explore structured cricket coaching programs, age-group batches, and program fee management powered by CST Cricket Academy MIS — covering beginner, junior, high-performance, and 1-on-1 training.",
  path: "/programs",
  keywords: [
    "Cricket Coaching Programs",
    "Cricket Batch Management",
    "Cricket Academy Program Fees",
    "Junior Cricket Training Batches",
    "Age Group Cricket Programs",
    "Academy Admission and Batch Software",
    "1 on 1 Cricket Coaching",
  ],
  ogTitle: "Coaching Programs, Batches & Fee Structure Management | CST Cricket Academy MIS",
  ogDescription:
    "Explore cricket coaching programs, age-group batches, and digital program fee tracking managed through CST Sports Cloud MIS.",
  twitterTitle: "Coaching Programs & Batch Management | CST Cricket Academy MIS",
  twitterDescription:
    "Structured cricket coaching programs, batch scheduling, and fee management.",
});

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
