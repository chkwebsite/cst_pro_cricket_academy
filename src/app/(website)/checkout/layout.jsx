import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Secure Checkout — Pro Store",
  description: "Complete your cricket equipment order securely on CST Sports.",
  path: "/checkout",
  canonical: false,
  robots: {
    index: false,
    follow: false,
  },
});

export default function CheckoutLayout({ children }) {
  return children;
}
