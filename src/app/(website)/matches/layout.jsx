export const metadata = {
  title: "Cricket Match Management, Fixtures & Live Scorecards",
  description:
    "Complete cricket match management in CST Sports MIS — schedule matches, assign teams, umpires & grounds, and track live innings, batting, bowling scorecards, and match results.",
  keywords: [
    "Cricket Match Management Software",
    "Live Cricket Scorecard System",
    "Cricket Fixtures and Results MIS",
    "Batting and Bowling Scorecard Tracker",
    "Academy Match Scheduling",
    "Umpire Assignment Management",
    "Cricket Match Innings Tracker",
  ],
  alternates: {
    canonical: "/matches",
  },
  openGraph: {
    title: "Cricket Match Management, Fixtures & Live Scorecards | CST Cricket Academy MIS",
    description:
      "Schedule cricket matches, manage playing squads, track live innings, and publish batting & bowling scorecards with CST Sports MIS.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/matches`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Cricket Match Management & Live Scorecards | CST Cricket Academy MIS",
    description:
      "Match scheduling, team squads, live innings, and detailed batting/bowling scorecards.",
  },
};

export default function MatchesLayout({ children }) {
  return children;
}
