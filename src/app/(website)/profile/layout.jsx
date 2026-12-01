import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "My Profile & Account Settings",
  description: "Manage your CST Cricket Academy MIS member profile, contact info, and account security settings.",
  path: "/profile",
  canonical: false,
  robots: {
    index: false,
    follow: false,
  },
});

export default function ProfileLayout({ children }) {
  return children;
}
