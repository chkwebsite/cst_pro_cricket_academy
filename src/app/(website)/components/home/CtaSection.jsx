"use client";

import Link from "next/link";
import { useTrialModal } from "../trial/TrialModalContext";

export default function CtaSection({
  title = "YOUR CRICKET JOURNEY STARTS HERE.",
  subtitle = "Join our coaching programs or power your academy with India's leading Cricket Academy Management Software, Sports Academy Management System, and Sports Fee Management Software.",
  buttonText = "Book Free Trial",
  buttonLink = "/book-free-trial",
  contactText = "Contact Us",
  contactLink = "/contact",
}) {
  const { openModal } = useTrialModal();

  return (
    <section className="section" id="cta">
      <div className="container">
        <div className="cta" data-reveal>
            <h2 className="title">
              {title.includes("JOURNEY") ? (
                <>
                  YOUR CRICKET JOURNEY<br />STARTS HERE.
                </>
              ) : (
                title
              )}
            </h2>
            <p className="lead">{subtitle}</p>
            <div className="hero__cta">
              <button
                type="button"
                className="btn btn--red"
                onClick={openModal}
              >
                {buttonText}
              </button>
              <Link className="btn btn--ghost" href={contactLink}>
                {contactText}
              </Link>
            </div>
          </div>
        </div>
    </section>
  );
}
