import {
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import { SAAS_FAQS } from "../data/platformData";

export const metadata = createWebsiteMetadata({
  title: "Frequently Asked Questions (FAQs)",
  description:
    "Get answers about CST Sports MIS setup, multi-branch academy management, 12-month fee tracking, role-based security, and booking a free demo.",
  path: "/faq",
  keywords: [
    "CST Sports MIS FAQs",
    "Sports Academy Software Questions",
    "Cricket Academy Software Setup",
    "Sports Fee Management Software FAQ",
    "Multi Branch Academy Software Help",
  ],
  ogTitle: "Frequently Asked Questions | CST Sports MIS",
  ogDescription:
    "Everything you need to know about academy registration, player fee collection, branch access, Android app, and data isolation.",
  twitterTitle: "FAQs — Sports Academy Management Software | CST Sports MIS",
  twitterDescription:
    "Quick answers on onboarding, pricing, player communication, security, and the CST Sports mobile app.",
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
