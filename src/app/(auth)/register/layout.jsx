import { createWebsiteMetadata } from "../../(website)/components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Register Your Academy — 1-Month Free Trial",
  description:
    "Register your cricket or sports academy on CST Sports MIS with a 1-month free trial. Manage players, admissions, fees, attendance, and branches in minutes.",
  path: "/register",
  keywords: [
    "Register Cricket Academy Online",
    "Sports Academy Software Free Trial",
    "Create Academy Account CST Sports",
    "Sports Academy Management Software Sign Up",
    "Cricket Academy Registration India",
  ],
  ogTitle: "Register Your Sports Academy Free Trial | CST Sports MIS",
  ogDescription:
    "Launch your sports academy on CST Sports MIS with a 1-month free trial covering admissions, 12-month fees, attendance, and match tools.",
  twitterTitle: "Register Your Academy Free Trial | CST Sports MIS",
  twitterDescription:
    "Start managing players, fees, attendance, coaches, and branches online with CST Sports MIS.",
});

export default function RegisterLayout({ children }) {
  return children;
}
