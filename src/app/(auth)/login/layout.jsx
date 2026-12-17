import { mergeSeoKeywords } from "../../(website)/components/lib/seo";

export const metadata = {
  title: "Sign In | Cricket Academy Management Software India",
  description:
    "Sign in to CST Cricket Academy Management Software & Sports Academy Management System India — access Sports Club Management Software & Sports Fee Management Software.",
  keywords: mergeSeoKeywords([
    "Cricket Academy MIS Login",
    "Academy Admin Portal Sign In",
    "Cricket Coach Login",
    "Player Portal Login",
    "CST Cricket Academy MIS",
  ]),
  alternates: {
    canonical: "/login",
  },
};

export default function LoginLayout({ children }) {
  return children;
}
