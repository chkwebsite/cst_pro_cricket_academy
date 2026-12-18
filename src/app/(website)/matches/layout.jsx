import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Match Scheduling & Live Scorecards",
  description:
    "View fixtures, playing XI squads, match results, batting and bowling scorecards, and umpire assignments powered by CST Sports Match Management.",
  path: "/matches",
  keywords: [
    "Cricket Match Management Software",
    "Live Cricket Scorecard System",
    "Cricket Fixtures and Results",
    "Playing Squad Management",
    "Umpire Assignment Software",
    "Academy Match Tracker",
  ],
  ogTitle: "Match Scheduling & Scorecards | CST Sports MIS",
  ogDescription:
    "Schedule academy and club matches, assign squads and umpires, and publish live ball-by-ball or inning scorecards.",
  twitterTitle: "Cricket Match Management & Scorecards | CST Sports MIS",
  twitterDescription:
    "Track fixtures, squads, match officials, and detailed scorecards in CST Sports MIS.",
});

export default function MatchesLayout({ children }) {
  return children;
}
