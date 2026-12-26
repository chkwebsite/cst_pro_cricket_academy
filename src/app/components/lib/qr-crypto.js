import crypto from "crypto";
import path from "path";
import { validateUploadedFile } from "./upload-validation.js";

export const QR_ENCRYPTION_VERSION = "aes-256-gcm-v1";
const FORMAT_VERSION_BYTE = 1;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const MAX_QR_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_QR_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const ALLOWED_QR_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

/**
 * Resolve 32-byte AES-256 encryption key strictly from server environment.
 * Supports 64-character hex string or base64-encoded 32-byte buffer.
 */
export function getQrEncryptionKey() {
    const raw = process.env.QR_ENCRYPTION_KEY?.trim();
    if (!raw) {
        throw new Error(
            "Server configuration error: QR_ENCRYPTION_KEY environment variable is not set."
        );
    }

    let keyBuf;
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
        keyBuf = Buffer.from(raw, "hex");
    } else {
        keyBuf = Buffer.from(raw, "base64");
    }

    if (keyBuf.length !== 32) {
        throw new Error(
            "Server configuration error: QR_ENCRYPTION_KEY must decode to exactly 32 bytes (64 hex chars or base64 256-bit key)."
        );
    }

    return keyBuf;
}

/**
 * Encrypt raw QR image binary bytes with AES-256-GCM.
 * Packet layout: [1B version][12B IV][16B AuthTag][Ciphertext]
 */
export function encryptQrImageBuffer(plainBuffer, { mimeType = "image/png" } = {}) {
    if (!Buffer.isBuffer(plainBuffer) || plainBuffer.length === 0) {
        throw new Error("QR image buffer must be a non-empty Buffer.");
    }

    const key = getQrEncryptionKey();
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(`${QR_ENCRYPTION_VERSION}:${mimeType}`, "utf8"));

    const ciphertext = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
        encryptedBuffer: Buffer.concat([
            Buffer.from([FORMAT_VERSION_BYTE]),
            iv,
            authTag,
            ciphertext,
        ]),
        encryptionVersion: QR_ENCRYPTION_VERSION,
    };
}

/**
 * Decrypt AES-256-GCM encrypted QR image payload on the server.
 */
export function decryptQrImageBuffer(encryptedBuffer, { mimeType = "image/png" } = {}) {
    if (!Buffer.isBuffer(encryptedBuffer) || encryptedBuffer.length <= 1 + IV_BYTES + AUTH_TAG_BYTES) {
        throw new Error("Corrupted or invalid encrypted QR payload.");
    }

    const formatVersion = encryptedBuffer[0];
    if (formatVersion !== FORMAT_VERSION_BYTE) {
        throw new Error(`Unsupported QR encryption format version: ${formatVersion}`);
    }

    const iv = encryptedBuffer.subarray(1, 1 + IV_BYTES);
    const authTag = encryptedBuffer.subarray(1 + IV_BYTES, 1 + IV_BYTES + AUTH_TAG_BYTES);
    const ciphertext = encryptedBuffer.subarray(1 + IV_BYTES + AUTH_TAG_BYTES);

    const key = getQrEncryptionKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(`${QR_ENCRYPTION_VERSION}:${mimeType}`, "utf8"));
    decipher.setAuthTag(authTag);

    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

/**
 * Validate QR image upload:
 * - Size limit (<= 2 MB)
 * - Extension whitelist (.png, .jpg, .jpeg, .webp)
 * - Anti-SVG / script / XML sniff check
 * - Magic-byte + MIME verification
 */
export async function validateQrUploadFile(file) {
    if (!file || typeof file !== "object" || typeof file.arrayBuffer !== "function" || file.size <= 0) {
        return { ok: false, message: "Please select a valid QR code image file." };
    }

    const originalName = String(file.name || "qr-code.png").trim();
    const ext = path.extname(originalName).toLowerCase();
    if (!ext || !ALLOWED_QR_EXTENSIONS.has(ext)) {
        return {
            ok: false,
            message: "Invalid file extension. Only PNG, JPG, JPEG, and WEBP QR images are allowed (SVG/scripts are blocked).",
        };
    }

    const declaredMime = String(file.type || "").toLowerCase().split(";")[0].trim();
    if (declaredMime.includes("svg") || declaredMime.includes("xml") || declaredMime.includes("html") || declaredMime.includes("javascript")) {
        return {
            ok: false,
            message: "SVG and script-capable files are strictly prohibited for security reasons.",
        };
    }

    const previewBytes = Buffer.from(await file.slice(0, 512).arrayBuffer()).toString("utf8").toLowerCase();
    if (
        previewBytes.includes("<svg") ||
        previewBytes.includes("<?xml") ||
        previewBytes.includes("<script") ||
        previewBytes.includes("<!doctype") ||
        previewBytes.includes("<html")
    ) {
        return {
            ok: false,
            message: "Malicious or SVG/script content detected inside uploaded file.",
        };
    }

    const baseCheck = await validateUploadedFile(file, {
        allowGif: false,
        allowPdf: false,
        maxBytes: MAX_QR_IMAGE_BYTES,
        label: "QR code image",
    });

    if (!baseCheck.ok) {
        return baseCheck;
    }

    if (!ALLOWED_QR_MIMES.has(baseCheck.mimeType)) {
        return {
            ok: false,
            message: "Only PNG, JPG, and WEBP QR images are supported.",
        };
    }

    return {
        ok: true,
        buffer: baseCheck.buffer,
        mimeType: baseCheck.mimeType,
        extension: baseCheck.extension,
        originalFilename: originalName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180),
        sizeBytes: baseCheck.buffer.length,
    };
}
