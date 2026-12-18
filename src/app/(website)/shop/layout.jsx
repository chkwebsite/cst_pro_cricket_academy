import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Pro Cricket Store & Academy Equipment",
  description:
    "Shop English and Kashmir willow bats, protective pads, helmets, and cricket kits integrated with CST Sports academy store inventory and order tracking.",
  path: "/shop",
  keywords: [
    "Pro Cricket Store India",
    "Buy Cricket Equipment Online",
    "Cricket Bats and Protective Kits",
    "Academy Merchandise Store",
    "Sports Club Store Management",
    "Cricket Gear Online",
  ],
  ogTitle: "Pro Cricket Store & Gear | CST Sports MIS",
  ogDescription:
    "Authentic cricket bats, kits, and training equipment connected directly with CST Sports academy inventory and order management.",
  twitterTitle: "Pro Cricket Store & Kits | CST Sports",
  twitterDescription:
    "Browse cricket bats, pads, gloves, and training equipment in the CST Pro Store.",
});

export default function ShopLayout({ children }) {
  return children;
}
