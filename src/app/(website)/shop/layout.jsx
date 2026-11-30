export const metadata = {
  title: "Pro Cricket Shop - Bats, Gear, Kits & Accessories | CST Cricket Academy",
  description:
    "Buy genuine professional cricket gear online: Grade 1 English willow bats, leather match balls, batting pads, gloves, helmets, and official academy team kits.",
  keywords: [
    "Cricket Shop",
    "Buy Cricket Bat Online",
    "English Willow Cricket Bats",
    "Cricket Batting Pads",
    "Leather Cricket Balls",
    "Cricket Helmet",
    "Cricket Kit Bag",
    "CST Cricket Academy Merchandise",
  ],
  openGraph: {
    title: "Pro Cricket Shop - Bats, Gear, Kits & Accessories | CST Cricket Academy",
    description:
      "Buy genuine professional cricket gear online with branch pickup or express delivery.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/shop`,
  },
};

export default function ShopLayout({ children }) {
  return children;
}
