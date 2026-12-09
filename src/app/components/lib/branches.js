import fs from "fs/promises";
import path from "path";
import pool from "./db.js";
import { validateUploadedFile } from "./upload-validation.js";
import { saveUploadedFile } from "./upload-fs.js";
import { normalizeUploadUrl } from "./upload-path.js";

const DEFAULT_PREFIX = "BR-";
const BRANCH_UPLOAD_DIR = path.join(process.cwd(), "public", "images", "uploads", "branches");
const MAX_BRANCH_IMAGE_BYTES = 2 * 1024 * 1024;

/**
 * Parses either multipart/form-data or application/json from a branch POST/PUT request.
 */
export async function parseBranchRequest(request) {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
        const formData = await request.formData();
        const getStr = (key, fallback = null) => {
            if (!formData.has(key)) return fallback;
            const val = formData.get(key);
            return typeof val === "string" ? val : fallback;
        };

        const hasImageField = formData.has("branch_image") || formData.has("remove_branch_image");
        const removeRequested =
            formData.get("remove_branch_image") === "1" ||
            formData.get("remove_branch_image") === "true";

        let branchImageFile = null;
        let branchImageString = null;

        if (formData.has("branch_image")) {
            const img = formData.get("branch_image");
            if (img && typeof img === "object" && typeof img.arrayBuffer === "function" && img.size > 0) {
                branchImageFile = img;
            } else if (typeof img === "string") {
                const trimmed = img.trim();
                branchImageString = trimmed === "null" ? "" : trimmed;
            }
        }

        return {
            academy_id: formData.get("academy_id"),
            branch_name: getStr("branch_name"),
            branch_code: getStr("branch_code"),
            directions: getStr("directions", null),
            email: getStr("email", null),
            phone: getStr("phone", null),
            address: getStr("address", null),
            city: getStr("city", null),
            state: getStr("state", null),
            pin_code: getStr("pin_code", null),
            status: formData.has("status") ? formData.get("status") : 1,
            branchImageFile,
            branchImageString,
            hasImageField,
            removeRequested,
        };
    }

    const body = await request.json();
    const hasImageField = "branch_image" in body || Boolean(body.remove_branch_image);
    const removeRequested = body.remove_branch_image === true || body.remove_branch_image === "1";

    let branchImageString = null;
    if ("branch_image" in body) {
        if (typeof body.branch_image === "string") {
            const trimmed = body.branch_image.trim();
            branchImageString = trimmed === "null" ? "" : trimmed;
        } else if (body.branch_image === null) {
            branchImageString = "";
        }
    }

    return {
        academy_id: body.academy_id,
        branch_name: body.branch_name,
        branch_code: body.branch_code,
        directions: body.directions ?? null,
        email: body.email ?? null,
        phone: body.phone ?? null,
        address: body.address ?? null,
        city: body.city ?? null,
        state: body.state ?? null,
        pin_code: body.pin_code ?? null,
        status: body.status ?? 1,
        branchImageFile: null,
        branchImageString,
        hasImageField,
        removeRequested,
    };
}

/**
 * Validates branch payload fields and returns either { ok: true, academyIdNumber }
 * or { ok: false, status: 400, message, errors }.
 */
