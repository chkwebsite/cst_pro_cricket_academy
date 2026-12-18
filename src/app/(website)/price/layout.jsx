import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Sports Academy Software Pricing & Plans",
  description:
    "Compare monthly, quarterly, half-yearly, and yearly CST Sports MIS subscription plans for Indian cricket and sports academies, starting with a 1-month free trial.",
  path: "/price",
  keywords: [
    "Cricket Academy Software Pricing",
    "Sports Academy Management Software Cost",
    "Sports Fee Management Software Plans",
    "Cricket Academy Free Trial India",
    "Multi Branch Academy Pricing",
    "CST Sports Subscription Plans",
  ],
  ogTitle: "Pricing & Subscription Plans | CST Sports MIS India",
  ogDescription:
    "Flexible monthly, quarterly, half-yearly, and yearly SaaS plans for growing and multi-branch sports academies with a 1-month free trial.",
  twitterTitle: "CST Sports MIS Pricing — Plans & 1-Month Free Trial",
  twitterDescription:
    "Compare Starter, Professional, and Enterprise academy management plans with transparent Indian billing.",
});

export default function PriceLayout({ children }) {
  return children;
}
