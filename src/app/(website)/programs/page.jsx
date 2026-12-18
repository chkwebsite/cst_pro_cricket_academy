import { Suspense } from "react";
import PageHeader from "../components/layout/PageHeader";
import ProgramsListSection from "../components/programs/ProgramsListSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Coaching Programs & Batch Management",
  description:
    "Explore age-group cricket coaching programs, structured training batches, and automated program fee plans powered by CST Sports MIS.",
  path: "/programs",
  keywords: [
    "Cricket Coaching Programs",
    "Sports Academy Batch Management",
    "Program Fee Structure Software",
    "Junior Cricket Training Batches",
    "Academy Admission Software",
    "Sports Fee Management Software",
  ],
  ogTitle: "Coaching Programs & Batch Scheduling | CST Sports MIS",
  ogDescription:
    "Structured foundation, intermediate, and high-performance training programs paired with automated fee tracking.",
  twitterTitle: "Coaching Programs & Batch Fees | CST Sports MIS",
  twitterDescription:
    "Manage training batches, age groups, and monthly academy fees cleanly with CST Sports MIS.",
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
