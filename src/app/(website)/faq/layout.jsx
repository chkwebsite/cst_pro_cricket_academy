import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Frequently Asked Questions (FAQ) — Academy MIS & Admissions",
  description:
    "Answers to common questions about registering your cricket academy on CST Sports MIS, SaaS plans, 12-month fee matrix, player management, ground booking, tournaments, and admissions.",
  path: "/faq",
  keywords: [
    "Cricket Academy MIS FAQ",
    "Cricket Academy Registration Questions",
    "Academy Fee Management Software FAQ",
    "Ground Booking Software Questions",
    "Cricket Tournament MIS FAQ",
    "Cricket Academy Admissions FAQ",
  ],
  ogTitle: "Frequently Asked Questions (FAQ) | CST Cricket Academy MIS",
  ogDescription:
    "Find answers about cricket academy registration, SaaS subscriptions, player & fee management, ground bookings, and coaching admissions.",
  twitterTitle: "FAQ — Academy MIS & Admissions | CST Cricket Academy MIS",
  twitterDescription:
    "Everything you need to know about CST Cricket Academy MIS, plans, and operations.",
});

export default function FaqLayout({ children }) {
  return children;
}
