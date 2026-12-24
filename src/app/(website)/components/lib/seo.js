export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"
).replace(/\/+$/, "");

export const SITE_NAME = "CST Sports";
export const BRAND_TITLE_SUFFIX = "CST Sports MIS";

export const CORE_PILLAR_KEYWORDS = [
  "Cricket Academy Management Software",
  "Sports Academy Management Software",
  "Cricket Academy Management System",
  "Cricket Academy MIS",
  "Sports Management System",
  "Cricket ERP",
];

export const PRIMARY_SEO_KEYWORDS = [
  "Cricket Academy Management Software",
  "Cricket Academy Software",
  "Cricket Academy Management System",
  "Cricket Academy MIS",
  "Academy MIS",
  "Cricket MIS",
  "CST MIS",
  "Sports MIS",
  "MIS Cricket",
  "Sports Academy Management Software",
  "Sports Management System",
  "Sports Academy ERP Software",
  "Cricket ERP",
  "Sports ERP",
  "ERP Software",
  "Cricket Software",
  "Academy Software",
  "Academy Management",
  "Cricket Management",
  "Cricket Academy Fee Management Software",
  "Academy Fee Management Software",
  "Match Fee Management",
  "Cricket Player Management Software",
  "Cricket Coaching Management Software",
  "Cricket Attendance Management System",
  "Cricket Match Management Software",
  "Cricket Tournament Management Software",
  "Cricket Team Management",
  "Cricket Ground Management",
  "Ground Management",
  "Multi Branch Academy Management Software",
];

export function getGoogleSiteVerificationCode() {
  return String(
    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
      process.env.GOOGLE_SITE_VERIFICATION ||
      ""
  ).trim();
}

export function mergeSeoKeywords(
  keywords = [],
  { includeCore = true, maxKeywords = 12 } = {}
) {
  const seen = new Set();
  const merged = [];
  const pageList = Array.isArray(keywords) ? keywords : [];
  const source = includeCore
    ? [...pageList, ...CORE_PILLAR_KEYWORDS]
    : [...pageList];

  for (const item of source) {
    const clean = typeof item === "string" ? item.trim() : "";
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(clean);
      if (maxKeywords > 0 && merged.length >= maxKeywords) {
        break;
      }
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

export function buildBreadcrumbSchema(items = []) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: buildAbsoluteUrl(item.path),
    })),
  };
}

export function buildFaqSchema(faqs = []) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: (Array.isArray(faqs) ? faqs : []).map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };
}

export function buildWebPageSchema({
  title,
  description,
  path = "/",
}) {
  const url = buildAbsoluteUrl(path);
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: title,
    description,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#software` },
  };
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
 *
 * @param {object} options
 * @param {any} options.title
 * @param {string} options.description
 * @param {string} [options.path]
 * @param {string | boolean} [options.canonical]
 * @param {string[]} [options.keywords]
 * @param {boolean} [options.includeCoreKeywords]
 * @param {number} [options.maxKeywords]
 * @param {string | object | null} [options.image]
 * @param {string} [options.imageAlt]
 * @param {string} [options.ogTitle]
 * @param {string} [options.ogDescription]
 * @param {string} [options.twitterTitle]
 * @param {string} [options.twitterDescription]
 * @param {string} [options.type]
 * @param {any} [options.robots]
 * @returns {any}
 */
export function createWebsiteMetadata({
  title,
  description,
  path = "/",
  canonical = undefined,
  keywords = undefined,
  includeCoreKeywords = undefined,
  maxKeywords = 12,
  image = undefined,
  imageAlt = undefined,
  ogTitle = undefined,
  ogDescription = undefined,
  twitterTitle = undefined,
  twitterDescription = undefined,
  type = "website",
  robots = undefined,
}) {
  const resolvedPath = normalizeWebsitePath(path);
  const fullUrl = buildAbsoluteUrl(resolvedPath);
  const plainTitle =
    typeof title === "string"
      ? title
      : title?.absolute || title?.default || BRAND_TITLE_SUFFIX;
  const hasBrandInTitle =
    /cst sports/i.test(plainTitle) || plainTitle.includes("|");
  const resolvedOgTitle =
    ogTitle ||
    (hasBrandInTitle ? plainTitle : `${plainTitle} | ${BRAND_TITLE_SUFFIX}`);
  const resolvedOgDescription = ogDescription || description;
  const images = normalizeOgImage(image, imageAlt || resolvedOgTitle);
  const twitterImages = images.map((img) => img.url);
  const shouldIncludeCore =
    typeof includeCoreKeywords === "boolean"
      ? includeCoreKeywords
      : !(robots && robots.index === false);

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

  const mergedKeywords = mergeSeoKeywords(keywords, {
    includeCore: shouldIncludeCore,
    maxKeywords,
  });
  meta.keywords = mergedKeywords.length > 0 ? mergedKeywords : [];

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
