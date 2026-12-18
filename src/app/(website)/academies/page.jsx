import PageHeader from "../components/layout/PageHeader";
import AcademiesDirectorySection from "../components/academies/AcademiesDirectorySection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Associate Cricket & Sports Academies Directory",
  description:
    "Browse verified partner academies and training centers powered by CST Sports MIS across India for digital player records, fee tracking, and tournaments.",
  path: "/academies",
  keywords: [
    "Associate Cricket Academies",
    "Cricket Academy Directory India",
    "Partner Sports Academies",
    "Cricket Coaching Centers India",
    "Sports Academy Network",
    "CST Sports Associate Academies",
  ],
  ogTitle: "Associate Academies Directory | CST Sports MIS India",
  ogDescription:
    "Discover registered cricket and multi-sport academies managing operations digitally on the CST Sports platform.",
  twitterTitle: "Associate Cricket Academies | CST Sports MIS",
  twitterDescription:
    "Explore verified partner academies powered by CST Sports Academy Management Software.",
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
