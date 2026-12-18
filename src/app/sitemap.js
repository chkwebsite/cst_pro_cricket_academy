import { BLOG_ARTICLES } from "./(website)/data/blogData";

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
    "/pricing",
    "/reviews",
    "/blog",
    "/faq",
    "/contact",
    "/register",
    "/login",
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
        : 0.8,
  }));

  const blogRoutes = BLOG_ARTICLES.map((post) => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: new Date(post.publishedAt).toISOString(),
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  return [...staticRoutes, ...blogRoutes];
}
