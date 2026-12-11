import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import fs from "fs/promises";
import path from "path";
import pool from "@/app/components/lib/db";
import { saveUploadedFile } from "@/app/components/lib/upload-fs";
import { findDuplicateUserContact } from "@/app/components/lib/user-uniqueness";
import {
    formatDateToYMD,
    addMonths,
    addDays,
    generateInvoiceNumber,
    generateTransactionId,
    recordSubscriptionHistory,
} from "@/app/components/lib/subscription-service";
import { notifyAcademyRegistration } from "@/app/components/lib/email";

export const runtime = "nodejs";

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const ALLOWED_LOGO_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];

async function generateUniqueAppointmentNo(connection, academyId) {
    const year = new Date().getFullYear();
    const base = `ACAD-${year}-${String(academyId).padStart(4, "0")}`;

    const isTaken = async (candidate) => {
        const [userRows] = await connection.query(
            "SELECT id FROM cst_users WHERE appointment_no = ? LIMIT 1",
            [candidate]
        );
        if (userRows.length > 0) return true;

        const [staffRows] = await connection.query(
            "SELECT id FROM cst_staff WHERE appointment_no = ? LIMIT 1",
            [candidate]
        );
        return staffRows.length > 0;
    };

    if (!(await isTaken(base))) {
        return base;
    }

    for (let i = 0; i < 10; i++) {
        const suffix = Math.floor(100 + Math.random() * 900);
        const candidate = `${base}-${suffix}`;
        if (!(await isTaken(candidate))) {
            return candidate;
        }
    }

    return `${base}-${Date.now().toString().slice(-5)}`;
}

function splitContactName(contactPerson, fallbackFirst) {
    const parts = String(contactPerson || "").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
        return { firstName: fallbackFirst || "Academy", lastName: "Admin" };
    }
    return {
        firstName: parts[0],
        lastName: parts.slice(1).join(" ") || null,
    };
}

/**
 * POST /api/public/register-academy
 * Publicly registers a new Academy under an active Free Subscription Plan
 * and automatically provisions its Academy Admin user account + role + free subscription.
 */
