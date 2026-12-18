"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Send,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { validateDemoLeadPayload } from "@/app/components/lib/demo-lead-validation";

const INDIAN_STATES = [
  "Haryana",
  "Delhi",
  "Uttar Pradesh",
  "Maharashtra",
  "Karnataka",
  "Gujarat",
  "Tamil Nadu",
  "Rajasthan",
  "Punjab",
  "Telangana",
  "West Bengal",
  "Madhya Pradesh",
  "Kerala",
  "Other State / UT",
];

const SPORT_TYPES = [
  "Cricket Academy",
  "Football Academy",
  "Multi-Sports Academy",
  "Sports Club",
  "Training Institute",
];

const PLAYER_COUNTS = [
  "Under 50 Players",
  "50 – 150 Players",
  "151 – 300 Players",
  "300+ Players",
];

interface FormValues {
  name: string;
  academy_name: string;
  owner_name: string;
  mobile: string;
  email: string;
  city: string;
  state: string;
  sport_type: string;
  player_count: string;
  message: string;
  cst_hp_check: string;
}

const INITIAL_VALUES: FormValues = {
  name: "",
  academy_name: "",
  owner_name: "",
  mobile: "",
  email: "",
  city: "",
  state: "",
  sport_type: "Cricket Academy",
  player_count: "50 – 150 Players",
  message: "",
  cst_hp_check: "",
};

