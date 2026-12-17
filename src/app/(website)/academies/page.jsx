import PageHeader from "../components/layout/PageHeader";
import AcademiesDirectorySection from "../components/academies/AcademiesDirectorySection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Associate Academies Directory | Cricket Academy Software India",
  description:
    "Explore active cricket academies powered by CST Cricket Academy Management Software and Sports Academy Management System — India's trusted Sports Club Management Software network.",
  path: "/academies",
  keywords: [
    "Associate Cricket Academies",
    "Cricket Academy Directory",
    "Registered Cricket Academies",
    "CST Sports Associate Academies",
    "Cricket Coaching Centers India",
  ],
  ogTitle:
    "Associate Academies Directory | Cricket Academy Management Software India",
  ogDescription:
    "Browse cricket academies connected on CST Cricket Academy Software India — unified Sports Club Management Software & Sports Fee Management Software.",
  twitterTitle: "Associate Cricket Academies | CST Cricket Academy Software India",
  twitterDescription:
    "Explore registered academies running on CST Sports Academy Management System.",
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
