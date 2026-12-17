import PageHeader from "../components/layout/PageHeader";
import RulesListSection from "../components/rules/RulesListSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Academy Rules & Fee Discipline | Sports Academy Management System",
  description:
    "Official rules, attendance policy, Sports Fee Management Software guidelines & ground discipline across clubs powered by CST Cricket Academy Management Software India.",
  path: "/rules",
  keywords: [
    "Cricket Academy Rules",
    "Academy Attendance Policy",
    "Cricket Code of Conduct",
    "Ground Usage Regulations",
    "Player Discipline Guidelines",
    "Academy Safety Standards",
  ],
  ogTitle:
    "Academy Rules & Governance | Cricket Academy Management Software India",
  ogDescription:
    "Review official academy rules, attendance discipline & ground governance inside CST Sports Academy Management System.",
  twitterTitle:
    "Academy Rules & Discipline | CST Sports Club Management Software",
  twitterDescription:
    "Official academy attendance, Sports Fee Management Software & ground usage rules.",
});

export default function RulesPage() {
  return (
    <>
      <PageHeader
        title="Rules & Regulations"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Rules & Regulations"
      />
      <RulesListSection />
    </>
  );
}
