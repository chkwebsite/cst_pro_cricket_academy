import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title:
    "Tournament & Points Table Management | Sports Club Management Software",
  description:
    "Run leagues, team registrations, pools, fixtures & NRR standings using CST Cricket Academy Management Software, Sports Academy Management System & Sports Club Management Software India.",
  path: "/tournaments",
  keywords: [
    "Cricket Tournament Management Software",
    "Cricket League Management System",
    "Tournament Points Table and NRR",
    "Cricket Team and Squad Registration",
    "Tournament Fixture Generator",
    "Inter Academy Cricket Championship",
  ],
  ogTitle:
    "Tournament Management & NRR Standings | Cricket Academy Software India",
  ogDescription:
    "Organize tournaments, fixtures, match fees & live NRR leaderboards with CST Sports Academy Management System & Sports Fee Management Software.",
  twitterTitle:
    "Tournament Management | CST Sports Club Management Software India",
  twitterDescription:
    "Team squads, group pools, fixtures & NRR standings in CST Cricket Academy Management Software.",
});

export default function TournamentsLayout({ children }) {
  return children;
}
