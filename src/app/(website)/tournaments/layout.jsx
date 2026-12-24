import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Tournament Management Software & NRR Points Tables",
  description:
    "Organize cricket tournaments with team registrations, group pools, fixtures, match fee tracking, and live NRR points tables inside CST Sports MIS.",
  path: "/tournaments",
  keywords: [
    "Cricket Tournament Management Software",
    "Tournament Management",
    "Cricket Team Management",
    "Cricket Match Management Software",
    "Match Fee Management",
    "Cricket Academy MIS",
  ],
  ogTitle: "Cricket Tournament Management & NRR Standings | CST Sports MIS",
  ogDescription:
    "Run seamless leagues and academy championships with team squads, pools, fixtures, and real-time NRR standings.",
  twitterTitle: "Cricket Tournament Management Software | CST Sports MIS",
  twitterDescription:
    "Manage leagues, teams, fixtures, match fees, and points tables inside CST Sports MIS.",
});

export default function TournamentsLayout({ children }) {
  return children;
}
