"use client";

import { useEffect, useState } from "react";

/**
 * Compute reactive `slidesToShow` from viewport width so `react-slick`
 * renders the expected mobile/tablet/desktop slide count on initial load.
 */
export function useResponsiveSlides(itemCount, desktopSlides = 3) {
  const [viewportWidth, setViewportWidth] = useState(null);

  useEffect(() => {
    const updateWidth = () => {
      setViewportWidth(window.innerWidth);
    };

    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  let maxSlides = desktopSlides;
  if (viewportWidth !== null) {
    if (viewportWidth < 768) {
      maxSlides = 1;
    } else if (viewportWidth < 992) {
      maxSlides = Math.min(2, desktopSlides);
    } else if (viewportWidth < 1200) {
      maxSlides = Math.min(3, desktopSlides);
    }
  }

  return Math.min(maxSlides, Math.max(1, itemCount));
}
