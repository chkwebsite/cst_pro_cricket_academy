export const metadata = {
  title: "Academy SaaS Plans, Pricing & Free Registration",
  description:
    "Register your cricket academy with a 1-month free trial or choose flexible Monthly, Quarterly, Half-Yearly, and Yearly SaaS plans for player, fee, ground, match, and tournament management.",
  keywords: [
    "Cricket Academy Software Pricing",
    "Cricket Academy Registration Free Trial",
    "Cricket Academy MIS Subscription Plans",
    "Sports Academy SaaS Pricing",
    "Academy Fee Management Software Cost",
    "Multi Branch Cricket Academy Plan",
    "Cricket Academy Management System Free Trial",
  ],
  alternates: {
    canonical: "/price",
  },
  openGraph: {
    title: "Academy SaaS Plans, Pricing & Free Registration | CST Cricket Academy MIS",
    description:
      "Start your cricket academy with a 1-month free trial (₹0) or compare SaaS plans for complete player, fee, ground, coach, match, and tournament management.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/price`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Academy SaaS Plans & Free Trial Registration | CST Cricket Academy MIS",
    description:
      "Start with a 1-month free trial and run your entire cricket academy MIS in minutes.",
  },
};

export default function PriceLayout({ children }) {
  return children;
}