export function validateBranchPayload(fields) {
    const {
        academy_id,
        branch_name,
        branch_code,
        email,
        phone,
        address,
        status = 1,
    } = fields;

    if (academy_id === undefined || academy_id === null || String(academy_id).trim() === "") {
        return {
            ok: false,
            status: 400,
            message: "academy_id is required",
            errors: { academy_id: "Please select an academy." },
        };
    }

    const academyIdNumber = Number(academy_id);
    if (!Number.isInteger(academyIdNumber) || academyIdNumber <= 0) {
        return {
            ok: false,
            status: 400,
            message: "Invalid academy_id",
            errors: { academy_id: "Invalid academy selected." },
        };
    }

    if (!branch_name?.trim()) {
        return {
            ok: false,
            status: 400,
            message: "Branch name is required",
            errors: { branch_name: "Branch name is required." },
        };
    }

    if (!branch_code?.trim()) {
        return {
            ok: false,
            status: 400,
            message: "Branch code is required",
            errors: { branch_code: "Branch code is required." },
        };
    }

    if (!email?.trim()) {
        return {
            ok: false,
            status: 400,
            message: "Email is required",
            errors: { email: "Email is required." },
        };
    }

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(email.trim())) {
        return {
            ok: false,
            status: 400,
            message: "Please enter a valid email address",
            errors: { email: "Please enter a valid email address (e.g. name@example.com)." },
        };
    }

    if (!phone?.trim()) {
        return {
            ok: false,
            status: 400,
            message: "Phone number is required",
            errors: { phone: "Phone number is required." },
        };
    }

    const phoneDigits = String(phone).replace(/\D/g, "");
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
        return {
            ok: false,
            status: 400,
            message: "Please enter a valid phone number (at least 10 digits)",
            errors: { phone: "Please enter a valid phone number (at least 10 digits)." },
        };
    }

    if (!address?.trim()) {
        return {
            ok: false,
            status: 400,
            message: "Address is required",
            errors: { address: "Address is required." },
        };
    }

    if (
        status !== 0 &&
        status !== 1 &&
        status !== "0" &&
        status !== "1"
    ) {
        return {
            ok: false,
            status: 400,
            message: "Status must be 0 or 1",
        };
    }

    return { ok: true, academyIdNumber };
}

/**
 * Validates a branch image file before writing to disk.
 */
export async function validateBranchImageFile(file) {
    return validateUploadedFile(file, {
        allowGif: true,
        maxBytes: MAX_BRANCH_IMAGE_BYTES,
        label: "branch image",
    });
}

/**
 * Saves an already-validated branch image to disk and persistent DB storage.
 */
export async function saveValidatedBranchImage(validated) {
    await fs.mkdir(BRANCH_UPLOAD_DIR, { recursive: true });
    const fileName = `branch_${Date.now()}_${Math.random().toString(10).substring(2, 8)}${validated.extension}`;
    const diskPath = path.join(BRANCH_UPLOAD_DIR, fileName);
    const publicUrl = `/images/uploads/branches/${fileName}`;

    await saveUploadedFile({
        diskPath,
        publicUrl,
        buffer: validated.buffer,
        mimeType: validated.mimeType,
    });

    return publicUrl;
}

/**
 * Normalizes a branch row's `branch_image` field for API responses.
 */
export function normalizeBranchRow(row) {
    if (!row) return row;
    return {
        ...row,
        branch_image: row.branch_image ? normalizeUploadUrl(row.branch_image, "branches") : null,
    };
}

/**
 * Extracts numeric sequence and optional prefix from a branch_code string.
 * Handles formats like:
 * - "BR-001" -> { num: 1, prefix: "BR-" }
 * - "BR-CODE-001" -> { num: 1, prefix: "BR-CODE-" }
 * - "GGN-BR-001" -> { num: 1, prefix: "GGN-BR-" }
 * - "BR001" -> { num: 1, prefix: "BR-" }
 * - "001" -> { num: 1, prefix: "BR-" }
 *
 * @param {string|null|undefined} branchCode
 * @returns {{ num: number, prefix: string } | null}
 */
