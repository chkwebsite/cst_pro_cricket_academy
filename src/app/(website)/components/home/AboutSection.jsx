"use client";

import Link from "next/link";

export default function AboutSection({
  tag = "Cricket Academy Software India & Cloud MIS",
  description = "CST Sports is a unified Cricket Academy Management Software and Sports Academy Management System built as top-tier Cricket Academy Software India academies rely on. Engineered as both Sports Club Management Software and automated Sports Fee Management Software, it handles player admissions, 12-month fee matrices, multi-branch isolation, batch attendance, ground slots, and tournament scorecards from one dashboard.",
  bulletPoints = [
    "Complete Cricket Academy Management Software with Multi-Branch Isolation",
    "Automated Sports Fee Management Software with 12-Month Matrix & Receipts",
    "Scalable Sports Club Management Software for Coaches, Batches & Rosters",
    "End-to-End Sports Academy Management System for Grounds & Live Scorecards",
    "Built as Dedicated Cricket Academy Software India for Admins, Coaches & Players",
  ],
  buttonText = "Explore Academy Platform",
  buttonLink = "/about",
}) {
  return (
    <section className="section" id="about">
      <div className="container split">
        <div className="collage" data-reveal>
          <div className="media c1">
            <img
              src="/assets/img/about-1.jpg"
              alt="CST Sports Academy Management Cloud in action"
              loading="lazy"
              width="1000"
              height="670"
            />
          </div>
          <div className="media c3">
            <img
              src="/assets/img/about-3.jpg"
              alt="Coach guiding young cricketers with performance tracking"
              loading="lazy"
              width="1000"
              height="746"
            />
          </div>
          <div className="media c2">
            <img
              src="/assets/img/about-2.jpg"
              alt="Batting drills and coaching batch assignments"
              loading="lazy"
              width="1000"
              height="746"
            />
          </div>
          <div className="exp">
            <b>SaaS</b>
            <span>ACADEMY CLOUD SYSTEM</span>
          </div>
        </div>
        <div data-reveal>
          <span className="eyebrow">{tag}</span>
          <h2 className="title">
            THE OPERATING SYSTEM FOR
            <br />
            <em>MODERN SPORTS ACADEMIES.</em>
          </h2>
          <p className="lead">{description}</p>
          {bulletPoints && bulletPoints.length > 0 && (
            <ul className="ticks">
              {bulletPoints.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          )}
          <div style={{ marginTop: "36px", display: "flex", gap: "14px", flexWrap: "wrap", alignItems: "center" }}>
            <Link className="btn btn--navy" href={buttonLink}>
              {buttonText}{" "}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </Link>
            <Link className="btn btn--red" href="/price">
              View SaaS Plans{" "}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
