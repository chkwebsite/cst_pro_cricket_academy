import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Tournament & Points Table Management",
  description:
    "Organize cricket tournaments with team registrations, group pools, automated fixtures, match fee tracking, and live NRR points tables in CST Sports MIS.",
  path: "/tournaments",
  keywords: [
    "Cricket Tournament Management Software",
    "Cricket League Management System",
    "Tournament Points Table and NRR",
    "Tournament Fixture Software",
    "Inter Academy Cricket Tournament",
    "Cricket Team Registration System",
  ],
  ogTitle: "Tournament & NRR Standings Software | CST Sports MIS",
  ogDescription:
    "Run seamless leagues and academy championships with team squads, pools, fixtures, and real-time NRR standings.",
  twitterTitle: "Cricket Tournament Management | CST Sports MIS",
  twitterDescription:
    "Manage leagues, teams, fixtures, and points tables inside CST Sports MIS.",
});

export default function TournamentsLayout({ children }) {
  return children;
}
