/**
 * Isomorphic media URL normalizer safe for both Client Components and Server Routes.
 */
export function normalizeUploadUrl(rawValue, defaultUploadSubfolder = "") {
    if (typeof rawValue !== "string") return "";
    let cleaned = rawValue.trim();
    if (!cleaned) return "";

    // Fix accidental spaces inserted inside "/ images / uploads / users / file.jpg"
    if (cleaned.includes("/ ")) {
        cleaned = cleaned.replace(/\s*\/\s*/g, "/").trim();
    }

    if (cleaned.startsWith("http://") || cleaned.startsWith("https://") || cleaned.startsWith("data:")) {
        return cleaned;
    }

    cleaned = cleaned.replace(/\\/g, "/");

    // If bare filename like "academy_123.png" and a subfolder is known, expand to full upload URL.
    if (!cleaned.includes("/") && defaultUploadSubfolder) {
        const folder = String(defaultUploadSubfolder).replace(/^\/+|\/+$/g, "");
        return `/images/uploads/${folder}/${cleaned}`;
    }

    return cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
}
