import PricePage from "../price/page";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Academy Management Software & Sports Fee Management Pricing",
  description:
    "Compare subscription plans for CST Cricket Academy Software India — full-featured Cricket Academy Management Software, Sports Academy Management System, Sports Club Management Software, and Sports Fee Management Software with a 1-month free trial.",
  path: "/pricing",
  canonical: "/price",
  keywords: [
    "Cricket Academy Software Pricing",
    "Cricket Academy MIS Plans",
    "Sports Academy SaaS Subscription",
    "Cricket Academy Registration",
  ],
  ogTitle:
    "Cricket Academy Management Software & Sports Club Pricing | CST Sports India",
  ogDescription:
    "Transparent SaaS pricing for Cricket Academy Software India, Sports Academy Management System, Sports Club Management Software & Sports Fee Management Software.",
  twitterTitle:
    "Cricket Academy & Sports Fee Management Software Pricing | CST Sports",
  twitterDescription:
    "Start your Cricket Academy Management Software & Sports Academy Management System free trial today.",
});

export default function PricingPage() {
  return <PricePage />;
}
