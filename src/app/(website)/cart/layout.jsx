import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Shopping Cart — Pro Store",
  description: "View and manage selected cricket gear and academy kits in your cart.",
  path: "/cart",
  canonical: false,
  robots: {
    index: false,
    follow: false,
  },
});

export default function CartLayout({ children }) {
  return children;
}
