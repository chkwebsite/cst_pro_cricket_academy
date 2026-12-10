import { NextResponse } from "next/server";
import pool from "@/app/components/lib/db";
import fs from "fs/promises";
import path from "path";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation";
import { validateUploadedFile } from "@/app/components/lib/upload-validation";
import { saveUploadedFile } from "@/app/components/lib/upload-fs";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import { notifyAcademyRegistration } from "@/app/components/lib/email";


// GET ACADEMY LIST WITH FILTER
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get("id");
        const search = searchParams.get("search");
        const status = searchParams.get("status");

        let sql = `
      SELECT
        id,
        academy_name,
        academy_code,
        logo,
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
        status,
        is_deleted,
        created_at,
        updated_at
      FROM cst_academy
      WHERE is_deleted = 0
    `;

        const params = [];

        const isPublicScope =
            searchParams.get("scope") === "all" ||
            searchParams.get("scope") === "public" ||
            searchParams.get("public") === "true";

        const authUser = isPublicScope ? null : (await getAuthenticatedUser(request)).user;

        if (authUser && !isPublicScope) {
            if (!authUser.isSuperAdmin) {
                sql += ` AND id = ?`;
                params.push(authUser.academy_id);
            } else if (id && id !== "all") {
                sql += ` AND id = ?`;
                params.push(id);
            }
            if (status !== null && status !== "" && status !== "all") {
                sql += ` AND status = ?`;
                params.push(Number(status));
            }
        } else {
            // Public website access: list active, non-deleted academies
            sql += ` AND status = 1`;
            if (id && id !== "all") {
                sql += ` AND id = ?`;
                params.push(id);
            }
        }

        if (search) {
            sql += ` AND (academy_name LIKE ? OR phone LIKE ? OR email LIKE ? OR city LIKE ? OR state LIKE ?)`;
            const searchValue = `%${search}%`;
            params.push(searchValue, searchValue, searchValue, searchValue, searchValue);
        }

        sql += ` ORDER BY id DESC`;

        const [rows] = await pool.query(sql, params);
        const normalizedRows = rows.map((row) => ({
            ...row,
            logo: row.logo ? normalizeUploadUrl(row.logo, "academy") : null,
        }));

        return NextResponse.json(
            {
                success: true,
                message: "Academy list fetched successfully",
                data: normalizedRows,
            },
            { status: 200 }
        );
    } catch (error) {
        console.error("GET ACADEMIES ERROR:", error);
        return NextResponse.json(
            {
                success: false,
                message: error.message || "Failed to load academies",
            },
            { status: 500 }
        );
    }
}

// POST ACADEMY

export async function POST(request) {
    const { user: authUser, errorResponse } = await getAuthenticatedUser(request);
    if (errorResponse) return errorResponse;

    if (!authUser.isSuperAdmin) {
        return NextResponse.json(
            { success: false, message: "Only Super Admin can register new academies" },
            { status: 403 }
        );
    }

    const connection = await pool.getConnection();
    try {
        const formData = await request.formData();

        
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

        const [existing] =
            await connection.query(
                `
                SELECT id
                FROM cst_academy
                WHERE academy_code = ?
                LIMIT 1
                `,
                [academy_code.trim()]
            );


        if (existing.length > 0) {

            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Academy code already exists",
                    errors: { academy_code: "Academy code already exists." },
                },
                { status: 409 }
            );
        }

        let logoName = null;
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
            );

            await fs.mkdir(uploadDir, { recursive: true });

            const extension = validated.extension;
            logoName = `academy_${Date.now()}_${Math.random().toString(10).substring(2, 8)}${extension}`;

            const filePath = path.join(uploadDir, logoName);

            await saveUploadedFile({
                diskPath: filePath,
                publicUrl: `/images/uploads/academy/${logoName}`,
                buffer: validated.buffer,
                mimeType: validated.mimeType,
            });
        }

        const [result] = await connection.query(`
            INSERT INTO cst_academy (
            academy_name,
            academy_code,
            contact_person,
            logo,
            email,
            phone,
            website,
            address,
            city,
            state,
            pin_code,
            gst_no, 
            pan_no,
            status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,[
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
            status,
            ]);

        const emailNotification = await notifyAcademyRegistration({
            email: email.trim(),
            academyId: result.insertId,
            academyName: academy_name.trim(),
            academyCode: academy_code.trim(),
            adminName: contact_person.trim(),
            contactPerson: contact_person.trim(),
            phone: phone.trim(),
            city: city.trim(),
            state: state.trim(),
            website: website?.trim() || null,
            status,
            adminUserId: authUser?.id || null,
            isUpdate: false,
        });

        return NextResponse.json(
            {
                success: true,
                message: "Academy created successfully",
                email_notification: emailNotification,
                data: {
                    id: result.insertId,
                    academy_name,
                    logo: logoName
                        ? `/images/uploads/academy/${logoName}`
                        : null,
                },
            },
            { status: 201 }
        );

    } catch (error) {
        return NextResponse.json(
            {
                success: false,
                message: "Failed to create academy",
                error: error.message,
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}
