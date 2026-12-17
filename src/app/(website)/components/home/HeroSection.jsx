"use client";

import Link from "next/link";
import { useTrialModal } from "../trial/TrialModalContext";
import AppDownloadButtons from "../app-download/AppDownloadButtons";

export default function HeroSection({
  badge = "CRICKET ACADEMY SOFTWARE INDIA • ADMISSIONS OPEN 2026-27",
  description = "All-in-one Cricket Academy Management Software & Sports Academy Management System in India — combining Sports Club Management Software, automated Sports Fee Management Software, expert coaching, turf grounds, and live match scoring.",
  primaryBtn = {
    text: "Book Free Trial",
    href: "/book-free-trial",
  },
  secondaryBtn = {
    text: "Explore Programs",
    href: "/programs",
  },
  checks = [
    "Certified Coaches",
    "Professional Turf & Nets",
    "All Ages & Skill Levels",
  ],
  heroImage = "/assets/img/hero-player.png",
  heroImageAlt = "CST Cricket Academy player playing a cover drive",
}) {
  const { openModal } = useTrialModal();

  return (
    <section className="hero" id="top">
      <div className="hero__bg" aria-hidden="true"></div>
      <div className="hero__grid" aria-hidden="true"></div>
      <div className="container hero__inner">
        <div>
          <span className="pill">
            <i aria-hidden="true"></i>
            {badge}
          </span>
          <h1>
            <span className="line">
              <span>TRAIN LIKE A</span>
            </span>
            <span className="line">
              <span>CHAMPION.</span>
            </span>
            <span className="line">
              <span className="red">PLAY LIKE A PRO.</span>
            </span>
          </h1>
          <p className="lead">{description}</p>
          <div className="hero__cta">
            <button
              type="button"
              className="btn btn--red"
              onClick={openModal}
            >
              {primaryBtn.text}
            </button>
            <Link className="btn btn--ghost" href={secondaryBtn.href}>
              {secondaryBtn.text}{" "}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </Link>
          </div>
          <AppDownloadButtons variant="hero" />
          {checks && checks.length > 0 && (
            <ul className="checks">
              {checks.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="hero__visual">
          <div className="hero__ring" aria-hidden="true"></div>
          <div className="hero__orb">
            <img
              src={heroImage}
              alt={heroImageAlt}
              width="442"
              height="419"
              fetchPriority="high"
            />
          </div>
          <div className="chip chip--a">
            <b>25+</b>Years of Experience
          </div>
          <div className="chip chip--b">
            <b>Turf &amp; Astro</b>Pitches
          </div>
        </div>
      </div>
    </section>
  );
}
