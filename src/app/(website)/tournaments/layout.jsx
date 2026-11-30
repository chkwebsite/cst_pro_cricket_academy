export const metadata = {
  title: "Cricket Tournament Management, Teams, Points Table & NRR",
  description:
    "End-to-end cricket tournament management software: manage team registrations, squad rosters, group pools, fixtures, live scores, Net Run Rate (NRR) standings, and tournament winners.",
  keywords: [
    "Cricket Tournament Management Software",
    "Cricket League Management System",
    "Tournament Points Table and NRR",
    "Cricket Team and Squad Registration",
    "Tournament Fixture Generator",
    "Inter Academy Cricket Championship",
    "Cricket Tournament MIS",
  ],
  alternates: {
    canonical: "/tournaments",
  },
  openGraph: {
    title: "Cricket Tournament Management, Teams, Points Table & NRR | CST Cricket Academy MIS",
    description:
      "Organize cricket tournaments with team registration, group pools, fixtures, live scores, points tables, and NRR leaderboards in CST Sports MIS.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/tournaments`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Cricket Tournament Management & Standings | CST Cricket Academy MIS",
    description:
      "Complete tournament lifecycle: teams, groups, fixtures, live scores, NRR standings, and results.",
  },
};

export default function TournamentsLayout({ children }) {
  return children;
}
