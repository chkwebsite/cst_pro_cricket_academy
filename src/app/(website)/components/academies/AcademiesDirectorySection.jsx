"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, RotateCcw, Search } from "lucide-react";
import AcademyTileCard from "./AcademyTileCard";

/**
 * Full directory page grid rendering all active associate academies as responsive tiles.
 */
export default function AcademiesDirectorySection() {
  const [academies, setAcademies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const retryLoad = useCallback(() => {
    setLoading(true);
    setError("");
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function fetchAll() {
      try {
        const res = await fetch("/api/academies?scope=public", {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.message || "Failed to fetch associate academies.");
        }
        if (active) {
          setAcademies(Array.isArray(json.data) ? json.data : []);
          setError("");
        }
      } catch (err) {
        if (err?.name !== "AbortError" && active) {
          setError(err?.message || "Unable to fetch associate academies.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchAll();
    return () => {
      active = false;
      controller.abort();
    };
  }, [refreshTick]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return academies;
    return academies.filter((a) => {
      const hay = [
        a.academy_name,
        a.academy_code,
        a.city,
        a.state,
        a.address,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [academies, searchQuery]);

  return (
    <section className="section section--cream academies-directory">
      <div className="container">
        <div className="academies-directory__toolbar">
          <div className="academies-directory__count">
            <Building2 size={18} aria-hidden="true" />
            <span>
              Showing <strong>{filtered.length}</strong>{" "}
              {filtered.length === 1 ? "Academy" : "Academies"}
            </span>
          </div>

          <div className="academies-directory__search-wrap">
            <Search size={17} className="academies-directory__search-icon" aria-hidden="true" />
            <input
              type="search"
              className="form-control academies-directory__search"
              placeholder="Search academy by name, code, or city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search associate academies"
            />
            {searchQuery && (
              <button
                type="button"
                className="btn btn-sm btn-link text-decoration-none academies-directory__clear"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
              >
                <RotateCcw size={15} />
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="academies-grid" aria-busy="true">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((slot) => (
              <div key={slot} className="card associate-academy-card associate-academy-card--skeleton">
                <div className="associate-academy-card__skeleton-logo" />
                <div className="associate-academy-card__skeleton-title" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="card p-4 text-center">
            <p className="text-danger mb-3 fw-semibold">{error}</p>
            <div>
              <button
                type="button"
                className="btn btn--navy btn--sm"
                onClick={retryLoad}
              >
                Retry
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="card p-5 text-center">
            <p className="mb-2 fw-bold text-dark">No academies matched your search.</p>
            <p className="text-muted small mb-3">
              Try searching with a different academy name or city.
            </p>
            {searchQuery && (
              <div>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => setSearchQuery("")}
                >
                  Show All Academies
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="academies-grid">
            {filtered.map((academy, idx) => (
              <AcademyTileCard
                key={academy.id || idx}
                academy={academy}
                showMeta
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
