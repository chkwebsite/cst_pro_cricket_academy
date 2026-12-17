import PageHeader from "../components/layout/PageHeader";
import GalleryGridSection from "../components/gallery/GalleryGridSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Academy Photo & Video Gallery | Cricket Academy Management Software",
  description:
    "Browse match highlights, tournament albums, and net sessions organized inside CST Cricket Academy Management Software & Sports Academy Management System India.",
  path: "/gallery",
  keywords: [
    "Cricket Academy Gallery",
    "Cricket Match Photos and Videos",
    "Academy Gallery Management MIS",
    "Cricket Tournament Highlights",
    "Cricket Training Media Albums",
  ],
  ogTitle: "Academy Photo & Video Gallery | Cricket Academy Software India",
  ogDescription:
    "Explore training, match, and tournament albums managed via CST Sports Club Management Software & Cricket Academy Management Software.",
  twitterTitle: "Academy Gallery | CST Cricket Academy Software India",
  twitterDescription:
    "Match moments, net sessions, and albums managed inside CST Sports Academy Management System.",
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
