import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Book a Free Cricket Trial & Student Admission Enquiry",
  description:
    "Book a free cricket academy trial session online. Powered by CST Cricket Academy MIS student enquiry, follow-up, and digital player admission management.",
  path: "/book-free-trial",
  keywords: [
    "Book Free Cricket Trial",
    "Cricket Academy Admission Enquiry",
    "Student Enquiry Management MIS",
    "Cricket Academy Trial Registration",
    "Digital Player Onboarding",
    "Join Cricket Academy",
  ],
  ogTitle: "Book a Free Cricket Trial & Admission Enquiry | CST Cricket Academy MIS",
  ogDescription:
    "Register for a free cricket coaching trial session and digital admission assessment through CST Sports MIS.",
  twitterTitle: "Book a Free Cricket Trial | CST Cricket Academy MIS",
  twitterDescription:
    "Register for a free cricket trial session and digital admission assessment.",
});

export default function BookFreeTrialLayout({ children }) {
  return children;
}
