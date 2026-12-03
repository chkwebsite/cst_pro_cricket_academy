import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { findUploadedFile } from "@/app/components/lib/upload-fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    ".apk": "application/vnd.android.package-archive",
    ".sha1": "text/plain; charset=utf-8",
};

function buildHeaders(filePath, stat, explicitMime) {
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || explicitMime || "application/octet-stream";

    const headers = new Headers({
        "Content-Type": contentType,
        "Content-Length": String(stat.size),
        "Cache-Control": "public, max-age=86400, must-revalidate",
        "X-Content-Type-Options": "nosniff",
        "Last-Modified": (stat.mtime instanceof Date ? stat.mtime : new Date()).toUTCString(),
    });

    if (ext === ".apk") {
        headers.set("Content-Disposition", 'attachment; filename="CST-Academy-MIS.apk"');
    } else if (ext === ".svg") {
        // Guard against active script execution inside uploaded SVGs
        headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
    }

    return headers;
}

export async function GET(_request, { params }) {
    try {
        const resolvedParams = await params;
        const segments = resolvedParams?.path;
        const found = await findUploadedFile(segments);

        if (!found) {
            return NextResponse.json(
                { success: false, message: "Uploaded file not found" },
                { status: 404, headers: { "Cache-Control": "no-store, must-revalidate" } }
            );
        }

        const buffer = found.buffer ?? (await fs.readFile(found.filePath));
        return new NextResponse(buffer, {
            status: 200,
            headers: buildHeaders(found.filePath, found.stat, found.mimeType),
        });
    } catch (error) {
        console.error("SERVE UPLOAD ERROR:", error);
        return NextResponse.json(
            { success: false, message: "Failed to read uploaded file" },
            { status: 500, headers: { "Cache-Control": "no-store, must-revalidate" } }
        );
    }
}

export async function HEAD(_request, { params }) {
    try {
        const resolvedParams = await params;
        const segments = resolvedParams?.path;
        const found = await findUploadedFile(segments);

        if (!found) {
            return new NextResponse(null, {
                status: 404,
                headers: { "Cache-Control": "no-store, must-revalidate" },
            });
        }

        return new NextResponse(null, {
            status: 200,
            headers: buildHeaders(found.filePath, found.stat, found.mimeType),
        });
    } catch {
        return new NextResponse(null, {
            status: 500,
            headers: { "Cache-Control": "no-store, must-revalidate" },
        });
    }
}
