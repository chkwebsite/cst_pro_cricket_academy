import fsSync from "fs";
import fs from "fs/promises";
import path from "path";
import pool from "./db";
import { normalizeUploadUrl } from "./upload-path";

const ALLOWED_TOP_FOLDERS = new Set(["images", "uploads"]);
const MAX_DB_MEDIA_BYTES = 16 * 1024 * 1024; // 16 MB backup limit in MySQL LONGBLOB

const MIME_BY_EXT = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".heic": "image/heic",
    ".heif": "image/heif",
    ".svg": "image/svg+xml",
    ".pdf": "application/pdf",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
};

let ensureTablePromise = null;

async function ensureUploadedFilesTable() {
    if (!ensureTablePromise) {
        ensureTablePromise = pool
            .execute(
                `CREATE TABLE IF NOT EXISTS cst_uploaded_files (
                    file_path VARCHAR(512) NOT NULL PRIMARY KEY,
                    mime_type VARCHAR(120) NOT NULL DEFAULT 'application/octet-stream',
                    size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
                    content LONGBLOB NOT NULL,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
            )
            .catch((err) => {
                ensureTablePromise = null;
                throw err;
            });
    }
    return ensureTablePromise;
}

function inferMimeType(filePathOrUrl, explicitMime) {
    if (explicitMime && String(explicitMime).trim()) {
        return String(explicitMime).trim();
    }
    const ext = path.extname(String(filePathOrUrl || "")).toLowerCase();
    return MIME_BY_EXT[ext] || "application/octet-stream";
}

function buildDbPathCandidates(normalizedRel) {
    const cleanRel = String(normalizedRel || "").replace(/^\/+/, "");
    if (!cleanRel) return [];
    const primary = `/${cleanRel}`;
    if (cleanRel.startsWith("images/uploads/")) {
        return [primary, `/${cleanRel.slice("images/".length)}`];
    }
    if (cleanRel.startsWith("uploads/")) {
        return [primary, `/images/${cleanRel}`];
    }
    return [primary];
}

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
                    return { filePath: candidate, stat, normalizedRel };
                }
            } catch {
                // try next candidate
            }
        }
    }

    return null;
}

/**
 * Resolves an uploaded file from local disk first, and falls back to the
 * persistent `cst_uploaded_files` MySQL table (restoring the disk cache) so
 * uploaded files survive Hostinger / standalone container rebuilds.
 */
export async function findUploadedFile(rawSegments) {
    const onDisk = await findUploadedFileOnDisk(rawSegments);
    if (onDisk) {
        return {
            source: "disk",
            filePath: onDisk.filePath,
            stat: onDisk.stat,
            mimeType: inferMimeType(onDisk.filePath),
        };
    }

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

    const dbCandidates = buildDbPathCandidates(normalizedRel);
    if (dbCandidates.length === 0) return null;

    try {
        await ensureUploadedFilesTable();
        const placeholders = dbCandidates.map(() => "?").join(", ");
        const [rows] = await pool.query(
            `SELECT file_path, mime_type, size_bytes, content, updated_at
             FROM cst_uploaded_files
             WHERE file_path IN (${placeholders})
             LIMIT 1`,
            dbCandidates
        );
        if (!rows || rows.length === 0) return null;

        const row = rows[0];
        const buffer = Buffer.isBuffer(row.content)
            ? row.content
            : Buffer.from(row.content || "");
        if (!buffer.length) return null;

        // Best-effort restore onto primary public root so future requests hit disk
        const restoreRel = String(row.file_path || `/${normalizedRel}`).replace(/^\/+/, "");
        const primaryRoot = getPublicRoots()[0];
        if (primaryRoot && restoreRel) {
            const targetPath = path.resolve(/*turbopackIgnore: true*/ primaryRoot, restoreRel);
            if (targetPath.startsWith(path.resolve(/*turbopackIgnore: true*/ primaryRoot) + path.sep)) {
                fs.mkdir(/*turbopackIgnore: true*/ path.dirname(targetPath), { recursive: true })
                    .then(() => fs.writeFile(/*turbopackIgnore: true*/ targetPath, buffer))
                    .catch(() => {});
            }
        }

        return {
            source: "db",
            filePath: row.file_path,
            buffer,
            mimeType: inferMimeType(row.file_path, row.mime_type),
            stat: {
                size: buffer.length,
                mtime: row.updated_at ? new Date(row.updated_at) : new Date(),
            },
        };
    } catch (err) {
        console.warn("DB fallback lookup failed for upload:", normalizedRel, err.message);
        return null;
    }
}

/**
 * Writes an uploaded file to disk (including sibling standalone public root when present)
 * and persists a backup copy in `cst_uploaded_files` so redeploys never lose uploaded files.
 */
export async function saveUploadedFile({ diskPath, publicUrl, buffer, mimeType, flag }) {
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(diskPath), { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ diskPath, buf, flag ? { flag } : undefined);

    const normalizedUrl = normalizeUploadUrl(publicUrl);
    if (normalizedUrl && !normalizedUrl.startsWith("http://") && !normalizedUrl.startsWith("https://")) {
        const relPath = normalizedUrl.replace(/^\/+/, "");
        const resolvedPrimary = path.resolve(/*turbopackIgnore: true*/ diskPath);
        for (const root of getPublicRoots()) {
            const siblingPath = path.resolve(/*turbopackIgnore: true*/ root, relPath);
            if (
                siblingPath !== resolvedPrimary &&
                siblingPath.startsWith(path.resolve(/*turbopackIgnore: true*/ root) + path.sep)
            ) {
                await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(siblingPath), { recursive: true });
                await fs.writeFile(/*turbopackIgnore: true*/ siblingPath, buf).catch(() => {});
            }
        }

        if (buf.length > 0 && buf.length <= MAX_DB_MEDIA_BYTES) {
            try {
                await ensureUploadedFilesTable();
                const resolvedMime = inferMimeType(normalizedUrl, mimeType);
                await pool.query(
                    `INSERT INTO cst_uploaded_files (file_path, mime_type, size_bytes, content)
                     VALUES (?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        mime_type = VALUES(mime_type),
                        size_bytes = VALUES(size_bytes),
                        content = VALUES(content),
                        updated_at = CURRENT_TIMESTAMP`,
                    [normalizedUrl, resolvedMime, buf.length, buf]
                );
            } catch (err) {
                console.warn("Unable to persist upload backup to DB:", normalizedUrl, err.message);
            }
        }
    }
}

/**
 * Safely deletes an existing uploaded file from both local disk roots and `cst_uploaded_files`.
 */
export async function deleteUploadedFile(rawValue, fallbackFolder = "") {
    const normalized = normalizeUploadUrl(rawValue, fallbackFolder);
    if (!normalized || normalized.startsWith("http://") || normalized.startsWith("https://")) {
        return;
    }

    const relPath = normalized.replace(/^\/+/, "");
    const segments = relPath.split("/").filter(Boolean);

    // Remove from all candidate disk roots
    for (const root of getPublicRoots()) {
        const resolvedRoot = path.resolve(/*turbopackIgnore: true*/ root);
        for (const rel of [relPath, ...(segments[0] === "uploads" ? [`images/${relPath}`] : [])]) {
            const candidate = path.resolve(/*turbopackIgnore: true*/ resolvedRoot, rel);
            if (!candidate.startsWith(resolvedRoot + path.sep)) continue;
            try {
                await fs.unlink(/*turbopackIgnore: true*/ candidate);
            } catch (err) {
                if (err.code !== "ENOENT") {
                    console.warn("Unable to delete uploaded file:", normalized, err.message);
                }
            }
        }
    }

    // Remove from persistent DB backup store
    const dbCandidates = buildDbPathCandidates(relPath);
    if (dbCandidates.length > 0) {
        try {
            await ensureUploadedFilesTable();
            const placeholders = dbCandidates.map(() => "?").join(", ");
            await pool.query(
                `DELETE FROM cst_uploaded_files WHERE file_path IN (${placeholders})`,
                dbCandidates
            );
        } catch (err) {
            console.warn("Unable to delete upload backup from DB:", normalized, err.message);
        }
    }
}
