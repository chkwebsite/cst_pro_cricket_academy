import fsSync from "fs";
import fs from "fs/promises";
import path from "path";
import { normalizeUploadUrl } from "./upload-path";

const ALLOWED_TOP_FOLDERS = new Set(["images", "uploads"]);

/**
 * Returns candidate `public` roots so both standard Next.js (`process.cwd()/public`)
 * and standalone builds (`.next/standalone` -> `../../public`) resolve uploaded files.
 */
export function getPublicRoots() {
    const cwd = process.cwd();
    const candidates = [path.join(/*turbopackIgnore: true*/ cwd, "public")];
    const standaloneParent = path.resolve(/*turbopackIgnore: true*/ cwd, "..", "..", "public");
    if (standaloneParent !== candidates[0] && fsSync.existsSync(/*turbopackIgnore: true*/ standaloneParent)) {
        candidates.push(standaloneParent);
    }
    return candidates;
}

/**
 * Resolves an uploaded file safely across candidate public roots, including
 * legacy `/uploads/<module>/...` <-> `/images/uploads/<module>/...` mappings.
 */
export async function findUploadedFileOnDisk(rawSegments) {
    const segments = (Array.isArray(rawSegments) ? rawSegments : [])
        .map((seg) => {
            try {
                return decodeURIComponent(String(seg || ""));
            } catch {
                return String(seg || "");
            }
        })
        .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..");

    if (segments.length < 2) return null;

    const normalizedRel = segments.join("/");
    const isImagesUploads =
        segments[0] === "images" && segments[1] === "uploads" && segments.length >= 3;
    const isDirectUploads = segments[0] === "uploads" && segments.length >= 2;

    if (!ALLOWED_TOP_FOLDERS.has(segments[0]) || (!isImagesUploads && !isDirectUploads)) {
        return null;
    }

    const candidateRelPaths = [normalizedRel];
    if (isDirectUploads) {
        candidateRelPaths.push(path.posix.join("images", normalizedRel));
    } else if (isImagesUploads) {
        candidateRelPaths.push(path.posix.join(...segments.slice(1)));
    }

    for (const root of getPublicRoots()) {
        const resolvedRoot = path.resolve(/*turbopackIgnore: true*/ root);
        for (const rel of candidateRelPaths) {
            const candidate = path.resolve(/*turbopackIgnore: true*/ resolvedRoot, rel);
            if (!candidate.startsWith(resolvedRoot + path.sep)) {
                continue;
            }
            try {
                const stat = await fs.stat(/*turbopackIgnore: true*/ candidate);
                if (stat.isFile()) {
                    return { filePath: candidate, stat };
                }
            } catch {
                // try next candidate
            }
        }
    }

    return null;
}

/**
 * Safely deletes an existing uploaded file given a stored URL or bare filename.
 */
export async function deleteUploadedFile(rawValue, fallbackFolder = "") {
    const normalized = normalizeUploadUrl(rawValue, fallbackFolder);
    if (!normalized || normalized.startsWith("http://") || normalized.startsWith("https://")) {
        return;
    }

    const relPath = normalized.replace(/^\/+/, "");
    const segments = relPath.split("/").filter(Boolean);
    const found = await findUploadedFileOnDisk(segments);
    if (found) {
        try {
            await fs.unlink(/*turbopackIgnore: true*/ found.filePath);
        } catch (err) {
            if (err.code !== "ENOENT") {
                console.warn("Unable to delete uploaded file:", normalized, err.message);
            }
        }
    }
}
