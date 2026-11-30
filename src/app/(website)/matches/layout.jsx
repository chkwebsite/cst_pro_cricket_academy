export const metadata = {
  title: "Live Cricket Matches, Fixtures & Scorecards | CST Cricket Academy",
  description:
    "Follow live cricket match updates, upcoming tournament fixtures, match results, team scores, and ball-by-ball scorecards at CST Cricket Academy.",
  keywords: [
    "Live Cricket Matches",
    "Cricket Fixtures",
    "Academy Match Scorecard",
    "Cricket Tournament Scores",
    "Live Cricket Score Updates",
    "Match Schedule",
  ],
  openGraph: {
    title: "Live Cricket Matches, Fixtures & Scorecards | CST Cricket Academy",
    description:
      "Follow live cricket matches, view upcoming fixtures, results, and detailed team scorecards.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/matches`,
  },
};

export default function MatchesLayout({ children }) {
  return children;
}
