export default async function sitemap() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in";

  const staticRoutes = [
    "",
    "/about",
    "/price",
    "/pricing",
    "/register",
    "/login",
    "/programs",
    "/facilities",
    "/achievements",
    "/coaches",
    "/branches",
    "/ground-booking",
    "/my-bookings",
    "/tournaments",
    "/matches",
    "/gallery",
    "/shop",
    "/contact",
    "/book-free-trial",
    "/faq",
    "/rules",
    "/privacy-policy",
    "/terms-conditions",
    "/refund-policy",
    "/shipping-policy",
    "/sitemap",
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date().toISOString(),
    changeFrequency:
      route === ""
        ? "daily"
        : route === "/matches" || route === "/tournaments"
        ? "daily"
        : "weekly",
    priority:
      route === ""
        ? 1.0
        : route === "/price" ||
          route === "/register" ||
          route === "/programs" ||
          route === "/ground-booking" ||
          route === "/tournaments" ||
          route === "/matches"
        ? 0.9
        : 0.8,
  }));

  return staticRoutes;
}
