import { createWebsiteMetadata } from "../../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Order Confirmed — Pro Store",
  description: "Your cricket gear order has been confirmed on the CST Sports Pro Store.",
  path: "/order-success",
  canonical: false,
  robots: {
    index: false,
    follow: false,
  },
});

export default function OrderSuccessLayout({ children }) {
  return children;
}
