import PageHeader from "../components/layout/PageHeader";
import ContactFormSection from "../components/contact/ContactFormSection";
import GoogleMapSection from "../components/contact/GoogleMapSection";
import FaqSection from "../components/home/FaqSection";
import CtaSection from "../components/home/CtaSection";
import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "Contact Us & Schedule an Academy MIS Live Demo",
  description:
    "Contact CST Sports to register your cricket academy, schedule a live MIS software demo, or book a coaching trial. Manage players, fees, grounds, matches, and tournaments effortlessly.",
  path: "/contact",
  keywords: [
    "Contact CST Sports",
    "Cricket Academy MIS Demo",
    "Register Cricket Academy Support",
    "Cricket Academy Software Onboarding",
    "Book Cricket Trial Contact",
  ],
  ogTitle: "Contact Us & Schedule an Academy MIS Live Demo | CST Cricket Academy MIS",
  ogDescription:
    "Get in touch for cricket academy registration, SaaS onboarding, live MIS product demos, or coaching admissions.",
  twitterTitle: "Contact & Schedule Academy MIS Demo | CST Cricket Academy MIS",
  twitterDescription:
    "Reach out for academy registration, SaaS onboarding, or live MIS demos.",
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
