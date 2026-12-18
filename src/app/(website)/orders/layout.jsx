import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "My Orders & Tracking — Pro Store",
  description: "Track your cricket gear orders, shipments, and delivery status on CST Sports.",
  path: "/orders",
  canonical: false,
  robots: {
    index: false,
    follow: false,
  },
});

export default function OrdersLayout({ children }) {
  return children;
}
