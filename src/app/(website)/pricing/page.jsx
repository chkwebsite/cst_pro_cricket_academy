import PricePage from "../price/page";

export const metadata = {
  title: "Academy Subscription Plans & Pricing",
  description:
    "Compare SaaS subscription plans for cricket academies. Start with a 1-month free trial to manage players, coaching batches, fee matrices, ground slots, matches, and tournaments.",
  keywords: [
    "Cricket Academy Software Pricing",
    "Cricket Academy MIS Plans",
    "Academy Fee Collection Software",
    "Sports Academy SaaS Subscription",
    "Cricket Academy Registration",
  ],
  alternates: {
    canonical: "/price",
  },
  openGraph: {
    title: "Academy Subscription Plans & Pricing | CST Cricket Academy MIS",
    description:
      "Transparent SaaS subscription plans for cricket academies — manage players, batches, ground bookings, matches, tournaments, and monthly fee collections.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/pricing`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Academy Subscription Plans & Pricing | CST Cricket Academy MIS",
    description:
      "Transparent SaaS plans for cricket academies with 1-month free trial.",
  },
};

export default function PricingPage() {
  return <PricePage />;
}
