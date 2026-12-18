import PageHeader from "../components/layout/PageHeader";
import RulesListSection from "../components/rules/RulesListSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Academy Rules, Attendance & Conduct Guidelines",
  description:
    "Read official academy rules covering attendance discipline, fee schedules, kit standards, safety protocols, and turf ground usage guidelines.",
  path: "/rules",
  keywords: [
    "Cricket Academy Rules and Regulations",
    "Player Attendance Policy",
    "Cricket Code of Conduct",
    "Ground Usage Guidelines",
    "Sports Academy Fee Discipline",
  ],
  ogTitle: "Academy Rules & Guidelines | CST Sports MIS",
  ogDescription:
    "Clear training discipline, attendance standards, fee policies, and ground safety guidelines for registered players.",
  twitterTitle: "Academy Rules & Conduct Guidelines | CST Sports MIS",
  twitterDescription:
    "Review training rules, attendance discipline, fee schedules, and ground usage policies.",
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
