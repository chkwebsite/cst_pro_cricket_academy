import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title:
    "FAQ — Cricket Academy Management Software & Sports Fee Management System",
  description:
    "Frequently asked questions about CST Cricket Academy Software India — Sports Academy Management System, Sports Club Management Software, Sports Fee Management Software, ground booking & admissions.",
  path: "/faq",
  keywords: [
    "Cricket Academy MIS FAQ",
    "Cricket Academy Registration Questions",
    "Ground Booking Software Questions",
    "Cricket Tournament MIS FAQ",
    "Cricket Academy Admissions FAQ",
  ],
  ogTitle:
    "FAQ | Cricket Academy Management Software & Sports Academy Management System India",
  ogDescription:
    "Answers about Cricket Academy Software India, SaaS trials, Sports Fee Management Software, Sports Club Management Software & coaching admissions.",
  twitterTitle: "FAQ | CST Cricket Academy Management Software India",
  twitterDescription:
    "Everything about CST Cricket Academy Software India, Sports Fee Management Software & admissions.",
});

export default function FaqLayout({ children }) {
  return children;
}
