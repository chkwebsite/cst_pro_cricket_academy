import PageHeader from "../components/layout/PageHeader";
import {
  buildAbsoluteUrl,
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import FreeTrialAcademySetupForm from "../components/academy/FreeTrialAcademySetupForm";
import CreateAcademyRoadmapSection from "../components/academy/CreateAcademyRoadmapSection";
import { CREATE_ACADEMY_STEPS } from "../components/academy/createAcademyStepsData";

export const metadata = createWebsiteMetadata({
  title: "Create Your Cricket Academy — 7-Step Setup & Free Trial",
  description:
    "Follow 7 clear onboarding steps to set up your digital cricket academy — Create Academy, Branch, Programs, Coach, Batches, Ground, and Teams — with a 1-Month Free Trial.",
  path: "/create-academy",
  keywords: [
    "Create Cricket Academy Online",
    "How to Setup Cricket Academy Software",
    "Cricket Academy Management Software",
    "Sports Academy ERP Onboarding",
    "Academy Free Trial Registration",
    "Cricket MIS Setup Guide",
  ],
  ogTitle: "Create Your Cricket Academy | 7-Step Setup & 1-Month Free Trial",
  ogDescription:
    "Launch your cricket academy digitally in 7 steps: Create Academy, Branch, Programs, Coach, Batches, Ground, and Teams inside CST Sports MIS.",
  twitterTitle: "Create Your Cricket Academy | CST Sports MIS",
  twitterDescription:
    "Step-by-step cricket academy setup guide and instant 1-month free trial registration form.",
});

export default function CreateAcademyPage() {
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Create Academy", path: "/create-academy" },
  ]);

  const howToJsonLd = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: "How to Setup Cricket Academy on CST Sports MIS",
    description:
      "Complete 7-step workflow to launch and configure your digital cricket academy inside CST Sports MIS.",
    totalTime: "PT10M",
    step: CREATE_ACADEMY_STEPS.map((s) => ({
      "@type": "HowToStep",
      position: Number(s.step),
      name: `${s.step}. ${s.title}`,
      text: s.description,
      url: buildAbsoluteUrl("/create-academy#create-academy-form"),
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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howToJsonLd) }}
      />

      <PageHeader
        title="Create Your Academy"
        eyebrow="1-Month Free Trial Onboarding"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Create Academy"
      />

      {/* Interactive 7-Step Cards + 16-Step Setup Workflow + Image Gallery Popups */}
      <CreateAcademyRoadmapSection />

      {/* Create Academy Registration Form (Matching /price Free Trial Popup Form) */}
      <section className="saas-section saas-section--white" id="create-academy-form">
        <div className="saas-container" style={{ maxWidth: "900px" }}>
          <div className="text-center mx-auto mb-4" style={{ maxWidth: "680px" }}>
            <span className="saas-eyebrow">Step 1 · Instant Provisioning</span>
            <h2 className="saas-h2">
              Create Your Cricket <em>Academy</em>
            </h2>
            <p className="saas-lead">
              Fill out your academy details and admin credentials below to activate your 1-Month Free Trial workspace.
            </p>
          </div>

          <div className="rounded-4 border shadow-lg overflow-hidden">
            <FreeTrialAcademySetupForm formId="createAcademyPageForm" />
          </div>
        </div>
      </section>
    </>
  );
}
