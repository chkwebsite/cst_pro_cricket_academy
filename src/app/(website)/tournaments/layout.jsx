export const metadata = {
  title: "Cricket Tournaments & League Cups | CST Cricket Academy",
  description:
    "Explore upcoming cricket tournaments, inter-academy championships, seasonal cups, team standings, fixtures, rules, and register your team online at CST Cricket Academy.",
  keywords: [
    "Cricket Tournaments",
    "Cricket League Cups",
    "Inter Academy Cricket Tournament",
    "Cricket Championship",
    "Corporate Cricket Cup",
    "Cricket Team Registration",
    "Live Tournament Schedule",
  ],
  openGraph: {
    title: "Cricket Tournaments & League Cups | CST Cricket Academy",
    description:
      "Explore upcoming cricket tournaments, championship cups, schedules, and register your team online.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/tournaments`,
  },
};

export default function TournamentsLayout({ children }) {
  return children;
}
