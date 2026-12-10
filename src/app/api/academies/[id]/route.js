import pool from "@/app/components/lib/db";
import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { recordSubscriptionHistory } from "@/app/components/lib/subscription-service";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import { deleteUploadedFile, saveUploadedFile } from "@/app/components/lib/upload-fs";
import { computeUpdatedFieldLabels, notifyAcademyRegistration } from "@/app/components/lib/email";

// GET SINGLE ACADEMY LIST

export async function GET(req, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(req);
    if (errorResponse) return errorResponse;
    const { id } = await params;

    if (!authUser.isSuperAdmin && Number(authUser.academy_id) !== Number(id)) {
        return NextResponse.json({
            success: false,
            message: "Access denied: You can only access your own academy records"
        }, { status: 403 });
    }

    const connection = await pool.getConnection();
    try {
        const [rows] = await connection.query(`
            SELECT * from cst_academy WHERE id = ? AND is_deleted = 0 LIMIT 1 `, [id]);
        if (rows.length === 0) {
            return NextResponse.json({
                success: false,
                message: "Academy not found"
            }, { status: 404 })
        }
        const academy = rows[0];
        if (academy.logo) {
            academy.logo = normalizeUploadUrl(academy.logo, "academy");
        }
        return NextResponse.json({
            success: true,
            message: "Academy fetched successfully",
            data: academy
        })
    } catch (error) {
        return NextResponse.json(
            {
                success: false,
                message: "Failed to fetch academy",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}

// UPDATE SINGLE ACADEMY LIST

export async function PUT(req, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(req);
    if (errorResponse) return errorResponse;
    const { id } = await params;

    if (!authUser.isSuperAdmin && (!authUser.isAcademyAdmin || Number(authUser.academy_id) !== Number(id))) {
        return NextResponse.json({
            success: false,
            message: "Access denied: You can only edit your own academy records"
        }, { status: 403 });
    }

    const connection = await pool.getConnection();
    try {
        const formData = await req.formData();

        const academy_name = formData.get("academy_name");
        const academy_code = formData.get("academy_code");
        const contact_person= formData.get("contact_person");
        const email = formData.get("email");
        const phone = formData.get("phone");
        const website = formData.get("website");
        const address = formData.get("address");
        const city = formData.get("city");
        const state = formData.get("state");
        const pin_code = formData.get("pin_code");
        const gst_no = formData.get("gst_no");
        const pan_no = formData.get("pan_no");
        const status = formData.get("status") || 1;

        const logo = formData.get("logo");

        const [existingRows] = await connection.query(`
            SELECT * from cst_academy WHERE id = ? AND is_deleted = 0 LIMIT 1`, [id]);

        if (existingRows.length === 0) {
            return NextResponse.json({
                success: false,
                message: "Academy not found"
            }, { status: 404 })
        }

        const existingAcademy = existingRows[0];

        const errors = {};

        if (!academy_name || !academy_name.trim()) {
            errors.academy_name = "Academy name is required.";
        }

        if (!academy_code || !academy_code.trim()) {
            errors.academy_code = "Academy code is required.";
        }

        if (!contact_person || !contact_person.trim()) {
            errors.contact_person = "Contact person is required.";
        }

        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!email || !email.trim()) {
            errors.email = "Email is required.";
        } else if (!emailRegex.test(email.trim())) {
            errors.email = "Please enter a valid email address.";
        }

        if (!phone || !phone.trim()) {
            errors.phone = "Phone number is required.";
        } else {
            const digits = String(phone).replace(/\D/g, "");
            if (digits.length < 10 || digits.length > 15) {
                errors.phone = "Please enter a valid phone number (at least 10 digits).";
            }
        }

        if (!address || !address.trim()) {
            errors.address = "Address is required.";
        }

        if (!city || !city.trim()) {
            errors.city = "City is required.";
        }

        if (!state || !state.trim()) {
            errors.state = "State is required.";
        }

        if (pin_code && pin_code.trim()) {
            if (!/^\d{6}$/.test(pin_code.trim())) {
                errors.pin_code = "Please enter a valid 6-digit pin code.";
            }
        }

        if (Object.keys(errors).length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: Object.values(errors)[0],
                    errors,
                },
                { status: 400 }
            );
        }

        // Duplicate code check (excluding current id)
        const [duplicateCode] = await connection.query(
            `SELECT id FROM cst_academy WHERE academy_code = ? AND id != ? AND is_deleted = 0 LIMIT 1`,
            [academy_code.trim(), id]
        );
        if (duplicateCode.length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Academy code already exists",
                    errors: { academy_code: "Academy code already exists." },
                },
                { status: 409 }
            );
        }

        let logoName = existingAcademy.logo;

        // New Logo Upload
        if (logo && typeof logo !== "string" && logo.size > 0) {
            const validated = await validateUploadedFile(logo, {
                allowGif: true,
                maxBytes: 2 * 1024 * 1024,
                label: "academy logo",
            });
            if (!validated.ok) {
                return NextResponse.json({
                    success: false,
                    message: validated.message
                }, { status: 400 });
            }

            const uploadDir = path.join(
                process.cwd(),
                "public", "images", "uploads", "academy"
            )

            await fs.mkdir(uploadDir, { recursive: true });
            const extension = validated.extension;
            const newLogoName = `academy_${Date.now()}_${Math.random().toString(10).substring(2, 8)}${extension}`;
            const filePath = path.join(uploadDir, newLogoName);
            await saveUploadedFile({
                diskPath: filePath,
                publicUrl: `/images/uploads/academy/${newLogoName}`,
                buffer: validated.buffer,
                mimeType: validated.mimeType,
            });

            if (existingAcademy.logo) {
                await deleteUploadedFile(existingAcademy.logo, "academy");
            }
            logoName = newLogoName;
        }

        await connection.query(
            `
        UPDATE cst_academy
        SET
          academy_name = ?,
            academy_code = ?,
            contact_person = ?,
            logo = ?,
            email = ?,
            phone = ?,
            website = ?,
            address = ?,
            city = ?,
            state = ?,
            pin_code = ?,
            gst_no = ?, 
            pan_no = ?,
            status = ?
        WHERE id = ?
      `,
            [
                academy_name.trim(),
                academy_code.trim(),
                contact_person.trim(),
                logoName,
                email.trim(),
                phone.trim(),
                website?.trim() || null,
                address.trim(),
                city.trim(),
                state.trim(),
                pin_code?.trim() || null,
                gst_no?.trim() || null, 
                pan_no?.trim() || null,
                status !== null && status !== ""
                    ? Number(status)
                    : existingAcademy.status,
                id,
            ]
        );
        const updatedStatus =
            status !== null && status !== ""
                ? Number(status)
                : existingAcademy.status;

        const updatedFields = computeUpdatedFieldLabels(
            existingAcademy,
            {
                academy_name,
                academy_code,
                contact_person,
                email,
                phone,
                website,
                address,
                city,
                state,
                pin_code,
                gst_no,
                pan_no,
                status: updatedStatus,
            },
            {
                academy_name: "Academy Name",
                academy_code: "Academy Code",
                contact_person: "Contact Person",
                email: "Email",
                phone: "Phone",
                website: "Website",
                address: "Address",
                city: "City",
                state: "State",
                pin_code: "Pin Code",
                gst_no: "GST No",
                pan_no: "PAN No",
                status: "Status",
            }
        );

        const emailNotification = await notifyAcademyRegistration({
            email: email.trim(),
            previousEmail: existingAcademy.email,
            academyId: Number(id),
            academyName: academy_name.trim(),
            academyCode: academy_code.trim(),
            contactPerson: contact_person.trim(),
            adminName: contact_person.trim(),
            phone: phone.trim(),
            city: city.trim(),
            state: state.trim(),
            website: website?.trim() || null,
            status: updatedStatus,
            adminUserId: authUser?.id || null,
            isUpdate: true,
            updatedFields,
        });

        return NextResponse.json({
            success: true,
            message: "Academy updated successfully",
            email_notification: emailNotification,
            data: {
                id,
                academy_name:
                    academy_name?.trim() || existingAcademy.academy_name,
                logo: logoName
                    ? `/images/uploads/academy/${logoName}`
                    : null,
            },
        });

    } catch (error) {
        return NextResponse.json(
            {
                success: false,
                message: "Failed to update academy",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}

// DELETE - Soft Delete
// =========================
export async function DELETE(request, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;
    if (!authUser.isSuperAdmin) {
        return NextResponse.json({
            success: false,
            message: "Only Super Admin can delete academies"
        }, { status: 403 });
    }

    const connection = await pool.getConnection();
    try {
        const { id } = await params;

        const [rows] = await connection.query(
            `
        SELECT id, logo
        FROM cst_academy
        WHERE id = ?
        AND is_deleted = 0
        LIMIT 1
      `,
            [id]
        );

        if (rows.length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Academy not found",
                },
                { status: 404 }
            );
        }

        // Soft delete
        await connection.query(
            `
        UPDATE cst_academy
        SET is_deleted = 1,
            status = 0
        WHERE id = ?
      `,
            [id]
        );

        return NextResponse.json({
            success: true,
            message: "Academy deleted successfully",
        });
    } catch (error) {
        console.error("DELETE Academy Error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "Failed to delete academy",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}

// PATCH: Toggle Academy Status (Super Admin only)
export async function PATCH(req, { params }) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(req, { skipSubscriptionCheck: true });
    if (errorResponse) return errorResponse;

    if (!authUser.isSuperAdmin) {
        return NextResponse.json(
            { success: false, message: "Forbidden: Only Super Admin can change academy active status" },
            { status: 403 }
        );
    }

    const { id } = await params;
    const body = await req.json();
    const newStatus = body.status !== undefined ? (Number(body.status) === 1 ? 1 : 0) : 1;
    const remarks = body.remarks || (newStatus === 1 ? "Manually activated by Super Admin" : "Manually deactivated by Super Admin");

    const connection = await pool.getConnection();
    try {
        const [existing] = await connection.query(
            "SELECT id, academy_name, status FROM cst_academy WHERE id = ? AND is_deleted = 0 LIMIT 1",
            [id]
        );

        if (existing.length === 0) {
            return NextResponse.json({ success: false, message: "Academy not found" }, { status: 404 });
        }

        const prev = existing[0];

        await connection.query(
            "UPDATE cst_academy SET status = ?, updated_at = NOW() WHERE id = ?",
            [newStatus, id]
        );

        // Record audit in subscription history
        await recordSubscriptionHistory({
            connection,
            academyId: Number(id),
            subscriptionId: null,
            eventType: newStatus === 1 ? "manual_academy_activated" : "manual_academy_deactivated",
            planId: null,
            previousValues: { status: prev.status },
            newValues: { status: newStatus },
            changedBy: authUser.id,
            remarks: `${remarks} (${prev.academy_name})`,
        });

        return NextResponse.json({
            success: true,
            message: `Academy "${prev.academy_name}" has been ${newStatus === 1 ? "activated" : "deactivated"} successfully`,
            data: {
                id: Number(id),
                academy_name: prev.academy_name,
                status: newStatus,
            },
        });
    } catch (error) {
        console.error("PATCH Academy Error:", error);
        return NextResponse.json(
            { success: false, message: "Failed to update academy status", error: error.message },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}

// GET / api / academy	All academies
// GET / api / academy ? id = 1	Academy by ID
// GET / api / academy / 1	Academy by ID
// GET / api / academy ? search = Delhi	Search
// GET / api / academy ? status = 1	Active academies
// POST / api / academy	Create + logo upload
// PUT / api / academy / 1	Update + optional new logo
// DELETE / api / academy / 1	Soft delete
