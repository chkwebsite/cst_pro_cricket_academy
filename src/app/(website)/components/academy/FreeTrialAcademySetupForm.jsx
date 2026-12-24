"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Check, ShieldCheck, UserCheck } from "lucide-react";
import AcademyForm, {
  buildAcademyFormData,
  getEmptyAcademy,
} from "@/app/next_panel/academies/AcademyForm";

/**
 * Reusable Free Trial Academy Registration form shared between the
 * /price modal popup and the dedicated /create-academy onboarding page.
 */
export default function FreeTrialAcademySetupForm({
  planId = null,
  planTitle = "One Month Free",
  formId = "freeAcademyForm",
  onCancel = null,
  cancelLabel = "Cancel",
}) {
  const [resolvedFreePlan, setResolvedFreePlan] = useState(
    planId ? { id: planId, title: planTitle, isFromDb: true } : null
  );
  const [academyValues, setAcademyValues] = useState(getEmptyAcademy);
  const [academyLogoFile, setAcademyLogoFile] = useState(null);
  const [creatingAcademy, setCreatingAcademy] = useState(false);
  const [academyError, setAcademyError] = useState(null);
  const [createdResult, setCreatedResult] = useState(null);

  useEffect(() => {
    if (planId) {
      setResolvedFreePlan({ id: planId, title: planTitle, isFromDb: true });
      return;
    }
    let cancelled = false;
    fetch("/api/subscription-plans?status=1")
      .then((res) => res.json())
      .then((json) => {
        if (cancelled || !json?.success || !Array.isArray(json.data)) return;
        const freePlan = json.data.find((p) => Number(p.price) === 0);
        if (freePlan) {
          setResolvedFreePlan({
            id: freePlan.id,
            title: freePlan.plan_name || "One Month Free",
            isFromDb: true,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [planId, planTitle]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setCreatingAcademy(true);
    setAcademyError(null);

    try {
      const formData = buildAcademyFormData(academyValues, academyLogoFile);
      if (resolvedFreePlan?.isFromDb && resolvedFreePlan?.id) {
        formData.append("plan_id", String(resolvedFreePlan.id));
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

  if (createdResult) {
    return (
      <div className="py-3">
        <div className="text-center mb-4">
          <div className="rounded-circle bg-success text-white d-inline-flex p-3 mb-3 shadow">
            <Check size={32} strokeWidth={3} />
          </div>
          <h3 className="fw-bold text-dark mb-1">
            Academy &amp; Admin Account Created!
          </h3>
          <p className="text-muted small mb-0">
            Your academy <strong>{createdResult.academy?.academy_name}</strong> is live with{" "}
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
                <strong>Login Email:</strong> {createdResult.admin?.email}
              </div>
              <div className="small text-secondary mb-1">
                <strong>Appointment No:</strong>{" "}
                <span className="font-monospace fw-semibold text-dark">
                  {createdResult.admin?.appointment_no}
                </span>
              </div>
              <div className="small text-secondary">
                <strong>Role:</strong> {createdResult.admin?.user_type}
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
                <strong>Plan:</strong> {createdResult.subscription?.plan_name} (FREE)
              </div>
              <div className="small text-secondary mb-1">
                <strong>Valid From:</strong> {createdResult.subscription?.start_date}
              </div>
              <div className="small text-secondary">
                <strong>Valid Till:</strong> {createdResult.subscription?.end_date}
              </div>
            </div>
          </div>
        </div>

        <div className="d-flex flex-wrap justify-content-center gap-2">
          <Link
            href="/login?tab=academy"
            className="btn btn-primary px-4 py-2 rounded-pill fw-semibold d-inline-flex align-items-center gap-2"
          >
            <span>Sign In as Academy Admin</span>
            <ArrowRight size={15} />
          </Link>
          {onCancel ? (
            <button
              type="button"
              className="btn btn-outline-secondary px-4 py-2 rounded-pill"
              onClick={onCancel}
            >
              Close
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-outline-secondary px-4 py-2 rounded-pill"
              onClick={() => {
                setCreatedResult(null);
                setAcademyValues(getEmptyAcademy());
                setAcademyLogoFile(null);
              }}
            >
              Register Another Academy
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div
        className="p-4 rounded-top-4 border-bottom"
        style={{ background: "#062f38", color: "#ffffff" }}
      >
        <div className="d-flex align-items-center gap-3">
          <div className="rounded-3 bg-success bg-opacity-25 p-2 d-flex align-items-center justify-content-center">
            <Building2 size={22} className="text-white" />
          </div>
          <div>
            <span
              className="small text-white-50 text-uppercase fw-bold d-block"
              style={{ fontSize: "0.7rem", letterSpacing: "0.06em" }}
            >
              Free Trial Academy Registration
            </span>
            <h3 className="fw-bold text-white mb-0 h5">
              Create Your Academy ({resolvedFreePlan?.title || planTitle})
            </h3>
            <span className="small text-info fw-semibold">
              1 Month Free Trial · Instant Academy Admin Account Setup
            </span>
          </div>
        </div>
      </div>

      <div className="p-4 bg-white">
        <AcademyForm
          formId={formId}
          values={academyValues}
          onChange={setAcademyValues}
          onSubmit={handleSubmit}
          error={academyError}
          loading={creatingAcademy}
          onLogoFileChange={setAcademyLogoFile}
          hideStatus={true}
          showAdminPassword={true}
        />
      </div>

      <div className="border-top px-4 py-3 bg-light rounded-bottom-4 d-flex flex-wrap justify-content-end gap-2">
        {onCancel && (
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={onCancel}
            disabled={creatingAcademy}
          >
            {cancelLabel}
          </button>
        )}
        <button
          type="submit"
          form={formId}
          className="btn btn-success fw-semibold px-4 d-inline-flex align-items-center gap-2"
          disabled={creatingAcademy}
        >
          {creatingAcademy ? (
            <>
              <span className="spinner-border spinner-border-sm" role="status"></span>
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
    </div>
  );
}
