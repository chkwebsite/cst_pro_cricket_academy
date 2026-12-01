import PageHeader from "../components/layout/PageHeader";
import GalleryGridSection from "../components/gallery/GalleryGridSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Academy Photo & Video Gallery Management",
  description:
    "Browse cricket academy albums, match highlights, tournament photos, net practice sessions, and trophy celebrations managed via the CST Cricket Academy MIS gallery module.",
  path: "/gallery",
  keywords: [
    "Cricket Academy Gallery",
    "Cricket Match Photos and Videos",
    "Academy Gallery Management MIS",
    "Cricket Tournament Highlights",
    "Cricket Training Media Albums",
  ],
  ogTitle: "Academy Photo & Video Gallery | CST Cricket Academy MIS",
  ogDescription:
    "Explore match moments, net practice sessions, and tournament highlights organized through CST Cricket Academy MIS.",
  twitterTitle: "Academy Photo & Video Gallery | CST Cricket Academy MIS",
  twitterDescription:
    "Explore cricket academy training, match, and tournament albums.",
});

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
