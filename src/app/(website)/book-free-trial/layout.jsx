import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Book Free Trial & Admission Enquiry | Cricket Academy Software India",
  description:
    "Schedule a free cricket trial session online. Automated enquiry lead tracking and digital onboarding powered by CST Cricket Academy Management Software & Sports Academy Management System India.",
  path: "/book-free-trial",
  keywords: [
    "Book Free Cricket Trial",
    "Cricket Academy Admission Enquiry",
    "Student Enquiry Management MIS",
    "Cricket Academy Trial Registration",
    "Digital Player Onboarding",
    "Join Cricket Academy",
  ],
  ogTitle:
    "Book Free Cricket Trial & Admissions | Cricket Academy Management Software India",
  ogDescription:
    "Book your coaching trial session powered by CST Sports Academy Management System & Sports Club Management Software.",
  twitterTitle:
    "Book Free Trial | CST Cricket Academy Software India",
  twitterDescription:
    "Digital cricket trial booking & onboarding inside CST Cricket Academy Management Software.",
});

export default function BookFreeTrialLayout({ children }) {
  return children;
}
