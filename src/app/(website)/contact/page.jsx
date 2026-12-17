import PageHeader from "../components/layout/PageHeader";
import ContactFormSection from "../components/contact/ContactFormSection";
import GoogleMapSection from "../components/contact/GoogleMapSection";
import FaqSection from "../components/home/FaqSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Contact & Live Demo | Cricket Academy Software India",
  description:
    "Book a live demo of CST Cricket Academy Management Software India — all-in-one Sports Academy Management System, Sports Club Management Software, and Sports Fee Management Software.",
  path: "/contact",
  keywords: [
    "Contact CST Sports",
    "Cricket Academy MIS Demo",
    "Register Cricket Academy Support",
    "Cricket Academy Software Onboarding",
    "Book Cricket Trial Contact",
  ],
  ogTitle:
    "Contact & Live Demo | Cricket Academy Management Software & Sports Fee Management Software",
  ogDescription:
    "Get in touch to launch CST Cricket Academy Software India, Sports Academy Management System, and Sports Club Management Software.",
  twitterTitle: "Contact & Demo | CST Cricket Academy Software India",
  twitterDescription:
    "Schedule a demo of our Cricket Academy Management Software & Sports Fee Management Software.",
});

export default function ContactPage() {
  return (
    <>
      <PageHeader
        title="Contact &amp; Book a Free Trial"
        eyebrow="Get in Touch"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Contact Us"
      />
      <ContactFormSection />
      <GoogleMapSection />
      <FaqSection />
      <CtaSection />
    </>
  );
}
