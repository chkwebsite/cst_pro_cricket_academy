import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Pro Cricket Shop — Equipment, Kits & Academy Storefront",
  description:
    "Shop cricket bats, leather balls, batting pads, helmets, and academy kits online. Integrated with CST Cricket Academy MIS product, stock, and order management.",
  path: "/shop",
  keywords: [
    "Cricket Shop Online",
    "Cricket Academy Merchandise Store",
    "Buy Cricket Bat Online",
    "English Willow Cricket Bats",
    "Cricket Equipment and Kits",
    "Academy Store Inventory Management",
    "CST Cricket Academy Store",
  ],
  ogTitle: "Pro Cricket Shop — Equipment & Kits | CST Cricket Academy MIS",
  ogDescription:
    "Browse professional cricket bats, gear, kits, and accessories managed via CST Cricket Academy MIS.",
  twitterTitle: "Pro Cricket Shop — Equipment & Kits | CST Cricket Academy MIS",
  twitterDescription:
    "Professional cricket equipment, team kits, and accessories online.",
});

export default function ShopLayout({ children }) {
  return children;
}