export async function POST(request) {
    const connection = await pool.getConnection();
    let uploadedLogoPath = null;
    let transactionStarted = false;

    try {
        const contentType = request.headers.get("content-type") || "";
        let fields = {};
        let logoFile = null;

        if (contentType.includes("multipart/form-data")) {
            const formData = await request.formData();
            for (const [key, value] of formData.entries()) {
                if (key === "logo" && value && typeof value === "object" && "arrayBuffer" in value && value.size > 0) {
                    logoFile = value;
                } else if (typeof value === "string") {
                    fields[key] = value;
                }
            }
        } else {
            fields = await request.json().catch(() => ({}));
        }

        const academy_name = String(fields.academy_name || "").trim();
        const academy_code = String(fields.academy_code || "").trim();
        const contact_person = String(fields.contact_person || "").trim();
        const email = String(fields.email || "").trim();
        const phone = String(fields.phone || "").trim();
        const password = String(fields.password || "");
        const website = String(fields.website || "").trim();
        const address = String(fields.address || "").trim();
        const city = String(fields.city || "").trim();
        const state = String(fields.state || "").trim();
        const pin_code = String(fields.pin_code || "").trim();
        const gst_no = String(fields.gst_no || "").trim();
        const pan_no = String(fields.pan_no || "").trim();
        const plan_id = fields.plan_id ? Number(fields.plan_id) : null;

        const errors = {};

        if (!academy_name) errors.academy_name = "Academy name is required.";
        if (!academy_code) errors.academy_code = "Academy code is required.";
        if (!contact_person) errors.contact_person = "Contact person is required.";

        if (!email) {
            errors.email = "Email is required.";
        } else if (!EMAIL_REGEX.test(email)) {
            errors.email = "Please enter a valid email address.";
        }

        if (!phone) {
            errors.phone = "Phone number is required.";
        } else {
            const digits = phone.replace(/\D/g, "");
            if (digits.length < 10 || digits.length > 15) {
                errors.phone = "Please enter a valid phone number (at least 10 digits).";
            }
        }

        if (!password || password.length < 6) {
            errors.password = "Admin login password must be at least 6 characters.";
        }

        if (!address) errors.address = "Address is required.";
        if (!city) errors.city = "City is required.";
        if (!state) errors.state = "State is required.";

        if (pin_code && !/^\d{6}$/.test(pin_code)) {
            errors.pin_code = "Please enter a valid 6-digit pin code.";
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

        // Verify an active free plan (price = 0)
        let freePlan = null;
        if (plan_id) {
            const [planRows] = await connection.query(
                `SELECT * FROM cst_subscription_plans
                 WHERE id = ? AND status = 1 AND is_deleted = 0
                 LIMIT 1`,
                [plan_id]
            );
            if (planRows.length === 0) {
                return NextResponse.json(
                    { success: false, message: "Selected subscription plan is not available." },
                    { status: 400 }
                );
            }
            if (Number(planRows[0].price) !== 0) {
                return NextResponse.json(
                    { success: false, message: "Only the free trial plan can be self-registered directly." },
                    { status: 400 }
                );
            }
            freePlan = planRows[0];
        } else {
            const [freePlanRows] = await connection.query(
                `SELECT * FROM cst_subscription_plans
                 WHERE price = 0 AND status = 1 AND is_deleted = 0
                 ORDER BY id ASC
                 LIMIT 1`
            );
            if (freePlanRows.length === 0) {
                return NextResponse.json(
                    { success: false, message: "No active free subscription plan is currently configured." },
                    { status: 400 }
                );
            }
            freePlan = freePlanRows[0];
        }

        // Duplicate checks before saving files or starting transaction
        const [existingAcademy] = await connection.query(
            "SELECT id FROM cst_academy WHERE LOWER(academy_code) = LOWER(?) LIMIT 1",
            [academy_code]
        );
        if (existingAcademy.length > 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Academy code already exists.",
                    errors: { academy_code: "Academy code already exists." },
                },
                { status: 409 }
            );
        }

        const duplicateContact = await findDuplicateUserContact(connection, {
            email,
            phone,
        });
        if (duplicateContact) {
            return NextResponse.json(
                {
                    success: false,
                    message: duplicateContact.detail,
                    errors: duplicateContact.errors,
                },
                { status: 409 }
            );
        }

        // Handle optional logo upload
        let logoName = null;
        if (logoFile) {
            if (!ALLOWED_LOGO_TYPES.includes(logoFile.type)) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Only JPG, PNG, WEBP and GIF images are allowed",
                        errors: { logo: "Only JPG, PNG, WEBP and GIF images are allowed" },
                    },
                    { status: 400 }
                );
            }
            if (logoFile.size > 2 * 1024 * 1024) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Logo size must be less than 2MB",
                        errors: { logo: "Logo size must be less than 2MB" },
                    },
                    { status: 400 }
                );
            }

            const uploadDir = path.join(process.cwd(), "public", "images", "uploads", "academy");
            await fs.mkdir(uploadDir, { recursive: true });
            const extension = path.extname(logoFile.name || "") || ".png";
            logoName = `academy_${Date.now()}_${Math.random().toString(10).substring(2, 8)}${extension}`;
            uploadedLogoPath = path.join(uploadDir, logoName);

            const bytes = await logoFile.arrayBuffer();
            await saveUploadedFile({
                diskPath: uploadedLogoPath,
                publicUrl: `/images/uploads/academy/${logoName}`,
                buffer: Buffer.from(bytes),
                mimeType: logoFile.type,
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const { firstName, lastName } = splitContactName(contact_person, academy_name);

        await connection.beginTransaction();
        transactionStarted = true;

        // 1. Create Academy
        const [academyRes] = await connection.query(
            `INSERT INTO cst_academy (
                academy_name, academy_code, contact_person, logo,
                email, phone, website, address, city, state,
                pin_code, gst_no, pan_no, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [
                academy_name,
                academy_code,
                contact_person,
                logoName,
                email,
                phone,
                website || null,
                address,
                city,
                state,
                pin_code || null,
                gst_no || null,
                pan_no || null,
            ]
        );
        const academyId = academyRes.insertId;

        const todayStr = formatDateToYMD(new Date());
        const genderRaw = String(fields.gender || "").trim().toLowerCase();
        const staffGender = ["male", "female", "other"].includes(genderRaw) ? genderRaw : "other";
        const staffSpeciality = String(fields.speciality || "").trim() || "Academy Administration";
        const staffExperience =
            fields.experience !== undefined &&
            fields.experience !== null &&
            String(fields.experience).trim() !== "" &&
            !Number.isNaN(Number(fields.experience)) &&
            Number(fields.experience) >= 0
                ? Number(fields.experience)
                : 0;
        const staffDob = /^\d{4}-\d{2}-\d{2}$/.test(String(fields.dob || "").trim())
            ? String(fields.dob).trim()
            : "1990-01-01";
        const safeFirstName = firstName.slice(0, 100);
        const safeLastName = lastName ? lastName.slice(0, 100) : null;

        // 2. Provision Academy Admin Role & Permissions for the new Academy
        const [roleRes] = await connection.query(
            `INSERT INTO cst_roles (role_name, role_desc, academy_id, branch_id, status)
             VALUES (?, ?, ?, NULL, 1)`,
            [
                `Academy Admin(${academy_code})`,
                `Academy Administrator for ${academy_name}`,
                academyId,
            ]
        );
        const roleId = roleRes.insertId;

        const [permRows] = await connection.query(
            "SELECT id FROM cst_permissions WHERE permission_name = 'academy_admin' LIMIT 1"
        );
        if (permRows.length > 0) {
            await connection.query(
                "INSERT INTO cst_role_permissions (role_id, permission_id, created_at) VALUES (?, ?, NOW())",
                [roleId, permRows[0].id]
            );
        }

        // 3. Create Academy Admin Staff Record with unique Appointment No
        const appointmentNo = await generateUniqueAppointmentNo(connection, academyId);
        const [staffRes] = await connection.query(
            `INSERT INTO cst_staff (
                user_id, appointment_no, role_id, academy_id, branch_id,
                first_name, last_name, email, gender, speciality, experience,
                last_salary, current_salary, dob, date_of_joining, date_of_appointment,
                status, is_deleted
            ) VALUES (NULL, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 0.00, 0.00, ?, ?, ?, 1, 0)`,
            [
                appointmentNo,
                roleId,
                academyId,
                safeFirstName,
                safeLastName,
                email ? String(email).trim().toLowerCase() : null,
                staffGender,
                staffSpeciality.slice(0, 255),
                staffExperience,
                staffDob,
                todayStr,
                todayStr,
            ]
        );
        const staffId = staffRes.insertId;

        // 4. Create Academy Admin User Account using the same Appointment No
        const [userRes] = await connection.query(
            `INSERT INTO cst_users (
                appointment_no, academy_id, branch_id,
                first_name, last_name, email, phone,
                password, profile_image, user_type, status, is_deleted
            ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, NULL, 'Academy Admin', 1, 0)`,
            [
                appointmentNo,
                academyId,
                safeFirstName,
                safeLastName,
                email,
                phone,
                hashedPassword,
            ]
        );
        const adminUserId = userRes.insertId;

        // Link staff record to the newly created user & assign role
        await connection.query(
            "UPDATE cst_staff SET user_id = ? WHERE id = ?",
            [adminUserId, staffId]
        );

        await connection.query(
            "INSERT INTO cst_user_roles (user_id, role_id, created_at) VALUES (?, ?, NOW())",
            [adminUserId, roleId]
        );

        // 5. Activate the One Month Free Subscription for the new Academy
        const durationMonths = Number(freePlan.duration_months || 1);
        const graceDays = 5;
        const startDateStr = todayStr;
        const endDateStr = addMonths(startDateStr, durationMonths);
        const graceEndDateStr = addDays(endDateStr, graceDays);
        const invoiceNo = generateInvoiceNumber(academyId);
        const txnId = generateTransactionId();

        const [subRes] = await connection.query(
            `INSERT INTO cst_academy_subscriptions
             (academy_id, plan_id, subscription_start_date, subscription_end_date,
              grace_period_days, grace_end_date, subscription_status, payment_status,
              is_manual, remarks, created_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'active', 'success', 0, ?, ?, NOW(), NOW())`,
            [
                academyId,
                freePlan.id,
                startDateStr,
                endDateStr,
                graceDays,
                graceEndDateStr,
                `Activated via ${freePlan.plan_name} self-registration`,
                adminUserId,
            ]
        );
        const subscriptionId = subRes.insertId;

        // 5. Record ₹0 Payment & Audit History
        await connection.query(
            `INSERT INTO cst_subscription_payments
             (academy_id, subscription_id, transaction_id, invoice_number, amount,
              payment_mode, payment_date, payment_status, remarks, created_at, updated_at)
             VALUES (?, ?, ?, ?, 0.00, 'free_trial', NOW(), 'success', ?, NOW(), NOW())`,
            [
                academyId,
                subscriptionId,
                txnId,
                invoiceNo,
                `Free trial activation for ${freePlan.plan_name}`,
            ]
        );

        await recordSubscriptionHistory({
            connection,
            academyId,
            subscriptionId,
            eventType: "initial_assignment",
            planId: freePlan.id,
            previousValues: null,
            newValues: {
                plan_name: freePlan.plan_name,
                plan_code: freePlan.plan_code,
                start_date: startDateStr,
                end_date: endDateStr,
                grace_end_date: graceEndDateStr,
                amount: 0,
                invoice_number: invoiceNo,
                admin_email: email,
                admin_appointment_no: appointmentNo,
                admin_staff_id: staffId,
            },
            changedBy: adminUserId,
            remarks: `Self-registered academy "${academy_name}" with ${freePlan.plan_name} and Academy Admin account (${email})`,
        });

        await connection.commit();
        transactionStarted = false;

        const emailNotification = await notifyAcademyRegistration({
            email,
            academyId,
            academyName: academy_name,
            academyCode: academy_code,
            adminName: [safeFirstName, safeLastName].filter(Boolean).join(" ").trim() || contact_person,
            appointmentNo: appointmentNo,
            planName: freePlan.plan_name,
            trialEndDate: endDateStr,
            adminUserId,
        });

        return NextResponse.json(
            {
                success: true,
                message: "Academy and Academy Admin account created successfully!",
                email_notification: emailNotification,
                data: {
                    academy: {
                        id: academyId,
                        academy_name,
                        academy_code,
                        contact_person,
                        email,
                        phone,
                        city,
                        state,
                        logo: logoName ? `/images/uploads/academy/${logoName}` : null,
                    },
                    admin: {
                        id: adminUserId,
                        staff_id: staffId,
                        role_id: roleId,
                        appointment_no: appointmentNo,
                        first_name: safeFirstName,
                        last_name: safeLastName,
                        name: [safeFirstName, safeLastName].filter(Boolean).join(" "),
                        email,
                        phone,
                        user_type: "Academy Admin",
                    },
                    staff: {
                        id: staffId,
                        user_id: adminUserId,
                        appointment_no: appointmentNo,
                        role_id: roleId,
                        academy_id: academyId,
                        branch_id: null,
                        first_name: safeFirstName,
                        last_name: safeLastName,
                        speciality: staffSpeciality.slice(0, 255),
                        date_of_joining: todayStr,
                        date_of_appointment: todayStr,
                    },
                    subscription: {
                        id: subscriptionId,
                        plan_id: freePlan.id,
                        plan_name: freePlan.plan_name,
                        duration_months: durationMonths,
                        price: 0,
                        start_date: startDateStr,
                        end_date: endDateStr,
                        grace_end_date: graceEndDateStr,
                        invoice_number: invoiceNo,
                    },
                },
            },
            { status: 201 }
        );
    } catch (error) {
        if (transactionStarted) {
            try {
                await connection.rollback();
            } catch (_) {}
        }
        if (uploadedLogoPath) {
            await fs.unlink(uploadedLogoPath).catch(() => {});
        }
        console.error("POST /api/public/register-academy error:", error);
        return NextResponse.json(
            {
                success: false,
                message: error.message || "Failed to register academy",
            },
            { status: 500 }
        );
    } finally {
        connection.release();
    }
}
