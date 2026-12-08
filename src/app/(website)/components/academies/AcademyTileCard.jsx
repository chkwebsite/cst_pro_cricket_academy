"use client";

import { useState } from "react";
import Link from "next/link";
import { MapPin, Building2, ArrowUpRight } from "lucide-react";

function getInitials(name = "") {
  const words = String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "CA";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * Shared responsive tile card displaying an academy's logo and name.
 */
export default function AcademyTileCard({ academy, showMeta = false }) {
  const [imgFailed, setImgFailed] = useState(false);

  const name = academy?.academy_name || academy?.name || "Cricket Academy";
  const logoSrc = !imgFailed && academy?.logo ? academy.logo : "";
  const location = [academy?.city, academy?.state].filter(Boolean).join(", ");

  return (
    <article className="card associate-academy-card h-100">
      <div className="associate-academy-card__logo-wrap">
        {logoSrc ? (
          <img
            src={logoSrc}
            alt={`${name} logo`}
            className="associate-academy-card__logo"
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="associate-academy-card__fallback" aria-hidden="true">
            {getInitials(name)}
          </div>
        )}
      </div>

      <h3 className="associate-academy-card__name" title={name}>
        {name}
      </h3>

      {showMeta && (
        <div className="associate-academy-card__meta">
          {location ? (
            <span className="associate-academy-card__location">
              <MapPin size={14} aria-hidden="true" />
              <span>{location}</span>
            </span>
          ) : (
            <span className="associate-academy-card__location">
              <Building2 size={14} aria-hidden="true" />
              <span>Verified Associate</span>
            </span>
          )}
          {academy?.id && (
            <Link
              href={`/branches?academy_id=${academy.id}`}
              className="associate-academy-card__link"
            >
              <span>Branches</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </article>
  );
}
