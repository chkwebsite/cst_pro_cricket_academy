"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Building2,
  ShieldCheck,
  LayoutDashboard,
  ArrowRight,
  Check,
  UserCheck,
  CheckCircle2,
} from "lucide-react";
import AcademyForm, {
  getEmptyAcademy,
  buildAcademyFormData,
} from "@/app/next_panel/academies/AcademyForm";

const ACADEMY_CREATION_STEPS = [
  {
    step: "01",
    title: "Select Your Plan",
    tag: "1 Month Free Trial",
    desc: "Start instantly with the 1-Month Free Trial (₹0, no card required) or pick Monthly, Quarterly, Half-Yearly, or Yearly plans.",
    icon: Sparkles,
    accent: "red",
  },
  {
    step: "02",
    title: "Fill Academy Details",
    tag: "2-Min Setup",
    desc: "Enter your Academy Name, unique Academy Code, Contact Person, Email, Phone, Campus Address, and Admin Login Password.",
    icon: Building2,
    accent: "green",
  },
  {
    step: "03",
    title: "Instant Cloud Provisioning",
    tag: "Tenant Isolated",
    desc: "Your isolated academy workspace, Academy Admin account, Appointment ID, and active subscription are generated automatically.",
    icon: ShieldCheck,
    accent: "navy",
  },
  {
    step: "04",
    title: "Launch & Manage Everything",
    tag: "Full Control",
    desc: "Sign in to your dashboard to add branches, assign coaches, enroll players, track 12-month fees, and score live matches.",
    icon: LayoutDashboard,
    accent: "teal",
  },
];

