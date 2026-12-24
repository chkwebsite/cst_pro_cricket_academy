"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useUser } from "@/app/next_panel/components/UserContext";
import { useCart } from "../cart/CartContext";
import { SAAS_NAV_LINKS } from "../../data/platformData";

function getDisplayName(user) {
  if (!user) return "User";
  if (user.name && user.name.trim()) return user.name.trim();
  const combined = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  if (combined) return combined;
  if (user.appointment_no) return user.appointment_no;
  if (user.email) return user.email.split("@")[0];
  return "Account";
}

export default function Header() {
  const pathname = usePathname();
  const { user, isLoggedIn, logout } = useUser();
  const { itemCount, setDrawerOpen } = useCart();

  const [isSticky, setIsSticky] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const userDropdownRef = useRef(null);

  const displayName = getDisplayName(user);
  const closeNav = () => setNavOpen(false);

  useEffect(() => {
    const onScroll = () => setIsSticky(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    function handleOutside(e) {
      if (userDropdownRef.current && !userDropdownRef.current.contains(e.target)) {
        setUserDropdownOpen(false);
      }
    }
    if (userDropdownOpen) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [userDropdownOpen]);

  useEffect(() => {
    document.body.style.overflow = navOpen ? "hidden" : "";
    const onKey = (e) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [navOpen]);

  const handleLogout = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (loggingOut) return;
    setLoggingOut(true);
    setUserDropdownOpen(false);
    closeNav();
    try {
      await logout();
    } catch (err) {
      console.error("Logout failed:", err);
    } finally {
      window.location.href = "/";
    }
  };

  const isNavActive = (href) => {
    if (href === "/") return pathname === "/";
    if (href === "/price") {
      return pathname.startsWith("/price") || pathname.startsWith("/pricing");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      <a className="sr-only" href="#main-content">
        Skip to content
      </a>

      <header className={`saas-header-shell ${isSticky ? "is-stuck" : ""}`}>
        <div className="saas-header-inner">
          <Link
            href="/"
            className="d-inline-flex align-items-center text-decoration-none flex-shrink-0"
            aria-label="CST Sports MIS Home"
          >
            <img
              src="/images/website/CSTCricketAcademyLogo.png"
              alt="CST Sports MIS — Sports Academy Management Software"
              width={156}
              height={42}
              style={{
                height: "42px",
                width: "auto",
                maxWidth: "156px",
                objectFit: "contain",
                display: "block",
              }}
              fetchPriority="high"
            />
          </Link>

          <nav aria-label="Primary navigation">
            <ul className="saas-desktop-nav">
              {SAAS_NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={isNavActive(item.href) ? "is-active" : ""}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="saas-header-actions">
            {isLoggedIn && (
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary position-relative"
                style={{ borderRadius: "10px", padding: "7px 11px" }}
                onClick={() => setDrawerOpen(true)}
                aria-label="View Cart"
                title="View Cart"
              >
                <i className="bi bi-bag"></i>
                {itemCount > 0 && (
                  <span
                    className="badge rounded-pill"
                    style={{
                      position: "absolute",
                      top: "-6px",
                      right: "-6px",
                      background: "#FF6B35",
                      color: "#fff",
                      fontSize: "10px",
                    }}
                  >
                    {itemCount}
                  </span>
                )}
              </button>
            )}

            {isLoggedIn ? (
              <div className="position-relative" ref={userDropdownRef}>
                <button
                  type="button"
                  className="saas-btn saas-btn--outline"
                  style={{ minHeight: "38px", padding: "6px 12px", fontSize: "13px" }}
                  onClick={() => setUserDropdownOpen((p) => !p)}
                  aria-expanded={userDropdownOpen}
                >
                  <i className="bi bi-person-circle"></i>
                  <span className="d-none d-sm-inline text-truncate" style={{ maxWidth: "96px" }}>
                    {displayName}
                  </span>
                  <i className="bi bi-chevron-down small"></i>
                </button>

                {userDropdownOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 8px)",
                      right: 0,
                      minWidth: "215px",
                      background: "#fff",
                      borderRadius: "14px",
                      padding: "8px",
                      boxShadow: "0 20px 44px -10px rgba(16,36,58,0.28)",
                      border: "1px solid #E3EAF3",
                      zIndex: 1050,
                    }}
                  >
                    <div style={{ padding: "8px 12px", borderBottom: "1px solid #F1F5F9" }}>
                      <div style={{ fontWeight: 700, fontSize: "13px", color: "#142238" }}>
                        {displayName}
                      </div>
                      <div style={{ fontSize: "11.5px", color: "#687487" }}>
                        {user?.email || "Signed In"}
                      </div>
                    </div>
                    {user?.role && (
                      <Link
                        href="/next_panel"
                        className="dropdown-item rounded-2 py-2 px-3 fw-semibold"
                        style={{ fontSize: "13.5px", color: "#10243A" }}
                        onClick={() => setUserDropdownOpen(false)}
                      >
                        <i className="bi bi-speedometer2 me-2"></i>MIS Portal
                      </Link>
                    )}
                    <Link
                      href="/orders"
                      className="dropdown-item rounded-2 py-2 px-3"
                      style={{ fontSize: "13.5px", color: "#10243A" }}
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <i className="bi bi-receipt me-2"></i>My Orders
                    </Link>
                    <Link
                      href="/profile"
                      className="dropdown-item rounded-2 py-2 px-3"
                      style={{ fontSize: "13.5px", color: "#10243A" }}
                      onClick={() => setUserDropdownOpen(false)}
                    >
                      <i className="bi bi-person-badge me-2"></i>My Account
                    </Link>
                    <button
                      type="button"
                      className="dropdown-item rounded-2 py-2 px-3 text-danger border-0 bg-transparent w-100 text-start fw-semibold"
                      style={{ fontSize: "13.5px" }}
                      onClick={handleLogout}
                      disabled={loggingOut}
                    >
                      <i className="bi bi-box-arrow-right me-2"></i>
                      {loggingOut ? "Signing Out..." : "Sign Out"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="saas-btn saas-btn--outline"
                style={{ minHeight: "38px", padding: "6px 14px", fontSize: "13px" }}
              >
                Login
              </Link>
            )}

            <Link
              href="/contact#demo-form"
              className="saas-btn saas-btn--primary saas-header-demo-btn"
              style={{ minHeight: "38px", padding: "6px 15px", fontSize: "13px" }}
            >
              Book a Free Demo
            </Link>

            <button
              type="button"
              className="saas-hamburger"
              aria-label={navOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={navOpen}
              onClick={() => setNavOpen((p) => !p)}
            >
              {navOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {navOpen && (
        <>
          <div
            onClick={closeNav}
            aria-hidden="true"
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(16, 36, 58, 0.55)",
              zIndex: 1090,
            }}
          />
          <nav
            aria-label="Mobile navigation"
            style={{
              position: "fixed",
              top: 0,
              right: 0,
              bottom: 0,
              width: "min(330px, 88vw)",
              background: "#FFFFFF",
              zIndex: 1100,
              padding: "20px",
              overflowY: "auto",
              boxShadow: "-12px 0 36px rgba(16, 36, 58, 0.25)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "20px",
            }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingBottom: "14px",
                  borderBottom: "1px solid #E3EAF3",
                  marginBottom: "12px",
                }}
              >
                <span style={{ fontWeight: 800, fontSize: "15px", color: "#10243A" }}>
                  CST Sports MIS
                </span>
                <button
                  type="button"
                  onClick={closeNav}
                  aria-label="Close menu"
                  style={{
                    border: "1px solid #E3EAF3",
                    background: "#F7F9FC",
                    borderRadius: "8px",
                    width: "34px",
                    height: "34px",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#10243A",
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ display: "grid", gap: "4px" }}>
                {SAAS_NAV_LINKS.map((item) => {
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeNav}
                      style={{
                        display: "block",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        fontSize: "14.5px",
                        fontWeight: 600,
                        textDecoration: "none",
                        color: active ? "#FF6B35" : "#142238",
                        background: active ? "rgba(255, 107, 53, 0.1)" : "transparent",
                      }}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gap: "10px",
                paddingTop: "14px",
                borderTop: "1px solid #E3EAF3",
              }}
            >
              {isLoggedIn ? (
                <>
                  {user?.role && (
                    <Link
                      href="/next_panel"
                      className="saas-btn saas-btn--navy w-100"
                      onClick={closeNav}
                    >
                      Open MIS Portal
                    </Link>
                  )}
                  <button
                    type="button"
                    className="saas-btn saas-btn--outline w-100 text-danger"
                    onClick={handleLogout}
                  >
                    Sign Out ({displayName})
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  className="saas-btn saas-btn--outline w-100"
                  onClick={closeNav}
                >
                  Login to Portal
                </Link>
              )}
              <Link
                href="/contact#demo-form"
                className="saas-btn saas-btn--primary w-100"
                onClick={closeNav}
              >
                Book a Free Demo
              </Link>
            </div>
          </nav>
        </>
      )}
    </>
  );
}
