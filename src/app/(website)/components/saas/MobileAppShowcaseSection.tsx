"use client";

import React, { useState } from "react";
import { Smartphone, Download, CheckCircle2, Info } from "lucide-react";
import { MOBILE_APP_SCREENS } from "../../data/platformData";
import { useAppDownloadModal } from "../app-download/AppDownloadModalContext";

export default function MobileAppShowcaseSection() {
  const { openQrModal } = useAppDownloadModal();
  const [selectedId, setSelectedId] = useState(MOBILE_APP_SCREENS[0].id);
  const current =
    MOBILE_APP_SCREENS.find((s) => s.id === selectedId) || MOBILE_APP_SCREENS[0];

  return (
    <section className="saas-section saas-section--dark" id="mobile-app">
      <div className="saas-container">
        <div className="row g-4 g-lg-5 align-items-center">
          {/* Left Narrative + Screen Selector */}
          <div className="col-lg-6">
            <span className="saas-eyebrow">CST Sports Flutter Mobile App</span>
            <h2 className="saas-h2">
              Your Academy Management, Now <em>In Your Pocket.</em>
            </h2>
            <p className="saas-lead mb-4">
              Run daily academy tasks from the ground or office using the official CST Sports Flutter mobile application—built with offline local caching, role-based access, and instant cloud synchronization.
            </p>

            {/* 7 Screen Selector Pills */}
            <div className="d-flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Flutter Mobile App Screens">
              {MOBILE_APP_SCREENS.map((screen) => {
                const isActive = screen.id === current.id;
                return (
                  <button
                    key={screen.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedId(screen.id)}
                    style={{
                      padding: "8px 13px",
                      borderRadius: "10px",
                      border: isActive
                        ? "1px solid #FF6B35"
                        : "1px solid rgba(255,255,255,0.18)",
                      background: isActive
                        ? "#FF6B35"
                        : "rgba(255,255,255,0.06)",
                      color: "#FFFFFF",
                      fontSize: "12.5px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {screen.title}
                  </button>
                );
              })}
            </div>

            <div className="d-flex flex-wrap gap-3 align-items-center mb-3">
              <button
                type="button"
                onClick={openQrModal}
                className="saas-btn saas-btn--primary"
              >
                <Download size={17} />
                <span>Download Android APK</span>
              </button>
              <a
                href="/mobile-app"
                className="saas-btn saas-btn--outlineLight"
              >
                <Smartphone size={17} />
                <span>Inspect All 7 App Screens</span>
              </a>
            </div>

            <p
              className="d-flex align-items-start gap-2 mb-0"
              style={{ fontSize: "12.5px", color: "#B8C7D9", lineHeight: "1.5" }}
            >
              <Info size={15} className="flex-shrink-0 mt-1" />
              <span>
                Direct Android APK installer is currently live on cstsports.in. Google Play Store &amp; Apple App Store public store releases are not yet published.
              </span>
            </p>
          </div>

          {/* Right Flutter Phone UI Card */}
          <div className="col-lg-6">
            <div className="d-flex justify-content-center">
              <div
                style={{
                  width: "100%",
                  maxWidth: "370px",
                  background: "#FFFFFF",
                  color: "#142238",
                  borderRadius: "30px",
                  border: "7px solid #0B1726",
                  boxShadow: "0 28px 64px rgba(0, 0, 0, 0.45)",
                  overflow: "hidden",
                }}
              >
                {/* Flutter AppBar matching AppConfig.navy */}
                <div
                  style={{
                    background: "#071E26",
                    color: "#FFFFFF",
                    padding: "16px 18px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "10.5px", color: "#5EE6D0", fontWeight: 700 }}>
                      {current.tag}
                    </div>
                    <div style={{ fontSize: "15.5px", fontWeight: 800 }}>
                      {current.title}
                    </div>
                  </div>
                  <img
                    src="/images/website/icon-512.png"
                    alt="CST Sports Flutter App Icon"
                    width={32}
                    height={32}
                    loading="lazy"
                    decoding="async"
                    style={{ borderRadius: "8px" }}
                  />
                </div>

                {/* Flutter Cream Surface Body */}
                <div style={{ background: "#F7F6F2", padding: "18px" }}>
                  <div
                    style={{
                      fontSize: "12.5px",
                      color: "#5b6b70",
                      fontWeight: 600,
                      marginBottom: "12px",
                    }}
                  >
                    {current.subtitle}
                  </div>

                  <div className="row g-2 mb-3">
                    {current.metrics.map((m) => (
                      <div key={m.label} className="col-6">
                        <div
                          style={{
                            background: "#FFFFFF",
                            borderRadius: "12px",
                            padding: "10px 12px",
                            border: "1px solid #E4E9E6",
                          }}
                        >
                          <div style={{ fontSize: "10.5px", color: "#687487", fontWeight: 600 }}>
                            {m.label}
                          </div>
                          <div style={{ fontSize: "12.5px", color: "#071E26", fontWeight: 700 }}>
                            {m.value}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      background: "#FFFFFF",
                      borderRadius: "14px",
                      padding: "14px",
                      border: "1px solid #E4E9E6",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                        color: "#063D43",
                        marginBottom: "10px",
                      }}
                    >
                      Live Flutter Capabilities
                    </div>
                    <ul className="list-unstyled d-grid gap-2 mb-0">
                      {current.bullets.map((b) => (
                        <li
                          key={b}
                          className="d-flex align-items-start gap-2"
                          style={{ fontSize: "12.5px", color: "#142238", lineHeight: "1.45" }}
                        >
                          <CheckCircle2
                            size={14}
                            color="#00A88F"
                            className="flex-shrink-0 mt-1"
                          />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
