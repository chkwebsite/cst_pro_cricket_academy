import PageHeader from "../components/layout/PageHeader";
import RulesListSection from "../components/rules/RulesListSection";

export const metadata = {
  title: "Academy Rules, Attendance & Ground Governance Guidelines",
  description:
    "Official cricket academy rules, player and parent code of conduct, attendance discipline, fee compliance, and ground safety policies for academies on CST Sports MIS.",
  keywords: [
    "Cricket Academy Rules",
    "Academy Attendance Policy",
    "Cricket Code of Conduct",
    "Ground Usage Regulations",
    "Player Discipline Guidelines",
    "Academy Safety Standards",
  ],
  alternates: {
    canonical: "/rules",
  },
  openGraph: {
    title: "Academy Rules, Attendance & Ground Governance | CST Cricket Academy MIS",
    description:
      "Review official cricket academy rules, attendance discipline, code of conduct, and ground safety guidelines.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/rules`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Academy Rules & Code of Conduct | CST Cricket Academy MIS",
    description:
      "Official academy discipline, attendance, uniform, and ground safety policies.",
  },
};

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
