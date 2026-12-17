import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Academy Management Software Pricing & Free Trial India",
  description:
    "Compare plans for CST Cricket Academy Software India — a complete Sports Academy Management System, Sports Club Management Software, and Sports Fee Management Software starting with a 1-month free trial.",
  path: "/price",
  keywords: [
    "Cricket Academy Software Pricing",
    "Cricket Academy Registration Free Trial",
    "Cricket Academy MIS Subscription Plans",
    "Sports Academy SaaS Pricing",
    "Multi Branch Cricket Academy Plan",
  ],
  ogTitle:
    "Cricket Academy Management Software Pricing & Plans | Sports Academy Management System India",
  ogDescription:
    "Start with a 1-month free trial (₹0) or pick Monthly, Quarterly, Half-Yearly & Yearly plans for Cricket Academy Software India, Sports Club Management Software & Sports Fee Management Software.",
  twitterTitle:
    "Cricket Academy Management Software Plans & Free Trial | CST Sports India",
  twitterDescription:
    "Launch your Sports Academy Management System & Sports Fee Management Software with a 1-month free trial.",
});

export default function PriceLayout({ children }) {
  return children;
}
