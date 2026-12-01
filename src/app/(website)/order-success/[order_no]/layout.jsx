import { createWebsiteMetadata } from "../../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Order Confirmed — Pro Shop",
  description: "Your cricket gear order has been confirmed on CST Cricket Academy MIS Pro Shop.",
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
