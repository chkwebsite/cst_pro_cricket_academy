import fs from "fs/promises";
import path from "path";
import { validateUploadedFile } from "./upload-validation";
import { saveUploadedFile } from "./upload-fs";
import { normalizeUploadUrl } from "./upload-path";
import { parseExternalGroundImages } from "./external-grounds";

const MAX_EXTERNAL_GROUND_IMAGES = 4;
const MAX_EXTERNAL_GROUND_IMAGE_SIZE = 2 * 1024 * 1024;

export function formatExternalGroundRow(row) {
    if (!row) return null;
    const rawImages = parseExternalGroundImages(row);
    const images = rawImages
        .map((img) => normalizeUploadUrl(img, "external-grounds"))
        .filter(Boolean);
    const primaryImage =
        images[0] ||
        (row.ground_image ? normalizeUploadUrl(row.ground_image, "external-grounds") : null);

    const facilitiesText = String(row.facilities || "").trim();
    const facilitiesList = facilitiesText
        ? facilitiesText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
        : [];

    return {
        ...row,
        ground_charges: Number(row.ground_charges || 0),
        hourly_charges: Number(row.hourly_charges || 0),
        match_charges: Number(row.match_charges || 0),
        status: Number(row.status ?? 1),
        ground_image: primaryImage,
        images,
        facilities_list: facilitiesList,
    };
}

function toSafeDecimal(value) {
    if (value === undefined || value === null || String(value).trim() === "") return 0;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return null;
    return Number(n.toFixed(2));
}

function parseRetainedImages(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) {
        return raw.map((x) => String(x || "").trim()).filter(Boolean);
    }
    const text = String(raw).trim();
    if (!text) return [];
    try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
            return parsed.map((x) => String(x || "").trim()).filter(Boolean);
        }
    } catch {
        // fallback comma-separated
    }
    return text
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
}

/**
 * Parses and validates External Ground create/update payloads from either
 * multipart/form-data (with optional image uploads) or application/json.
 */
export async function parseExternalGroundPayload(request, { isUpdate = false } = {}) {
    const contentType = String(request.headers.get("content-type") || "").toLowerCase();
    const fields = {};
    const uploadedFiles = [];

    if (contentType.includes("multipart/form-data")) {
        const formData = await request.formData();
        for (const [key, value] of formData.entries()) {
            if (typeof File !== "undefined" && value instanceof File) {
                if (value.size > 0) uploadedFiles.push(value);
            } else if (value && typeof value.arrayBuffer === "function") {
                if (Number(value.size || 0) > 0) uploadedFiles.push(value);
            } else {
                fields[key] = String(value);
            }
        }
    } else {
        const json = await request.json().catch(() => ({}));
        Object.assign(fields, json || {});
    }

    const ground_name = String(fields.ground_name ?? "").trim();
    const ground_code = String(fields.ground_code ?? "").trim();
    const owner_name = String(fields.owner_name ?? "").trim();
    const owner_mobile = String(fields.owner_mobile ?? "").trim();
    const alternate_mobile = String(fields.alternate_mobile ?? "").trim() || null;
    const owner_email = String(fields.owner_email ?? "").trim() || null;
    const address = String(fields.address ?? "").trim();
    const city = String(fields.city ?? "").trim() || null;
    const state = String(fields.state ?? "").trim() || null;
    const pincode = String(fields.pincode ?? "").trim() || null;
    const ground_type = String(fields.ground_type ?? "Turf").trim() || "Turf";
    const pitch_type = String(fields.pitch_type ?? "").trim() || null;
    const facilities = String(fields.facilities ?? "").trim() || null;
    const description = String(fields.description ?? "").trim() || null;
    const status = fields.status !== undefined && fields.status !== "" ? (Number(fields.status) === 0 ? 0 : 1) : 1;

    const ground_charges = toSafeDecimal(fields.ground_charges);
    const hourly_charges = toSafeDecimal(fields.hourly_charges);
    const match_charges = toSafeDecimal(fields.match_charges);

    const errors = {};
    if (!ground_name) errors.ground_name = "Ground name is required.";
    if (!owner_name) errors.owner_name = "Owner name is required.";
    if (!owner_mobile) errors.owner_mobile = "Owner mobile number is required.";
    if (!address) errors.address = "Ground address is required.";
    if (owner_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(owner_email)) {
        errors.owner_email = "Please enter a valid owner email address.";
    }
    if (ground_charges === null) errors.ground_charges = "Invalid ground charges amount.";
    if (hourly_charges === null) errors.hourly_charges = "Invalid hourly charges amount.";
    if (match_charges === null) errors.match_charges = "Invalid match charges amount.";

    const retainedImages = parseRetainedImages(
        fields.existing_images ?? fields.retained_images ?? fields.images
    );

    if (retainedImages.length + uploadedFiles.length > MAX_EXTERNAL_GROUND_IMAGES) {
        errors.ground_images = `You can attach up to ${MAX_EXTERNAL_GROUND_IMAGES} images per external ground.`;
    }

    if (Object.keys(errors).length > 0) {
        return { ok: false, errors, message: Object.values(errors)[0] };
    }

    const savedImageUrls = [...retainedImages];
    if (uploadedFiles.length > 0) {
        const uploadDir = path.join(
            process.cwd(),
            "public",
            "images",
            "uploads",
            "external-grounds"
        );
        await fs.mkdir(uploadDir, { recursive: true });

        for (const file of uploadedFiles) {
            const validated = await validateUploadedFile(file, {
                maxBytes: MAX_EXTERNAL_GROUND_IMAGE_SIZE,
                label: "external ground image",
            });
            if (!validated.ok) {
                return { ok: false, errors: { ground_images: validated.message }, message: validated.message };
            }
            const fileName = `${Date.now()}-${Math.floor(Math.random() * 1000000)}${validated.extension}`;
            const diskPath = path.join(uploadDir, fileName);
            const publicUrl = `/images/uploads/external-grounds/${fileName}`;
            await saveUploadedFile({
                diskPath,
                publicUrl,
                buffer: validated.buffer,
                mimeType: validated.mimeType,
            });
            savedImageUrls.push(publicUrl);
        }
    } else if (!isUpdate && fields.ground_image) {
        const directUrl = String(fields.ground_image).trim();
        if (directUrl && !savedImageUrls.includes(directUrl)) {
            savedImageUrls.unshift(directUrl);
        }
    }

    const dedupedImages = Array.from(new Set(savedImageUrls)).slice(0, MAX_EXTERNAL_GROUND_IMAGES);

    return {
        ok: true,
        hasImageUpdate:
            uploadedFiles.length > 0 ||
            fields.existing_images !== undefined ||
            fields.retained_images !== undefined ||
            fields.images !== undefined ||
            fields.ground_image !== undefined,
        data: {
            ground_code,
            ground_name,
            owner_name,
            owner_mobile,
            alternate_mobile,
            owner_email,
            address,
            city,
            state,
            pincode,
            ground_type,
            pitch_type,
            facilities,
            ground_charges: ground_charges ?? 0,
            hourly_charges: hourly_charges ?? 0,
            match_charges: match_charges ?? 0,
            ground_image: dedupedImages[0] || null,
            ground_images_json: dedupedImages.length > 0 ? JSON.stringify(dedupedImages) : null,
            description,
            status,
        },
    };
}