export function extractBranchCodeNumber(branchCode) {
    if (!branchCode || typeof branchCode !== "string") return null;
    const trimmed = branchCode.trim();
    if (!trimmed) return null;

    // 1. Prefix with hyphen before numbers: e.g. "BR-001", "BR-CODE-001", "GGN-BR-001"
    const prefixMatch = trimmed.match(/^(.*?-)(\d+)$/);
    if (prefixMatch) {
        const num = parseInt(prefixMatch[2], 10);
        return Number.isFinite(num) ? { num, prefix: prefixMatch[1] } : null;
    }

    // 2. Letters followed directly by numbers: e.g. "BR001"
    const lettersNumMatch = trimmed.match(/^([A-Za-z]+)(\d+)$/);
    if (lettersNumMatch) {
        const num = parseInt(lettersNumMatch[2], 10);
        return Number.isFinite(num) ? { num, prefix: `${lettersNumMatch[1]}-` } : null;
    }

    // 3. Just digits: e.g. "001", "1"
    const justDigitsMatch = trimmed.match(/^(\d+)$/);
    if (justDigitsMatch) {
        const num = parseInt(justDigitsMatch[1], 10);
        return Number.isFinite(num) ? { num, prefix: DEFAULT_PREFIX } : null;
    }

    // 4. Any ending digits: e.g. "Branch 001"
    const anyEndDigits = trimmed.match(/^(.*?)(\d+)$/);
    if (anyEndDigits) {
        const num = parseInt(anyEndDigits[2], 10);
        return Number.isFinite(num) ? { num, prefix: anyEndDigits[1] || DEFAULT_PREFIX } : null;
    }

    return null;
}

/**
 * Formats a sequence number into standard branch code format.
 * Defaults to "BR-001", "BR-002", etc.
 *
 * @param {number|string} num
 * @param {string} [prefix]
 * @returns {string}
 */
export function formatBranchCode(num, prefix = DEFAULT_PREFIX) {
    const n = Number(num);
    const cleanPrefix = prefix || DEFAULT_PREFIX;
    if (!Number.isFinite(n) || n <= 0) {
        return `${cleanPrefix}001`;
    }
    return `${cleanPrefix}${String(n).padStart(3, "0")}`;
}

/**
 * Determines the next branch code academy-wise based on existing branches in the database.
 * If academyId is provided, checks ONLY that academy's branches.
 * If that academy has branches, takes the highest numeric sequence + 1.
 * If that academy has 0 branches, returns "BR-001".
 *
 * @param {object} options
 * @param {number|string|null} [options.academyId]
 * @param {object} [options.connection]
 * @returns {Promise<{success: boolean, academy_id: number|null, last_branch_code: string|null, last_number: number, next_number: number, next_branch_code: string}>}
 */
export async function getNextBranchCode({ academyId = null, connection = null } = {}) {
    const conn = connection || (await pool.getConnection());
    const shouldRelease = !connection;

    try {
        const hasAcademy =
            academyId !== null &&
            academyId !== undefined &&
            String(academyId).trim() !== "" &&
            !Number.isNaN(Number(academyId));

        let sql = `
            SELECT id, branch_code
            FROM cst_branch
            WHERE is_deleted = 0
              AND branch_code IS NOT NULL
              AND TRIM(branch_code) != ''
        `;
        const values = [];

        if (hasAcademy) {
            sql += ` AND academy_id = ?`;
            values.push(Number(academyId));
        }

        sql += ` ORDER BY id DESC LIMIT 500`;

        const [rows] = await conn.execute(sql, values);

        let lastBranchCode = null;
        let lastNum = 0;
        let maxNum = 0;
        let detectedPrefix = DEFAULT_PREFIX;

        if (rows && rows.length > 0) {
            lastBranchCode = rows[0].branch_code;
            const firstParsed = extractBranchCodeNumber(lastBranchCode);
            if (firstParsed) {
                lastNum = firstParsed.num;
                if (firstParsed.prefix) detectedPrefix = firstParsed.prefix;
            }

            for (const row of rows) {
                const parsed = extractBranchCodeNumber(row.branch_code);
                if (parsed && parsed.num > maxNum) {
                    maxNum = parsed.num;
                    if (parsed.prefix) detectedPrefix = parsed.prefix;
                }
            }
        }

        const nextNum = maxNum > 0 ? maxNum + 1 : 1;
        const nextBranchCode = formatBranchCode(nextNum, detectedPrefix);

        return {
            success: true,
            academy_id: hasAcademy ? Number(academyId) : null,
            last_branch_code: lastBranchCode,
            last_number: lastNum,
            next_number: nextNum,
            next_branch_code: nextBranchCode,
        };
    } finally {
        if (shouldRelease) {
            conn.release();
        }
    }
}
