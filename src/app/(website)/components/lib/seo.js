export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"
).replace(/\/+$/, "");

export const SITE_NAME = "CST Cricket Academy Management Software (MIS)";

export const PRIMARY_SEO_KEYWORDS = [
  "Cricket Academy Management Software",
  "Sports Academy Management System",
  "Cricket Academy Software India",
  "Sports Club Management Software",
  "Sports Fee Management Software",
];

export function mergeSeoKeywords(keywords = []) {
  const seen = new Set();
  const merged = [];
  for (const item of [...PRIMARY_SEO_KEYWORDS, ...(Array.isArray(keywords) ? keywords : [])]) {
    const clean = typeof item === "string" ? item.trim() : "";
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(clean);
    }
  }
  return merged;
}

export const DEFAULT_OG_IMAGE_PATH = "/images/website/cst-og-banner.png";

export const DEFAULT_OG_IMAGE = {
  url: DEFAULT_OG_IMAGE_PATH,
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "CST Cricket Academy Management Software & Sports Academy Management System India",
};

export function normalizeWebsitePath(path = "/") {
  if (!path || path === "/") return "/";
  return path.startsWith("/") ? path : `/${path}`;
}

export function buildAbsoluteUrl(path = "/") {
  const normalized = normalizeWebsitePath(path);
  return normalized === "/" ? SITE_URL : `${SITE_URL}${normalized}`;
}

export function normalizeOgImage(image, fallbackAlt) {
  if (!image) return [DEFAULT_OG_IMAGE];
  const rawUrl = typeof image === "string" ? image.trim() : String(image.url || "").trim();
  if (!rawUrl) return [DEFAULT_OG_IMAGE];
  const resolvedUrl = /^https?:\/\//i.test(rawUrl)
    ? rawUrl
    : rawUrl.startsWith("/")
    ? rawUrl
    : `/${rawUrl}`;

  if (typeof image === "string") {
    return [{ url: resolvedUrl, alt: fallbackAlt || DEFAULT_OG_IMAGE.alt }];
  }
  return [
    {
      ...image,
      url: resolvedUrl,
      alt: image.alt || fallbackAlt || DEFAULT_OG_IMAGE.alt,
    },
  ];
}

/**
 * Builds complete Next.js Metadata including Open Graph and Twitter Card tags.
 * Guarantees siteName, locale, type, url, and images are never dropped when
 * child routes override parent layout metadata (Next.js shallow-merges openGraph).
 */
export function createWebsiteMetadata({
  title,
  description,
  path = "/",
  canonical,
  keywords,
  image,
  imageAlt,
  ogTitle,
  ogDescription,
  twitterTitle,
  twitterDescription,
  type = "website",
  robots,
}) {
  const resolvedPath = normalizeWebsitePath(path);
  const fullUrl = buildAbsoluteUrl(resolvedPath);
  const plainTitle =
    typeof title === "string"
      ? title
      : title?.absolute || title?.default || SITE_NAME;
  const resolvedOgTitle =
    ogTitle ||
    (plainTitle.includes(SITE_NAME) ? plainTitle : `${plainTitle} | ${SITE_NAME}`);
  const resolvedOgDescription = ogDescription || description;
  const images = normalizeOgImage(image, imageAlt || resolvedOgTitle);
  const twitterImages = images.map((img) => img.url);

  const meta = {
    title,
    description,
    openGraph: {
      type,
      locale: "en_IN",
      siteName: SITE_NAME,
      url: fullUrl,
      title: resolvedOgTitle,
      description: resolvedOgDescription,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: twitterTitle || resolvedOgTitle,
      description: twitterDescription || resolvedOgDescription,
      images: twitterImages,
    },
  };

  const mergedKeywords = mergeSeoKeywords(keywords);
  if (mergedKeywords.length > 0) {
    meta.keywords = mergedKeywords;
  }

  if (canonical !== false) {
    meta.alternates = {
      canonical: canonical || resolvedPath,
    };
  }

  if (robots) {
    meta.robots = robots;
  }

  return meta;
}
