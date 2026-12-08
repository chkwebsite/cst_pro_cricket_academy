import PageHeader from "../components/layout/PageHeader";
import AcademiesDirectorySection from "../components/academies/AcademiesDirectorySection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Associate Cricket Academies Directory",
  description:
    "Explore all active associate cricket academies registered on CST Sports Cloud MIS with their official logos, campuses, and branch links.",
  path: "/academies",
  keywords: [
    "Associate Cricket Academies",
    "Cricket Academy Directory",
    "Registered Cricket Academies",
    "CST Sports Associate Academies",
    "Cricket Coaching Centers",
  ],
  ogTitle: "Associate Cricket Academies Directory | CST Cricket Academy MIS",
  ogDescription:
    "Browse all cricket academies connected with CST Sports Cloud MIS.",
  twitterTitle: "Associate Cricket Academies | CST Cricket Academy MIS",
  twitterDescription:
    "Browse all active cricket academies powered by CST Sports Cloud MIS.",
});

export default function AcademiesPage() {
  return (
    <>
      <PageHeader
        title="Associate Academies"
        eyebrow="Our Network"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Associate Academies"
      />
      <AcademiesDirectorySection />
      <CtaSection />
    </>
  );
}
