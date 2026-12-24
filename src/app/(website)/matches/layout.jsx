import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Match, Team & Match Fee Management Software",
  description:
    "Manage cricket matches, Team A & Team B squads, external grounds, umpire fees, match fee collection, and live batting & bowling scorecards inside CST Sports MIS.",
  path: "/matches",
  keywords: [
    "Match Management",
    "Cricket Match Management Software",
    "Cricket Team Management",
    "Match Fee Management",
    "Match Fee",
    "MIS Cricket",
    "Cricket MIS",
  ],
  ogTitle: "Match, Team & Match Fee Management Software | CST Sports MIS",
  ogDescription:
    "Schedule academy and external-ground matches, validate 11-player squads, track match fees and umpires, and publish live innings scorecards.",
  twitterTitle: "Cricket Match, Team & Match Fee Management | CST Sports MIS",
  twitterDescription:
    "Track fixtures, teams, match fees, ground booking statuses, and live scorecards in CST Sports MIS.",
});

export default function MatchesLayout({ children }) {
  return children;
}
