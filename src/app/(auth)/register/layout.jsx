export const metadata = {
  title: "Register Your Cricket Academy (1-Month Free Trial)",
  description:
    "Create your cricket academy account on CST Sports Cloud MIS. Start a 1-month free trial to manage players, admissions, fees, coaches, ground slots, matches, and tournaments.",
  keywords: [
    "Register Cricket Academy",
    "Cricket Academy Free Trial Registration",
    "Create Cricket Academy MIS",
    "Cricket Academy Software Sign Up",
    "Player and Fee Management Setup",
    "CST Cricket Academy MIS",
  ],
  alternates: {
    canonical: "/register",
  },
  openGraph: {
    title: "Register Your Cricket Academy (Free Trial) | CST Cricket Academy MIS",
    description:
      "Register your cricket academy in 2 minutes and launch your cloud MIS for player, fee, ground, match, and tournament management.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/register`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Register Your Cricket Academy | CST Cricket Academy MIS",
    description:
      "Launch your cricket academy cloud MIS with a 1-month free trial.",
  },
};

export default function RegisterLayout({ children }) {
  return children;
}
