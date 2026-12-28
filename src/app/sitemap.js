import pool from "@/app/components/lib/db";
import { BLOG_ARTICLES } from "./(website)/data/blogData";

export const dynamic = "force-dynamic";

function toIsoDate(value, fallbackIso) {
  if (!value) return fallbackIso;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallbackIso : date.toISOString();
}

export default async function sitemap() {
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"
  ).replace(/\/+$/, "");

  const staticPaths = [
    "",
    "/about",
    "/solutions",
    "/features",
    "/mobile-app",
    "/price",
    "/create-academy",
    "/reviews",
    "/blog",
    "/faq",
    "/contact",
    "/login",
    "/register",
    "/academies",
    "/branches",
    "/programs",
    "/facilities",
    "/achievements",
    "/coaches",
    "/ground-booking",
    "/tournaments",
    "/matches",
    "/gallery",
    "/shop",
    "/book-free-trial",
    "/rules",
    "/privacy-policy",
    "/terms-conditions",
    "/refund-policy",
    "/shipping-policy",
    "/sitemap",
  ];

  const nowIso = new Date().toISOString();

  const staticRoutes = staticPaths.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: nowIso,
    changeFrequency:
      route === "" || route === "/matches" || route === "/tournaments"
        ? "daily"
        : "weekly",
    priority:
      route === ""
        ? 1.0
        : route === "/features" ||
          route === "/solutions" ||
          route === "/price" ||
          route === "/blog" ||
          route === "/contact" ||
          route === "/mobile-app"
        ? 0.9
        : route === "/login" || route === "/register"
        ? 0.7
        : 0.8,
  }));

  const blogRoutes = BLOG_ARTICLES.map((post) => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: toIsoDate(post.publishedAt, nowIso),
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  let coachRoutes = [];
  let productRoutes = [];

  try {
    const [coachRows] = await pool.query(
      `SELECT id, updated_at, created_at
       FROM cst_coaches
       WHERE is_deleted = 0 AND status = 1
       ORDER BY id DESC`
    );
    if (Array.isArray(coachRows)) {
      coachRoutes = coachRows
        .filter((row) => row?.id)
        .map((row) => ({
          url: `${baseUrl}/coaches/${row.id}`,
          lastModified: toIsoDate(row.updated_at || row.created_at, nowIso),
          changeFrequency: "weekly",
          priority: 0.75,
        }));
    }
  } catch {
    // Gracefully skip dynamic coach URLs if database is unavailable
  }

  try {
    const [productRows] = await pool.query(
      `SELECT id, slug, updated_at, created_at
       FROM cst_products
       WHERE is_deleted = 0
         AND status = 1
         AND (academy_id = 1 OR academy_id IS NULL)
       ORDER BY id DESC`
    );
    if (Array.isArray(productRows)) {
      productRoutes = productRows
        .filter((row) => row?.slug || row?.id)
        .map((row) => ({
          url: `${baseUrl}/shop/${encodeURIComponent(row.slug || String(row.id))}`,
          lastModified: toIsoDate(row.updated_at || row.created_at, nowIso),
          changeFrequency: "weekly",
          priority: 0.75,
        }));
    }
  } catch {
    // Gracefully skip dynamic product URLs if database is unavailable
  }

  return [...staticRoutes, ...blogRoutes, ...coachRoutes, ...productRoutes];
}