export default function DemoEnquiryForm({
  heading = "Book Your Free Live Demo",
  subheading = "Share your details below to register a new sports academy enquiry. Our team will schedule a personalized walkthrough of CST Sports MIS.",
}: {
  heading?: string;
  subheading?: string;
}) {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [successInfo, setSuccessInfo] = useState<{
    id: number | null;
    message: string;
  } | null>(null);

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    if (submitError) setSubmitError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitError("");
    const check = validateDemoLeadPayload(
      values as unknown as Record<string, unknown>
    );
    if (!check.valid) {
      setFieldErrors(check.errors);
      setSubmitError(
        Object.values(check.errors)[0] ||
          "Please fix the highlighted fields before submitting."
      );
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/public/demo-leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          contact_name: values.name,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json?.success) {
        if (json?.errors && typeof json.errors === "object") {
          setFieldErrors(json.errors);
        }
        setSubmitError(
          json?.message ||
            "Unable to submit your demo enquiry. Please try again."
        );
        return;
      }

      setSuccessInfo({
        id: json.id ?? null,
        message:
          json.message ||
          "Demo request submitted successfully. We will reach out shortly.",
      });
      setValues(INITIAL_VALUES);
    } catch {
      setSubmitError(
        "Network error while sending your enquiry. Please check your connection or call +91 8285831503."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      id="demo-form"
      style={{
        background: "#FFFFFF",
        border: "1px solid #E3EAF3",
        borderRadius: "20px",
        padding: "32px",
        boxShadow: "0 16px 40px -16px rgba(16, 36, 58, 0.14)",
      }}
    >
      <div className="mb-4">
        <span className="saas-eyebrow">Live Walkthrough &amp; Lead Enquiry</span>
        <h3 className="saas-h2" style={{ fontSize: "clamp(1.45rem, 2.2vw, 1.85rem)", marginBottom: "8px" }}>
          {heading.includes(" ") ? (
            <>
              {heading.split(" ").slice(0, -2).join(" ")}{" "}
              <em>{heading.split(" ").slice(-2).join(" ")}</em>
            </>
          ) : (
            heading
          )}
        </h3>
        <p style={{ fontSize: "14px", color: "#687487", margin: 0, lineHeight: "1.6" }}>
          {subheading}
        </p>
      </div>

      {successInfo && (
        <div
          role="status"
          className="p-3 rounded-3 mb-4 d-flex gap-3 align-items-start"
          style={{
            background: "#ECFDF5",
            border: "1px solid #A7F3D0",
            color: "#065F46",
          }}
        >
          <CheckCircle2 size={20} className="flex-shrink-0 mt-1" />
          <div>
            <div style={{ fontWeight: 700, fontSize: "14px" }}>
              Enquiry Received{successInfo.id ? ` (Ref #${successInfo.id})` : ""}
            </div>
            <div style={{ fontSize: "13px", marginTop: "2px" }}>
              {successInfo.message}
            </div>
          </div>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="p-3 rounded-3 mb-4 d-flex gap-2 align-items-center"
          style={{
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            color: "#991B1B",
            fontSize: "13.5px",
          }}
        >
          <AlertCircle size={18} className="flex-shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        {/* Anti-autofill honeypot trap */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "-9999px",
            width: 0,
            height: 0,
            opacity: 0,
            pointerEvents: "none",
          }}
        >
          <label htmlFor="cst-hp-check">Verification Code</label>
          <input
            id="cst-hp-check"
            name="cst_hp_check"
            type="text"
            tabIndex={-1}
            readOnly
            autoComplete="one-time-code"
            data-lpignore="true"
            value={values.cst_hp_check}
            onFocus={(e) => e.currentTarget.removeAttribute("readonly")}
            onChange={handleChange}
          />
        </div>

        <div className="row g-3">
          {/* Name */}
          <div className="col-md-6">
            <label htmlFor="lead-contact-name" className="form-label fw-semibold small text-dark">
              Name <span className="text-danger">*</span>
            </label>
            <input
              id="lead-contact-name"
              name="name"
              type="text"
              required
              className={`form-control ${fieldErrors.name ? "is-invalid" : ""}`}
              placeholder="Enter your full name"
              value={values.name}
              onChange={handleChange}
            />
            {fieldErrors.name && (
              <div className="invalid-feedback">{fieldErrors.name}</div>
            )}
          </div>

          {/* Academy Name */}
          <div className="col-md-6">
            <label htmlFor="lead-academy-name" className="form-label fw-semibold small text-dark">
              Academy Name <span className="text-danger">*</span>
            </label>
            <input
              id="lead-academy-name"
              name="academy_name"
              type="text"
              required
              className={`form-control ${fieldErrors.academy_name ? "is-invalid" : ""}`}
              placeholder="e.g., Royals Cricket Academy"
              value={values.academy_name}
              onChange={handleChange}
            />
            {fieldErrors.academy_name && (
              <div className="invalid-feedback">{fieldErrors.academy_name}</div>
            )}
          </div>

          {/* Owner / Director Name */}
          <div className="col-md-6">
            <label htmlFor="lead-owner-name" className="form-label fw-semibold small text-dark">
              Owner / Director Name <span className="text-danger">*</span>
            </label>
            <input
              id="lead-owner-name"
              name="owner_name"
              type="text"
              required
              className={`form-control ${fieldErrors.owner_name ? "is-invalid" : ""}`}
              placeholder="Owner or Director full name"
              value={values.owner_name}
              onChange={handleChange}
            />
            {fieldErrors.owner_name && (
              <div className="invalid-feedback">{fieldErrors.owner_name}</div>
            )}
          </div>

          {/* Mobile Number */}
          <div className="col-md-6">
            <label htmlFor="lead-mobile" className="form-label fw-semibold small text-dark">
              Mobile Number (India) <span className="text-danger">*</span>
            </label>
            <input
              id="lead-mobile"
              name="mobile"
              type="tel"
              inputMode="numeric"
              maxLength={13}
              required
              className={`form-control ${fieldErrors.mobile ? "is-invalid" : ""}`}
              placeholder="10-digit mobile e.g. 98XXXXXXXX"
              value={values.mobile}
              onChange={handleChange}
            />
            {fieldErrors.mobile && (
              <div className="invalid-feedback">{fieldErrors.mobile}</div>
            )}
          </div>

          {/* Email */}
          <div className="col-md-6">
            <label htmlFor="lead-email" className="form-label fw-semibold small text-dark">
              Email Address <span className="text-danger">*</span>
            </label>
            <input
              id="lead-email"
              name="email"
              type="email"
              required
              className={`form-control ${fieldErrors.email ? "is-invalid" : ""}`}
              placeholder="name@youracademy.com"
              value={values.email}
              onChange={handleChange}
            />
            {fieldErrors.email && (
              <div className="invalid-feedback">{fieldErrors.email}</div>
            )}
          </div>

          {/* City */}
          <div className="col-md-6">
            <label htmlFor="lead-city" className="form-label fw-semibold small text-dark">
              City <span className="text-danger">*</span>
            </label>
            <input
              id="lead-city"
              name="city"
              type="text"
              required
              className={`form-control ${fieldErrors.city ? "is-invalid" : ""}`}
              placeholder="e.g., Gurugram, Pune, Bengaluru"
              value={values.city}
              onChange={handleChange}
            />
            {fieldErrors.city && (
              <div className="invalid-feedback">{fieldErrors.city}</div>
            )}
          </div>

          {/* State */}
          <div className="col-md-6">
            <label htmlFor="lead-state" className="form-label fw-semibold small text-dark">
              State <span className="text-danger">*</span>
            </label>
            <select
              id="lead-state"
              name="state"
              required
              className={`form-select ${fieldErrors.state ? "is-invalid" : ""}`}
              value={values.state}
              onChange={handleChange}
            >
              <option value="">Select State...</option>
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            {fieldErrors.state && (
              <div className="invalid-feedback">{fieldErrors.state}</div>
            )}
          </div>

          {/* Sport Type */}
          <div className="col-md-6">
            <label htmlFor="lead-sport-type" className="form-label fw-semibold small text-dark">
              Sport / Organization Type <span className="text-danger">*</span>
            </label>
            <select
              id="lead-sport-type"
              name="sport_type"
              required
              className={`form-select ${fieldErrors.sport_type ? "is-invalid" : ""}`}
              value={values.sport_type}
              onChange={handleChange}
            >
              {SPORT_TYPES.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
            {fieldErrors.sport_type && (
              <div className="invalid-feedback">{fieldErrors.sport_type}</div>
            )}
          </div>

          {/* Player Count */}
          <div className="col-md-12">
            <label htmlFor="lead-player-count" className="form-label fw-semibold small text-dark">
              Number of Players <span className="text-danger">*</span>
            </label>
            <select
              id="lead-player-count"
              name="player_count"
              required
              className={`form-select ${fieldErrors.player_count ? "is-invalid" : ""}`}
              value={values.player_count}
              onChange={handleChange}
            >
              {PLAYER_COUNTS.map((pc) => (
                <option key={pc} value={pc}>
                  {pc}
                </option>
              ))}
            </select>
            {fieldErrors.player_count && (
              <div className="invalid-feedback">{fieldErrors.player_count}</div>
            )}
          </div>

          {/* Message */}
          <div className="col-12">
            <label htmlFor="lead-message" className="form-label fw-semibold small text-dark">
              Message / Specific Requirements
            </label>
            <textarea
              id="lead-message"
              name="message"
              rows={3}
              className="form-control"
              placeholder="Tell us about your coaching programs, batches, or management goals..."
              value={values.message}
              onChange={handleChange}
            />
          </div>

          <div className="col-12 d-flex flex-wrap align-items-center justify-content-between gap-3 pt-2">
            <span className="small text-muted d-inline-flex align-items-center gap-1">
              <ShieldCheck size={15} color="#073F3A" />
              Saved securely to CST Sports Lead Management
            </span>

            <button
              type="submit"
              disabled={submitting}
              className="saas-btn saas-btn--primary"
            >
              {submitting ? (
                <>
                  <Loader2 size={17} className="spinner-border-sm" />
                  <span>Submitting Request...</span>
                </>
              ) : (
                <>
                  <Send size={16} />
                  <span>Request Free Demo</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
