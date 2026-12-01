import PricePage from "../price/page";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Academy Subscription Plans & Pricing",
  description:
    "Compare SaaS subscription plans for cricket academies. Start with a 1-month free trial to manage players, coaching batches, fee matrices, ground slots, matches, and tournaments.",
  path: "/pricing",
  canonical: "/price",
  keywords: [
    "Cricket Academy Software Pricing",
    "Cricket Academy MIS Plans",
    "Academy Fee Collection Software",
    "Sports Academy SaaS Subscription",
    "Cricket Academy Registration",
  ],
  ogTitle: "Academy Subscription Plans & Pricing | CST Cricket Academy MIS",
  ogDescription:
    "Transparent SaaS subscription plans for cricket academies — manage players, batches, ground bookings, matches, tournaments, and monthly fee collections.",
  twitterTitle: "Academy Subscription Plans & Pricing | CST Cricket Academy MIS",
  twitterDescription:
    "Transparent SaaS plans for cricket academies with 1-month free trial.",
});

export default function PricingPage() {
  return <PricePage />;
}