export default function HowToCreateAcademySection({
  tag = "How To Create Academy",
  title = "LAUNCH YOUR ACADEMY IN 4 SIMPLE STEPS",
  subtitle = "Set up your own cloud-managed cricket academy in minutes — from free trial registration to multi-branch operations.",
}) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [freePlan, setFreePlan] = useState(null);
  const [academyValues, setAcademyValues] = useState(getEmptyAcademy);
  const [academyLogoFile, setAcademyLogoFile] = useState(null);
  const [creatingAcademy, setCreatingAcademy] = useState(false);
  const [academyError, setAcademyError] = useState(null);
  const [createdResult, setCreatedResult] = useState(null);

  useEffect(() => {
    if (!showCreateModal) return;

    document.body.style.overflow = "hidden";
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !creatingAcademy) {
        setShowCreateModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showCreateModal, creatingAcademy]);

  const handleOpenCreateModal = async () => {
    setAcademyValues(getEmptyAcademy());
    setAcademyLogoFile(null);
    setAcademyError(null);
    setCreatedResult(null);
    setShowCreateModal(true);

    if (!freePlan) {
      try {
        const res = await fetch("/api/subscription-plans?status=1");
        const json = await res.json();
        if (res.ok && json.success && Array.isArray(json.data)) {
          const matchedFree = json.data.find((p) => Number(p.price) === 0);
          if (matchedFree) {
            setFreePlan(matchedFree);
          }
        }
      } catch {
        // Backend register-academy resolves the active free plan automatically
      }
    }
  };

  const handleCreateAcademySubmit = async (e) => {
    e.preventDefault();
    setCreatingAcademy(true);
    setAcademyError(null);

    try {
      const formData = buildAcademyFormData(academyValues, academyLogoFile);
      if (freePlan?.id) {
        formData.append("plan_id", String(freePlan.id));
      }

      const res = await fetch("/api/public/register-academy", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        if (json?.errors) {
          setAcademyError({ errors: json.errors });
        } else {
          setAcademyError(
            json?.message || "Failed to create academy. Please check your details."
          );
        }
        return;
      }

      setCreatedResult(json.data);
    } catch (err) {
      setAcademyError(err?.message || "Failed to create academy.");
    } finally {
      setCreatingAcademy(false);
    }
  };

  return (
    <section
      className="section section--cream academy-guide"
      id="how-to-create-academy"
    >
      <div className="container">
        <div className="section-head" data-reveal>
          <span className="eyebrow">{tag}</span>
          <h2 className="title">
            LAUNCH YOUR ACADEMY IN <em>4 SIMPLE STEPS</em>
          </h2>
          <p className="lead">{subtitle}</p>
        </div>

        <div className="academy-guide__grid">
          {ACADEMY_CREATION_STEPS.map((item, idx) => {
            const IconComp = item.icon;
            return (
              <article
                key={item.step}
                className={`card academy-step academy-step--${item.accent}`}
                data-reveal
                style={{ "--d": idx }}
              >
                <div className="academy-step__top">
                  <div className="academy-step__icon">
                    <IconComp size={24} />
                  </div>
                  <span className="academy-step__num">STEP {item.step}</span>
                </div>

                <span className="academy-step__pill">{item.tag}</span>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </article>
            );
          })}
        </div>

        <div className="academy-guide__banner" data-reveal>
          <div className="academy-guide__banner-copy">
            <div className="academy-guide__badges">
              <span>
                <CheckCircle2 size={15} />
                1-Month Free Trial (₹0)
              </span>
              <span>
                <CheckCircle2 size={15} />
                Instant Admin Portal
              </span>
              <span>
                <CheckCircle2 size={15} />
                5-Day Expiry Grace Period
              </span>
            </div>
            <h3>Ready to create your cricket academy?</h3>
            <p>
              Register your academy and Academy Admin login in under two minutes,
              or compare all SaaS subscription plans first.
            </p>
          </div>

          <div className="academy-guide__actions">
            <button
              type="button"
              className="btn btn--red"
              onClick={handleOpenCreateModal}
            >
              Create Free Academy
              <ArrowRight size={16} />
            </button>
            <Link className="btn btn--ghost" href="/price">
              View SaaS Plans
            </Link>
            <Link className="academy-guide__login-link" href="/login?tab=academy">
              Already have an academy? Sign In →
            </Link>
          </div>
        </div>
      </div>

      {showCreateModal && (
        <div
          className="modal show d-block"
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
          aria-labelledby="homeCreateAcademyModalTitle"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.65)", zIndex: 1055 }}
          onClick={() => {
            if (!creatingAcademy) setShowCreateModal(false);
          }}
        >
          <div
            className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-content rounded-4 border-0 shadow-lg overflow-hidden">
              <div
                className="modal-header border-bottom p-4"
                style={{ background: "#062f38", color: "#ffffff" }}
              >
                <div className="d-flex align-items-center gap-3">
                  <div className="rounded-3 bg-success bg-opacity-25 p-2 text-success-emphasis d-flex align-items-center justify-content-center">
                    <Building2 size={22} className="text-white" />
                  </div>
                  <div>
                    <span
                      className="small text-white-50 text-uppercase fw-bold"
                      style={{ fontSize: "0.7rem", letterSpacing: "0.06em" }}
                    >
                      Free Trial Academy Registration
                    </span>
                    <h5
                      id="homeCreateAcademyModalTitle"
                      className="modal-title fw-bold text-white mb-0"
                    >
                      Create Your Academy ({freePlan?.plan_name || "One Month Free"})
                    </h5>
                    <span className="small text-info fw-semibold">
                      1 Month Free Trial · Instant Academy Admin Account Setup
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  aria-label="Close"
                  onClick={() => setShowCreateModal(false)}
                  disabled={creatingAcademy}
                />
              </div>

              <div className="modal-body p-4">
                {createdResult ? (
                  <div className="py-3">
                    <div className="text-center mb-4">
                      <div className="rounded-circle bg-success text-white d-inline-flex p-3 mb-3 shadow">
                        <Check size={32} strokeWidth={3} />
                      </div>
                      <h4 className="fw-bold text-dark mb-1">
                        Academy &amp; Admin Account Created!
                      </h4>
                      <p className="text-muted small mb-0">
                        Your academy{" "}
                        <strong>{createdResult.academy?.academy_name}</strong> is
                        live with{" "}
                        <strong>{createdResult.subscription?.plan_name}</strong>.
                      </p>
                    </div>

                    <div className="row g-3 mb-4">
                      <div className="col-md-6">
                        <div className="p-3 rounded-3 bg-light border h-100">
                          <div className="d-flex align-items-center gap-2 mb-2 text-dark fw-bold small">
                            <UserCheck size={16} className="text-success" />
                            <span>Academy Admin Account</span>
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Name:</strong> {createdResult.admin?.name}
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Login Email:</strong>{" "}
                            {createdResult.admin?.email}
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Appointment No:</strong>{" "}
                            <span className="font-monospace fw-semibold text-dark">
                              {createdResult.admin?.appointment_no}
                            </span>
                          </div>
                          <div className="small text-secondary">
                            <strong>Role:</strong>{" "}
                            {createdResult.admin?.user_type}
                          </div>
                        </div>
                      </div>

                      <div className="col-md-6">
                        <div className="p-3 rounded-3 bg-light border h-100">
                          <div className="d-flex align-items-center gap-2 mb-2 text-dark fw-bold small">
                            <ShieldCheck size={16} className="text-primary" />
                            <span>Subscription Details</span>
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Academy Code:</strong>{" "}
                            <span className="font-monospace">
                              {createdResult.academy?.academy_code}
                            </span>
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Plan:</strong>{" "}
                            {createdResult.subscription?.plan_name} (FREE)
                          </div>
                          <div className="small text-secondary mb-1">
                            <strong>Valid From:</strong>{" "}
                            {createdResult.subscription?.start_date}
                          </div>
                          <div className="small text-secondary">
                            <strong>Valid Till:</strong>{" "}
                            {createdResult.subscription?.end_date}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="d-flex flex-wrap justify-content-center gap-2">
                      <Link
                        href="/login?tab=academy"
                        className="btn btn-primary px-4 py-2 rounded-pill fw-semibold d-inline-flex align-items-center gap-2"
                        onClick={() => setShowCreateModal(false)}
                      >
                        <span>Sign In as Academy Admin</span>
                        <ArrowRight size={15} />
                      </Link>
                      <button
                        type="button"
                        className="btn btn-outline-secondary px-4 py-2 rounded-pill"
                        onClick={() => setShowCreateModal(false)}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                ) : (
                  <AcademyForm
                    formId="homeCreateAcademyForm"
                    values={academyValues}
                    onChange={setAcademyValues}
                    onSubmit={handleCreateAcademySubmit}
                    error={academyError}
                    loading={creatingAcademy}
                    onLogoFileChange={setAcademyLogoFile}
                    hideStatus={true}
                    showAdminPassword={true}
                  />
                )}
              </div>

              {!createdResult && (
                <div className="modal-footer border-top px-4 py-3 bg-light">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setShowCreateModal(false)}
                    disabled={creatingAcademy}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="homeCreateAcademyForm"
                    className="btn btn-success fw-semibold px-4 d-inline-flex align-items-center gap-2"
                    disabled={creatingAcademy}
                  >
                    {creatingAcademy ? (
                      <>
                        <span
                          className="spinner-border spinner-border-sm"
                          role="status"
                        ></span>
                        <span>Creating Academy &amp; Admin...</span>
                      </>
                    ) : (
                      <>
                        <span>Create Academy &amp; Admin Account</span>
                        <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
