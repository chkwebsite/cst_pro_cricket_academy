"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import Slider from "react-slick";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { useResponsiveSlides } from "../lib/useResponsiveSlides";
import AcademyTileCard from "../academies/AcademyTileCard";

const NETWORK_HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: "Verified Coaching Standards",
    desc: "Structured age-group batches, certified mentors, and consistent skill evaluation.",
  },
  {
    icon: Layers,
    title: "Unified Cloud MIS",
    desc: "Real-time player attendance, 12-month fee tracking, and instant parent communication.",
  },
  {
    icon: Trophy,
    title: "Competitive Match Pathways",
    desc: "Inter-academy tournaments, shared turf grounds, and live digital match scorecards.",
  },
];

/**
 * Home page section showcasing the top 10 Associate Academies in a responsive
 * 4-column Slick slider with network highlights and a "Show More" action button below.
 */
export default function AssociateAcademiesSection({
  tag = "Our Network",
  title = "ASSOCIATE ACADEMIES",
  subtitle = "Discover verified cricket academies connected across our growing partner network. Each associate academy runs on CST Sports Cloud MIS to deliver structured coaching batches, transparent fee management, and competitive match pathways.",
}) {
  const [academies, setAcademies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const sliderRef = useRef(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadAcademies() {
      try {
        setLoading(true);
        setError("");
        const res = await fetch("/api/academies?scope=public", {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.message || "Failed to load associate academies.");
        }
        if (active && Array.isArray(json.data)) {
          setAcademies(json.data);
        }
      } catch (err) {
        if (err?.name !== "AbortError" && active) {
          setError(err?.message || "Unable to load associate academies.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAcademies();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const topAcademies = useMemo(() => academies.slice(0, 10), [academies]);
  const activeSlidesToShow = useResponsiveSlides(topAcademies.length || 4, 4);

  const sliderSettings = {
    dots: false,
    infinite: topAcademies.length > activeSlidesToShow,
    speed: 500,
    slidesToShow: activeSlidesToShow,
    slidesToScroll: 1,
    autoplay: topAcademies.length > activeSlidesToShow,
    autoplaySpeed: 4000,
    pauseOnHover: true,
    swipe: true,
    swipeToSlide: true,
    touchMove: true,
    touchThreshold: 10,
    arrows: false,
    adaptiveHeight: false,
  };

  return (
    <section
      className="section associate-academies"
      id="associate-academies"
    >
      <div className="container">
        <div
          className="section-head section-head--left associate-academies__head mb-4"
          data-reveal
        >
          <div style={{ flex: "1 1 320px" }}>
            <span className="eyebrow">{tag}</span>
            <h2 className="title mb-0">
              ASSOCIATE <em>ACADEMIES</em>
            </h2>
            <p className="lead mt-2 mb-0 associate-academies__lead">{subtitle}</p>
          </div>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            <div className="d-flex align-items-center gap-2 bg-white p-1 px-2 rounded-pill shadow-sm border">
              <button
                type="button"
                onClick={() => sliderRef.current?.slickPrev()}
                className="btn btn-sm btn-outline-secondary rounded-circle d-flex align-items-center justify-content-center p-0"
                style={{ width: "36px", height: "36px", transition: "all 0.2s ease" }}
                aria-label="Previous Associate Academies"
                title="Previous Associate Academies"
                disabled={topAcademies.length <= 1}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => sliderRef.current?.slickNext()}
                className="btn btn-sm btn-outline-secondary rounded-circle d-flex align-items-center justify-content-center p-0"
                style={{ width: "36px", height: "36px", transition: "all 0.2s ease" }}
                aria-label="Next Associate Academies"
                title="Next Associate Academies"
                disabled={topAcademies.length <= 1}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="associate-academies__highlights mb-4" data-reveal>
          {NETWORK_HIGHLIGHTS.map((item) => {
            const IconComp = item.icon;
            return (
              <div key={item.title} className="associate-highlight">
                <div className="associate-highlight__icon" aria-hidden="true">
                  <IconComp size={20} />
                </div>
                <div className="associate-highlight__body">
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {loading ? (
          <div className="academies-grid" aria-busy="true" aria-label="Loading associate academies">
            {[0, 1, 2, 3].map((slot) => (
              <div key={slot} className="card associate-academy-card associate-academy-card--skeleton">
                <div className="associate-academy-card__skeleton-logo" />
                <div className="associate-academy-card__skeleton-title" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="alert alert-warning text-center mb-0">{error}</div>
        ) : topAcademies.length === 0 ? (
          <div className="text-center text-muted py-4">
            No associate academies available right now.
          </div>
        ) : (
          <div className="cst-slider-wrapper associate-academies__slider">
            <Slider
              key={`associate-academies-${activeSlidesToShow}-${topAcademies.length}`}
              ref={sliderRef}
              {...sliderSettings}
            >
              {topAcademies.map((academy, idx) => (
                <div key={academy.id || idx} className="h-100">
                  <AcademyTileCard academy={academy} />
                </div>
              ))}
            </Slider>
          </div>
        )}

        <div className="associate-academies__actions" data-reveal>
          <Link href="/academies" className="btn btn--navy associate-academies__show-more">
            <span>Show More</span>
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
