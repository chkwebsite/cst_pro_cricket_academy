import {
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import { SAAS_FAQS } from "../data/platformData";

export const metadata = createWebsiteMetadata({
  title: "Frequently Asked Questions (FAQs) | CST Sports MIS",
  description:
    "Answers to the top 10 questions about CST Sports MIS: Sports Academy Management Software registration, multi-branch support, fee tracking, mobile app, and security.",
  path: "/faq",
  ogTitle: "FAQs — CST Sports Academy Management Software",
  ogDescription:
    "Accurate answers covering CST Sports MIS setup, pricing plans, mobile application, messaging, and data security.",
});

export default function FaqLayout({ children }) {
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "FAQs", path: "/faq" },
  ]);

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: SAAS_FAQS.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      {children}
    </>
  );
}
