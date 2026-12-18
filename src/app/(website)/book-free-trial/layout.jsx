import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Book a Free Cricket Trial Session",
  description:
    "Register online for a cricket coaching assessment and free trial session. Student enquiries flow directly into academy onboarding inside CST Sports MIS.",
  path: "/book-free-trial",
  keywords: [
    "Book Free Cricket Trial",
    "Cricket Coaching Trial Session",
    "Cricket Academy Admission Enquiry",
    "Player Trial Registration Online",
    "Cricket Assessment India",
  ],
  ogTitle: "Book a Free Cricket Trial | CST Sports",
  ogDescription:
    "Schedule your on-ground cricket skill assessment and trial session online with automated academy follow-up.",
  twitterTitle: "Book a Free Cricket Trial | CST Sports",
  twitterDescription:
    "Register for an academy cricket coaching trial online in minutes.",
});

export default function BookFreeTrialLayout({ children }) {
  return children;
}
