import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  GitBranch,
  Layers,
  MapPin,
  Shield,
} from "lucide-react";
import PageHeader from "../components/layout/PageHeader";
import {
  buildAbsoluteUrl,
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../components/lib/seo";
import FreeTrialAcademySetupForm from "../components/academy/FreeTrialAcademySetupForm";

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

const SETUP_STEPS = [
  {
    step: "1",
    title: "Create Academy.",
    icon: Building2,
    description:
      "Register your academy profile using the free trial form below to provision your isolated cloud tenant, Academy Code, and Academy Admin login credentials.",
  },
  {
    step: "2",
    title: "Create Branch.",
    icon: GitBranch,
    description:
      "Configure your main ground campus or additional city branches and assign dedicated Branch Admins with isolated branch permissions.",
  },
  {
    step: "3",
    title: "Create Academy Programs.",
    icon: BookOpen,
    description:
      "Define coaching programs by age group and fee cadence (monthly, quarterly, or annual) so 12-month fee tracking matrices generate automatically.",
  },
  {
    step: "4",
    title: "Create Coach.",
    icon: Award,
    description:
      "Add Head Coaches, batting/bowling specialists, and support staff with role-based web and Android mobile login access.",
  },
  {
    step: "5",
    title: "Create Batches.",
    icon: Layers,
    description:
      "Set up morning and evening training batches, map assigned coaches, and enroll admitted players for one-tap digital roll-call attendance.",
  },
  {
    step: "6",
    title: "Create Ground.",
    icon: MapPin,
    description:
      "Register your academy turf/matting grounds and booking slots—or request shared external grounds with automated cross-academy availability checks.",
  },
  {
    step: "7",
    title: "Create Teams.",
    icon: Shield,
    description:
      "Build academy U-14, U-16, U-19, or open squads and participating club teams ready for matches, squad checks, and tournament NRR standings.",
  },
];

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
    step: SETUP_STEPS.map((s) => ({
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

      {/* 7-Step Cricket Academy Setup Roadmap */}
      <section className="saas-section" id="setup-steps">
        <div className="saas-container">
          <div className="text-center mx-auto mb-5" style={{ maxWidth: "760px" }}>
            <span className="saas-eyebrow">Quick Onboarding Roadmap</span>
            <h2 className="saas-h2">
              How to Setup Cricket <em>Academy</em>
            </h2>
            <p className="saas-lead">
              Follow these 7 structured setup steps inside CST Sports MIS, then submit the form below to create your Academy &amp; Academy Admin account immediately.
            </p>
          </div>

          <div className="row g-4">
            {SETUP_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="col-md-6 col-lg-4">
                  <div className="saas-card h-100 d-flex flex-column justify-content-between">
                    <div>
                      <div className="d-flex align-items-center justify-content-between mb-3">
                        <span
                          className="d-inline-flex align-items-center justify-content-center fw-bold"
                          style={{
                            width: "40px",
                            height: "40px",
                            borderRadius: "12px",
                            background: "#10243A",
                            color: "#FFFFFF",
                            fontSize: "15px",
                          }}
                        >
                          {item.step}
                        </span>
                        <span
                          className="d-inline-flex align-items-center justify-content-center"
                          style={{
                            width: "38px",
                            height: "38px",
                            borderRadius: "10px",
                            background: "rgba(255, 107, 53, 0.12)",
                            color: "#FF6B35",
                          }}
                        >
                          <Icon size={19} />
                        </span>
                      </div>
                      <h3 className="saas-h3">
                        {item.step}. {item.title}
                      </h3>
                      <p
                        style={{
                          fontSize: "13.5px",
                          color: "#687487",
                          lineHeight: "1.65",
                          margin: 0,
                        }}
                      >
                        {item.description}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="col-md-6 col-lg-4">
              <div
                className="saas-card h-100 d-flex flex-column justify-content-center text-center"
                style={{
                  background: "linear-gradient(135deg, #10243A 0%, #073F3A 100%)",
                  color: "#FFFFFF",
                  border: "none",
                }}
              >
                <div className="fw-bold text-uppercase small mb-2" style={{ color: "#5EE6D0", letterSpacing: "0.08em" }}>
                  Ready to Begin?
                </div>
                <h3 className="saas-h3 text-white mb-2">
                  Start With Step 1 Right Below
                </h3>
                <p style={{ fontSize: "13px", color: "#D2DCE8", marginBottom: "18px" }}>
                  Create your Academy &amp; Admin login with a 1-Month Free Trial, then configure Steps 2–7 from your portal.
                </p>
                <div className="d-flex justify-content-center gap-2 flex-wrap">
                  <a href="#create-academy-form" className="saas-btn saas-btn--primary">
                    <span>Go to Form</span>
                    <ArrowRight size={15} />
                  </a>
                  <Link href="/price" className="saas-btn saas-btn--outlineLight">
                    <span>Compare Plans</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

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
