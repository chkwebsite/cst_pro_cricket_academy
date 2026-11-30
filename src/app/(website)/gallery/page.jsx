import PageHeader from "../components/layout/PageHeader";
import GalleryGridSection from "../components/gallery/GalleryGridSection";
import CtaSection from "../components/home/CtaSection";

export const metadata = {
  title: "Academy Photo & Video Gallery Management",
  description:
    "Browse cricket academy albums, match highlights, tournament photos, net practice sessions, and trophy celebrations managed via the CST Cricket Academy MIS gallery module.",
  keywords: [
    "Cricket Academy Gallery",
    "Cricket Match Photos and Videos",
    "Academy Gallery Management MIS",
    "Cricket Tournament Highlights",
    "Cricket Training Media Albums",
  ],
  alternates: {
    canonical: "/gallery",
  },
  openGraph: {
    title: "Academy Photo & Video Gallery | CST Cricket Academy MIS",
    description:
      "Explore match moments, net practice sessions, and tournament highlights organized through CST Cricket Academy MIS.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/gallery`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Academy Photo & Video Gallery | CST Cricket Academy MIS",
    description:
      "Explore cricket academy training, match, and tournament albums.",
  },
};

export default function GalleryPage() {
  return (
    <>
      <PageHeader
        title="Moments From The Field"
        eyebrow="Our Galleries"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Gallery"
      />
      <GalleryGridSection />
      <CtaSection />
    </>
  );
}
