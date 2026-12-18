import Link from "next/link";
import { MapPin, Phone, Mail, Clock, GraduationCap, ArrowRight } from "lucide-react";
import PageHeader from "../components/layout/PageHeader";
import GoogleMapSection from "../components/contact/GoogleMapSection";
import DemoEnquiryForm from "../components/saas/DemoEnquiryForm";
import SaasFaqSection from "../components/saas/SaasFaqSection";
import {
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import { COMPANY_CONTACT } from "../data/platformData";

export const metadata = createWebsiteMetadata({
  title: "Contact Us & Book a Free Live Demo",
  description:
    "Schedule a personalized demo of CST Sports MIS for your cricket or sports academy. Contact our Gurugram team by phone, email, or the online demo enquiry form.",
  path: "/contact",
  keywords: [
    "Book Free Demo Sports Academy Software",
    "CST Sports Contact India",
    "Cricket Academy Software Demo",
    "Sports Academy MIS Enquiry",
    "Sports Club Software Support",
  ],
  ogTitle: "Contact CST Sports & Book a Free Software Demo",
  ogDescription:
    "Book a live walkthrough of player admissions, 12-month fee matrix, attendance, and branch controls with the CST Sports team.",
  twitterTitle: "Contact Us & Book a Free Demo | CST Sports MIS",
  twitterDescription:
    "Talk to our team in Gurugram or submit your academy details for a personalized CST Sports MIS walkthrough.",
});

export default function ContactPage() {
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Contact Us", path: "/contact" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title="Contact Us & Demo Enquiry"
        eyebrow="Get in Touch"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Contact Us"
      />

      <section className="saas-section">
        <div className="saas-container">
          <div className="row g-4 g-lg-5 align-items-start">
            <div className="col-lg-5">
              <span className="saas-eyebrow">Direct Support &amp; Sales</span>
              <h2 className="saas-h2">
                Schedule Your Personalized <em>Walkthrough</em>
              </h2>
              <p className="saas-lead mb-4">
                Have questions about multi-branch isolation, 12-month fee collection, or migrating your existing players? Reach out directly or submit the enquiry form.
              </p>

              <div className="d-grid gap-3 mb-4">
                <div className="saas-card d-flex align-items-start gap-3 p-3">
                  <MapPin size={20} color="#FF6B35" className="flex-shrink-0 mt-1" />
                  <div>
                    <div className="fw-bold text-dark small">Office Address</div>
                    <div className="small text-muted">{COMPANY_CONTACT.address}</div>
                  </div>
                </div>

                <div className="saas-card d-flex align-items-start gap-3 p-3">
                  <Phone size={20} color="#073F3A" className="flex-shrink-0 mt-1" />
                  <div>
                    <div className="fw-bold text-dark small">Phone Numbers</div>
                    <div className="small">
                      <a
                        href={`tel:${COMPANY_CONTACT.phone.replace(/[^0-9+]/g, "")}`}
                        className="text-decoration-none text-dark fw-semibold"
                      >
                        {COMPANY_CONTACT.phone}
                      </a>
                      {" · "}
                      <a
                        href={`tel:${COMPANY_CONTACT.alternatePhone.replace(/[^0-9+]/g, "")}`}
                        className="text-decoration-none text-dark fw-semibold"
                      >
                        {COMPANY_CONTACT.alternatePhone}
                      </a>
                    </div>
                  </div>
                </div>

                <div className="saas-card d-flex align-items-start gap-3 p-3">
                  <Mail size={20} color="#10243A" className="flex-shrink-0 mt-1" />
                  <div>
                    <div className="fw-bold text-dark small">Email Support</div>
                    <a
                      href={`mailto:${COMPANY_CONTACT.email}`}
                      className="small text-decoration-none text-dark fw-semibold"
                    >
                      {COMPANY_CONTACT.email}
                    </a>
                  </div>
                </div>

                <div className="saas-card d-flex align-items-start gap-3 p-3">
                  <Clock size={20} color="#073F3A" className="flex-shrink-0 mt-1" />
                  <div>
                    <div className="fw-bold text-dark small">Operating Hours</div>
                    <div className="small text-muted">{COMPANY_CONTACT.hours}</div>
                  </div>
                </div>
              </div>

              <div
                className="p-4 rounded-4"
                style={{
                  background: "#10243A",
                  color: "#FFFFFF",
                }}
              >
                <div className="d-flex align-items-center gap-2 fw-bold mb-2">
                  <GraduationCap size={18} color="#FF6B35" />
                  <span>Looking for Player Coaching Admissions?</span>
                </div>
                <p style={{ fontSize: "13px", color: "#D2DCE8", marginBottom: "14px" }}>
                  Students &amp; parents looking to join a cricket coaching trial at a campus can book a free trial directly.
                </p>
                <Link href="/book-free-trial" className="saas-btn saas-btn--outlineLight py-2 px-3" style={{ fontSize: "13px", minHeight: "38px" }}>
                  <span>Student Coaching Trial Form</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>

            <div className="col-lg-7">
              <DemoEnquiryForm />
            </div>
          </div>
        </div>
      </section>

      <GoogleMapSection />
      <SaasFaqSection showAllLink={false} />
    </>
  );
}
