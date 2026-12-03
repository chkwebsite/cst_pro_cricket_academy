/**
 * Shared server-side binary signature & MIME validation for uploaded files.
 * Protects against spoofed extensions while tolerating missing/octet-stream
 * multipart Content-Type headers when the actual file header bytes are valid.
 */

const SIGNATURE_DETECTORS = [
    {
        mime: "image/jpeg",
        ext: ".jpg",
        kind: "image",
        match: (buf) =>
            buf.length >= 3 &&
            buf[0] === 0xff &&
            buf[1] === 0xd8 &&
            buf[2] === 0xff,
    },
    {
        mime: "image/png",
        ext: ".png",
        kind: "image",
        match: (buf) =>
            buf.length >= 8 &&
            buf[0] === 0x89 &&
            buf[1] === 0x50 &&
            buf[2] === 0x4e &&
            buf[3] === 0x47 &&
            buf[4] === 0x0d &&
            buf[5] === 0x0a &&
            buf[6] === 0x1a &&
            buf[7] === 0x0a,
    },
    {
        mime: "image/webp",
        ext: ".webp",
        kind: "image",
        match: (buf) =>
            buf.length >= 12 &&
            buf.toString("ascii", 0, 4) === "RIFF" &&
            buf.toString("ascii", 8, 12) === "WEBP",
    },
    {
        mime: "image/gif",
        ext: ".gif",
        kind: "gif",
        match: (buf) =>
            buf.length >= 6 &&
            buf[0] === 0x47 &&
            buf[1] === 0x49 &&
            buf[2] === 0x46 &&
            buf[3] === 0x38 &&
            (buf[4] === 0x37 || buf[4] === 0x39) &&
            buf[5] === 0x61,
    },
    {
        mime: "application/pdf",
        ext: ".pdf",
        kind: "pdf",
        match: (buf) =>
            buf.length >= 5 &&
            buf[0] === 0x25 &&
            buf[1] === 0x50 &&
            buf[2] === 0x44 &&
            buf[3] === 0x46 &&
            buf[4] === 0x2d,
    },
];

const NORMALIZED_MIMES = {
    "image/jpeg": "image/jpeg",
    "image/jpg": "image/jpeg",
    "image/pjpeg": "image/jpeg",
    "image/png": "image/png",
    "image/webp": "image/webp",
    "image/x-webp": "image/webp",
    "image/gif": "image/gif",
    "application/pdf": "application/pdf",
};

export function detectFileSignature(buffer) {
    if (!buffer || !Buffer.isBuffer(buffer)) return null;
    for (const det of SIGNATURE_DETECTORS) {
        if (det.match(buffer)) {
            return { mime: det.mime, ext: det.ext, kind: det.kind };
        }
    }
    return null;
}

export async function validateUploadedFile(
    file,
    {
        allowGif = false,
        allowPdf = false,
        maxBytes = 2 * 1024 * 1024,
        label = "file",
    } = {}
) {
    if (!file || typeof file !== "object" || typeof file.arrayBuffer !== "function" || file.size <= 0) {
        return { ok: false, message: `Please select a valid ${label}.` };
    }

    if (file.size > maxBytes) {
        const limitMb = (maxBytes / (1024 * 1024)).toFixed(0);
        return {
            ok: false,
            message: `${file.name || label} exceeds the ${limitMb}MB size limit.`,
        };
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectFileSignature(buffer);

    const allowedDesc = [
        "JPG",
        "JPEG",
        "PNG",
        "WEBP",
        ...(allowGif ? ["GIF"] : []),
        ...(allowPdf ? ["PDF"] : []),
    ].join(", ");

    if (!detected) {
        return {
            ok: false,
            message: `Invalid ${label} format (${file.type || "unknown"}). Only ${allowedDesc} files are allowed.`,
        };
    }

    if (detected.kind === "gif" && !allowGif) {
        return {
            ok: false,
            message: `Invalid ${label} type (GIF is not supported here). Only ${allowedDesc} files are allowed.`,
        };
    }

    if (detected.kind === "pdf" && !allowPdf) {
        return {
            ok: false,
            message: `Invalid ${label} type (PDF is not supported here). Only ${allowedDesc} images are allowed.`,
        };
    }

    // Reject explicit conflicting MIME type (e.g. text/plain disguised with binary header),
    // while allowing empty or application/octet-stream from native mobile pickers.
    const declaredRaw = String(file.type || "").toLowerCase().split(";")[0].trim();
    if (
        declaredRaw &&
        declaredRaw !== "application/octet-stream" &&
        declaredRaw !== "binary/octet-stream"
    ) {
        const normalized = NORMALIZED_MIMES[declaredRaw];
        if (!normalized || normalized !== detected.mime) {
            return {
                ok: false,
                message: `Invalid ${label} type (${file.type}). Only ${allowedDesc} files are allowed.`,
            };
        }
    }

    return {
        ok: true,
        buffer,
        extension: detected.ext,
        mimeType: detected.mime,
    };
}
