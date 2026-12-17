import { mergeSeoKeywords } from "../../(website)/components/lib/seo";

export const metadata = {
  title:
    "Register Your Academy (Free Trial) | Cricket Academy Software India",
  description:
    "Register your cricket academy on CST Sports — India's cloud Cricket Academy Management Software, Sports Academy Management System, Sports Club Management Software & Sports Fee Management Software.",
  keywords: mergeSeoKeywords([
    "Register Cricket Academy",
    "Cricket Academy Free Trial Registration",
    "Create Cricket Academy MIS",
    "Cricket Academy Software Sign Up",
    "CST Cricket Academy MIS",
  ]),
  alternates: {
    canonical: "/register",
  },
  openGraph: {
    title:
      "Register Your Cricket Academy (Free Trial) | Cricket Academy Software India",
    description:
      "Start a 1-month free trial of CST Cricket Academy Management Software, Sports Academy Management System & Sports Fee Management Software.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/register`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Register Your Cricket Academy | Cricket Academy Software India",
    description:
      "Launch CST Cricket Academy Management Software, Sports Club & Sports Fee Management Software with a free trial.",
  },
};

export default function RegisterLayout({ children }) {
  return children;
}
