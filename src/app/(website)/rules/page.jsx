import PageHeader from "../components/layout/PageHeader";
import RulesListSection from "../components/rules/RulesListSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Academy Rules, Attendance & Ground Governance Guidelines",
  description:
    "Official cricket academy rules, player and parent code of conduct, attendance discipline, fee compliance, and ground safety policies for academies on CST Sports MIS.",
  path: "/rules",
  keywords: [
    "Cricket Academy Rules",
    "Academy Attendance Policy",
    "Cricket Code of Conduct",
    "Ground Usage Regulations",
    "Player Discipline Guidelines",
    "Academy Safety Standards",
  ],
  ogTitle: "Academy Rules, Attendance & Ground Governance | CST Cricket Academy MIS",
  ogDescription:
    "Review official cricket academy rules, attendance discipline, code of conduct, and ground safety guidelines.",
  twitterTitle: "Academy Rules & Code of Conduct | CST Cricket Academy MIS",
  twitterDescription:
    "Official academy discipline, attendance, uniform, and ground safety policies.",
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
