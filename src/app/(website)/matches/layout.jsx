import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title:
    "Live Cricket Matches & Scorecards | Cricket Academy Management Software",
  description:
    "Schedule matches, manage playing squads, assign umpires & score innings live inside CST Cricket Academy Management Software, Sports Academy Management System, and Sports Club Management Software India.",
  path: "/matches",
  keywords: [
    "Cricket Match Management Software",
    "Live Cricket Scorecard System",
    "Cricket Fixtures and Results MIS",
    "Batting and Bowling Scorecard Tracker",
    "Academy Match Scheduling",
    "Umpire Assignment Management",
  ],
  ogTitle:
    "Match Management & Live Scorecards | Cricket Academy Software India",
  ogDescription:
    "Live innings scoring, squad selection & umpire tracking inside CST Sports Academy Management System & Sports Club Management Software.",
  twitterTitle:
    "Match Management & Live Scorecards | CST Cricket Academy Management Software",
  twitterDescription:
    "Live match scoring, fixtures, squads & umpires inside CST Cricket Academy Software India.",
});

export default function MatchesLayout({ children }) {
  return children;
}
