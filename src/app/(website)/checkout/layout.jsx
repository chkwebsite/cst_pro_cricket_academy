import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Secure Checkout — Pro Shop",
  description: "Complete your cricket equipment order securely with CST Cricket Academy MIS.",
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
