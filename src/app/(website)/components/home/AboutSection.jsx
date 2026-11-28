import Link from "next/link";

export default function AboutSection({
  tag = "About CST Sports Platform",
  description = "CST Sports is India's premier cloud-based Sports Academy Management SaaS Platform. We empower cricket academies, training centres, and sports clubs with modern cloud intelligence — automating player admissions, 12-month fee collection matrices, multi-branch tenant isolation, batch attendance, ground slot bookings, and live tournament scorecards from a single unified dashboard.",
  bulletPoints = [
    "Multi-Tenant Academy & Branch Data Isolation",
    "Automated 12-Month Fee Collection Matrix & Digital Receipts",
    "Real-Time Attendance, Batch Rosters & Performance Analytics",
    "Ground Slot Bookings & Live Tournament Scorecard Engine",
    "Dedicated Portals for Admins, Coaches, Staff, Players & Parents",
  ],
  buttonText = "Explore Academy Platform",
  buttonLink = "/about",
}) {
  return (
    <section className="section" id="about">
      <div className="container split">
        <div className="collage" data-reveal="left">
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
        <div data-reveal="right">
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
