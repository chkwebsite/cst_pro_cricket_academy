import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "My Orders & Tracking — Pro Shop",
  description: "Track your cricket gear orders, shipments, and delivery status on CST Cricket Academy MIS.",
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
