import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import ProgramsListSection from "../components/programs/ProgramsListSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Coaching Programs, Batches & Sports Fee Management Software",
  description:
    "Explore cricket coaching programs, age-group batches, and Sports Fee Management Software built into CST Cricket Academy Management Software & Sports Academy Management System India.",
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
  ogTitle:
    "Coaching Programs & Sports Fee Management Software | Cricket Academy Software India",
  ogDescription:
    "Structured coaching programs, batch scheduling & Sports Fee Management Software inside CST Sports Academy Management System.",
  twitterTitle:
    "Programs & Sports Fee Management Software | CST Cricket Academy Software India",
  twitterDescription:
    "Coaching programs, age-group batches, and automated 12-month Sports Fee Management Software.",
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
