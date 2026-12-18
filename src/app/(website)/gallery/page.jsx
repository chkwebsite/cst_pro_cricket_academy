import PageHeader from "../components/layout/PageHeader";
import GalleryGridSection from "../components/gallery/GalleryGridSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Cricket Academy Photo & Video Gallery",
  description:
    "Explore training session photos, match highlights, and tournament media albums organized by category inside CST Sports MIS.",
  path: "/gallery",
  keywords: [
    "Cricket Academy Gallery",
    "Match Photos and Videos",
    "Academy Media Management",
    "Cricket Tournament Highlights",
    "Cricket Training Photos",
  ],
  ogTitle: "Academy Photo & Video Gallery | CST Sports MIS",
  ogDescription:
    "Browse curated training, match-day, and championship albums published through CST Sports MIS.",
  twitterTitle: "Academy Photo & Video Gallery | CST Sports MIS",
  twitterDescription:
    "Training sessions, match highlights, and tournament photo albums on CST Sports.",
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
