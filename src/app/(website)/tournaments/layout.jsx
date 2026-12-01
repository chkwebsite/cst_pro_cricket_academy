import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Tournament Management, Teams, Points Table & NRR",
  description:
    "End-to-end cricket tournament management software: manage team registrations, squad rosters, group pools, fixtures, live scores, Net Run Rate (NRR) standings, and tournament winners.",
  path: "/tournaments",
  keywords: [
    "Cricket Tournament Management Software",
    "Cricket League Management System",
    "Tournament Points Table and NRR",
    "Cricket Team and Squad Registration",
    "Tournament Fixture Generator",
    "Inter Academy Cricket Championship",
    "Cricket Tournament MIS",
  ],
  ogTitle: "Cricket Tournament Management, Teams, Points Table & NRR | CST Cricket Academy MIS",
  ogDescription:
    "Organize cricket tournaments with team registration, group pools, fixtures, live scores, points tables, and NRR leaderboards in CST Sports MIS.",
  twitterTitle: "Cricket Tournament Management & Standings | CST Cricket Academy MIS",
  twitterDescription:
    "Complete tournament lifecycle: teams, groups, fixtures, live scores, NRR standings, and results.",
});

export default function TournamentsLayout({ children }) {
  return children;
}
