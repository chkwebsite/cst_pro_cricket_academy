import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Pro Cricket Store & Inventory | Sports Club Management Software India",
  description:
    "Shop cricket bats, protective kits, and gear — plus manage academy store stock and orders inside CST Cricket Academy Management Software & Sports Academy Management System India.",
  path: "/shop",
  keywords: [
    "Cricket Shop Online",
    "Cricket Academy Merchandise Store",
    "Buy Cricket Bat Online",
    "English Willow Cricket Bats",
    "Cricket Equipment and Kits",
    "Academy Store Inventory Management",
  ],
  ogTitle:
    "Pro Cricket Store | CST Cricket Academy Management Software & Club Store",
  ogDescription:
    "Order authentic cricket gear and manage club merchandise inventory through CST Sports Club Management Software India.",
  twitterTitle:
    "Pro Cricket Shop | CST Cricket Academy Software India",
  twitterDescription:
    "Cricket equipment store integrated with CST Sports Academy Management System.",
});

export default function ShopLayout({ children }) {
  return children;
}
