export const APK_FILENAME = "app-release.apk";
export const APK_RELATIVE_PATH = `/images/uploads/flutter-apk/${APK_FILENAME}`;

const FALLBACK_PRODUCTION_ORIGIN = "https://cstsports.in";

function normalizeOrigin(rawUrl) {
  return String(rawUrl || "")
    .trim()
    .replace(/\/+$/, "");
}

function isLocalDevelopmentOrigin(origin) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:\d+)?$/i.test(
    origin
  );
}

/**
 * Resolves the public APK URL dynamically from the live website domain when hosted
 * publicly, falling back to NEXT_PUBLIC_SITE_URL (never localhost) during local dev/SSR.
 */
export function getPublicApkDownloadUrl() {
  const configuredOrigin = normalizeOrigin(
    process.env.NEXT_PUBLIC_SITE_URL || FALLBACK_PRODUCTION_ORIGIN
  );

  if (typeof window !== "undefined" && window.location?.origin) {
    const currentOrigin = normalizeOrigin(window.location.origin);
    if (currentOrigin && !isLocalDevelopmentOrigin(currentOrigin)) {
      return `${currentOrigin}${APK_RELATIVE_PATH}`;
    }
  }

  return `${configuredOrigin}${APK_RELATIVE_PATH}`;
}
