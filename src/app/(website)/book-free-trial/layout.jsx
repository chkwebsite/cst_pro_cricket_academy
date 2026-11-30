export const metadata = {
  title: "Book a Free Cricket Coaching Trial | CST Cricket Academy",
  description:
    "Register for a 1-day free cricket coaching trial session at CST Cricket Academy. Train with BCCI-certified coaches on real turf pitches and explore our facilities.",
  keywords: [
    "Book Free Cricket Trial",
    "Free Cricket Coaching Session",
    "Cricket Academy Trial Class",
    "Cricket Academy Free Demo",
    "Junior Cricket Trial",
    "Join Cricket Academy",
  ],
  openGraph: {
    title: "Book a Free Cricket Coaching Trial | CST Cricket Academy",
    description:
      "Register for a 1-day free cricket coaching trial session at CST Cricket Academy.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/book-free-trial`,
  },
};

export default function BookFreeTrialLayout({ children }) {
  return children;
}
