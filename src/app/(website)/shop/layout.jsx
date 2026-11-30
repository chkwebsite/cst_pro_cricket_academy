export const metadata = {
  title: "Pro Cricket Shop — Equipment, Kits & Academy Storefront",
  description:
    "Shop cricket bats, leather balls, batting pads, helmets, and academy kits online. Integrated with CST Cricket Academy MIS product, stock, and order management.",
  keywords: [
    "Cricket Shop Online",
    "Cricket Academy Merchandise Store",
    "Buy Cricket Bat Online",
    "English Willow Cricket Bats",
    "Cricket Equipment and Kits",
    "Academy Store Inventory Management",
    "CST Cricket Academy Store",
  ],
  alternates: {
    canonical: "/shop",
  },
  openGraph: {
    title: "Pro Cricket Shop — Equipment & Kits | CST Cricket Academy MIS",
    description:
      "Browse professional cricket bats, gear, kits, and accessories managed via CST Cricket Academy MIS.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/shop`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Pro Cricket Shop — Equipment & Kits | CST Cricket Academy MIS",
    description:
      "Professional cricket equipment, team kits, and accessories online.",
  },
};

export default function ShopLayout({ children }) {
  return children;
}
