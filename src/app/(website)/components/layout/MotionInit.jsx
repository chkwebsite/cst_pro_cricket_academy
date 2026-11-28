"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Progressive-enhancement motion layer (no dependencies).
 *  - Cursor spotlight on cards     (sets --mx / --my)
 *  - 3D tilt on [data-tilt] / hero orb
 *  - Magnetic buttons on .btn--red, .btn--ghost, [data-magnetic]
 *  - Hero parallax (background + visual)
 * Everything is skipped for touch devices and prefers-reduced-motion.
 */
export default function MotionInit() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduce) return;

    const cleanups = [];
    const spotSel = ".card, .feature, .program, .match, .branch, .stat, .step, .panel";

    if (fine) {
      // Event delegation: works for dynamically rendered cards too.
      const onMove = (e) => {
        const el = e.target.closest?.(spotSel);
        if (el) {
          const r = el.getBoundingClientRect();
          el.style.setProperty("--mx", `${e.clientX - r.left}px`);
          el.style.setProperty("--my", `${e.clientY - r.top}px`);
        }
        const tilt = e.target.closest?.("[data-tilt], .hero__orb");
        if (tilt) {
          const r = tilt.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width - 0.5;
          const y = (e.clientY - r.top) / r.height - 0.5;
          tilt.style.transform = `perspective(900px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg) scale(1.02)`;
        }
        const mag = e.target.closest?.(".btn--red, .btn--ghost, [data-magnetic]");
        if (mag && !mag.closest(".mobile-nav")) {
          const r = mag.getBoundingClientRect();
          const x = e.clientX - (r.left + r.width / 2);
          const y = e.clientY - (r.top + r.height / 2);
          mag.classList.add("magnetic");
          mag.style.transform = `translate(${x * 0.18}px, ${y * 0.3}px)`;
        }
      };
      const onOut = (e) => {
        const tilt = e.target.closest?.("[data-tilt], .hero__orb");
        if (tilt && !tilt.contains(e.relatedTarget)) tilt.style.transform = "";
        const mag = e.target.closest?.(".btn--red, .btn--ghost, [data-magnetic]");
        if (mag && !mag.contains(e.relatedTarget)) mag.style.transform = "";
      };
      document.addEventListener("mousemove", onMove, { passive: true });
      document.addEventListener("mouseout", onOut, { passive: true });
      cleanups.push(() => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseout", onOut);
      });
    }

    // Hero parallax
    const bg = document.querySelector(".hero__bg");
    const visual = document.querySelector(".hero__visual");
    const mark = document.querySelector(".hero__watermark");
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        if (y > 1400) return;
        if (bg) bg.style.translate = `0 ${y * 0.12}px`;
        if (visual) visual.style.translate = `0 ${y * -0.06}px`;
        if (mark) mark.style.translate = `0 ${y * 0.22}px`;
      });
    };
    if (bg || visual || mark) {
      window.addEventListener("scroll", onScroll, { passive: true });
      cleanups.push(() => window.removeEventListener("scroll", onScroll));
    }

    return () => cleanups.forEach((fn) => fn());
  }, [pathname]);

  return null;
}
