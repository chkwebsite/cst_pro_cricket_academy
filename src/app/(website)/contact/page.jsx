import PageHeader from "../components/layout/PageHeader";
import ContactFormSection from "../components/contact/ContactFormSection";
import GoogleMapSection from "../components/contact/GoogleMapSection";
import FaqSection from "../components/home/FaqSection";
import CtaSection from "../components/home/CtaSection";

export const metadata = {
  title: "Contact Us & Schedule an Academy MIS Live Demo",
  description:
    "Contact CST Sports to register your cricket academy, schedule a live MIS software demo, or book a coaching trial. Manage players, fees, grounds, matches, and tournaments effortlessly.",
  keywords: [
    "Contact CST Sports",
    "Cricket Academy MIS Demo",
    "Register Cricket Academy Support",
    "Cricket Academy Software Onboarding",
    "Book Cricket Trial Contact",
  ],
  alternates: {
    canonical: "/contact",
  },
  openGraph: {
    title: "Contact Us & Schedule an Academy MIS Live Demo | CST Cricket Academy MIS",
    description:
      "Get in touch for cricket academy registration, SaaS onboarding, live MIS product demos, or coaching admissions.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/contact`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Contact & Schedule Academy MIS Demo | CST Cricket Academy MIS",
    description:
      "Reach out for academy registration, SaaS onboarding, or live MIS demos.",
  },
};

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
