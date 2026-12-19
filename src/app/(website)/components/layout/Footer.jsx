import Link from "next/link";
import AppDownloadButtons from "../app-download/AppDownloadButtons";
import { COMPANY_CONTACT } from "../../data/platformData";

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="saas-footer">
      <div className="saas-container">
        <div className="saas-footer-grid">
          {/* Column 1: CST Sports Introduction & Logo */}
          <div>
            <Link
              href="/"
              aria-label="CST Sports MIS Home"
              style={{ display: "inline-block", marginBottom: "14px" }}
            >
              <div
                style={{
                  background: "#FFFFFF",
                  padding: "8px 14px",
                  borderRadius: "12px",
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                <img
                  src="/images/website/CSTCricketAcademyLogo.png"
                  alt="CST Sports MIS — Sports Academy Management Software India"
                  width={160}
                  height={40}
                  loading="lazy"
                  decoding="async"
                  style={{
                    height: "40px",
                    width: "auto",
                    maxWidth: "160px",
                    objectFit: "contain",
                    display: "block",
                  }}
                />
              </div>
            </Link>

            <p style={{ fontSize: "13.5px", lineHeight: "1.7", color: "#B9C7D8", margin: "0 0 16px" }}>
              CST Sports MIS is a cloud-based Sports Academy Management Software &amp; Cricket Academy Management Software built in India to manage players, admissions, 12-month fees, attendance, coaches, grounds, matches, and tournaments.
            </p>

            <div className="d-flex gap-2 align-items-center mb-3">
              <a
                href="https://www.facebook.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="CST Sports on Facebook"
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "8px",
                  background: "rgba(255,255,255,0.08)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#FFFFFF",
                }}
              >
                <i className="bi bi-facebook"></i>
              </a>
              <a
                href="https://www.instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="CST Sports on Instagram"
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "8px",
                  background: "rgba(255,255,255,0.08)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#FFFFFF",
                }}
              >
                <i className="bi bi-instagram"></i>
              </a>
              <a
                href="https://www.youtube.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="CST Sports on YouTube"
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "8px",
                  background: "rgba(255,255,255,0.08)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#FFFFFF",
                }}
              >
                <i className="bi bi-youtube"></i>
              </a>
              <a
                href="https://www.linkedin.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="CST Sports on LinkedIn"
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "8px",
                  background: "rgba(255,255,255,0.08)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#FFFFFF",
                }}
              >
                <i className="bi bi-linkedin"></i>
              </a>
            </div>

            <AppDownloadButtons variant="footer" />
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <div className="saas-footer-title">Quick Links</div>
            <ul className="saas-footer-list">
              <li><Link href="/">Home</Link></li>
              <li><Link href="/about">About Us</Link></li>
              <li><Link href="/price">Pricing Plans</Link></li>
              <li><Link href="/mobile-app">Mobile App</Link></li>
              <li><Link href="/reviews">Customer Reviews</Link></li>
              <li><Link href="/blog">Insights &amp; Blog</Link></li>
              <li><Link href="/faq">FAQs</Link></li>
              <li><Link href="/contact">Contact Us</Link></li>
            </ul>
          </div>

          {/* Column 3: Features */}
          <div>
            <div className="saas-footer-title">Features</div>
            <ul className="saas-footer-list">
              <li><Link href="/features#player-management">Player Management</Link></li>
              <li><Link href="/features#admission-management">Admission Tracking</Link></li>
              <li><Link href="/features#fee-management">12-Month Fee Software</Link></li>
              <li><Link href="/features#attendance-management">Digital Attendance</Link></li>
              <li><Link href="/features#coach-management">Coach &amp; Staff Portal</Link></li>
              <li><Link href="/features#match-management">Match &amp; Scorecards</Link></li>
              <li><Link href="/features#tournament-management">Tournament Standings</Link></li>
              <li><Link href="/features#branch-management">Multi-Branch Control</Link></li>
            </ul>
          </div>

          {/* Column 4: Solutions */}
          <div>
            <div className="saas-footer-title">Solutions</div>
            <ul className="saas-footer-list">
              <li><Link href="/solutions#cricket-academies">Cricket Academies</Link></li>
              <li><Link href="/solutions#football-academies">Football Academies</Link></li>
              <li><Link href="/solutions#multi-sports-academies">Multi-Sports Academies</Link></li>
              <li><Link href="/solutions#sports-clubs">Sports Clubs</Link></li>
              <li><Link href="/solutions#training-institutes">Training Institutes</Link></li>
              <li><Link href="/academies">Registered Academies</Link></li>
              <li><Link href="/branches">Active Branches</Link></li>
              <li><Link href="/ground-booking">Ground Booking</Link></li>
            </ul>
          </div>

          {/* Column 5: Contact Information */}
          <div>
            <div className="saas-footer-title">Contact Information</div>
            <ul className="saas-footer-list">
              <li style={{ fontSize: "13px", lineHeight: "1.6", color: "#B9C7D8" }}>
                {COMPANY_CONTACT.address}
              </li>
              <li>
                <a href={`tel:${COMPANY_CONTACT.phone.replace(/[^0-9+]/g, "")}`}>
                  {COMPANY_CONTACT.phone}
                </a>
              </li>
              <li>
                <a href={`tel:${COMPANY_CONTACT.alternatePhone.replace(/[^0-9+]/g, "")}`}>
                  {COMPANY_CONTACT.alternatePhone}
                </a>
              </li>
              <li>
                <a href={`mailto:${COMPANY_CONTACT.email}`}>{COMPANY_CONTACT.email}</a>
              </li>
              <li style={{ color: "#5EE6D0", fontSize: "12.5px" }}>
                {COMPANY_CONTACT.hours}
              </li>
            </ul>
          </div>
        </div>

        <div className="saas-footer-bottom">
          <span>
            © {currentYear} {COMPANY_CONTACT.brandName}. All rights reserved. Built as Sports Academy Management Software &amp; Cricket Academy Software India.
          </span>
          <div style={{ display: "flex", gap: "18px", flexWrap: "wrap" }}>
            <Link href="/privacy-policy" style={{ color: "#B9C7D8", textDecoration: "none" }}>
              Privacy Policy
            </Link>
            <Link href="/terms-conditions" style={{ color: "#B9C7D8", textDecoration: "none" }}>
              Terms &amp; Conditions
            </Link>
            <Link href="/refund-policy" style={{ color: "#B9C7D8", textDecoration: "none" }}>
              Refund Policy
            </Link>
            <Link href="/contact" style={{ color: "#B9C7D8", textDecoration: "none" }}>
              Contact Us
            </Link>
            <Link href="/sitemap" style={{ color: "#B9C7D8", textDecoration: "none" }}>
              Site Map
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
