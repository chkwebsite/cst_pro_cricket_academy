import {
  escapeHtml,
  htmlToPlainText,
  sanitizeEmailHtml,
  stripHeaderBreaks,
  textToSafeHtmlParagraphs,
} from "./sanitize";
import type {
  AcademyRegistrationTemplateData,
  ContactNotificationTemplateData,
  DynamicEmailValues,
  EmailTemplateDefinition,
  EmailTemplateId,
  PasswordResetTemplateData,
  PaymentConfirmationTemplateData,
  PlayerAdmissionTemplateData,
  RenderedEmail,
  StaffRegistrationTemplateData,
  SubscriptionExpiryTemplateData,
  SubscriptionRenewalTemplateData,
  TemplateOverrides,
  UserRegistrationTemplateData,
} from "./types";
import { EMAIL_TEMPLATE_IDS } from "./types";

const BRAND = {
  navy: "#071E26",
  teal: "#063D43",
  green: "#00A88F",
  red: "#E51E3A",
  cream: "#F7F6F2",
  white: "#FFFFFF",
  muted: "#5B6B70",
  border: "#E2E8E6",
};

function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in").replace(/\/+$/, "");
}

export function formatInr(amount: string | number | undefined, fallback = "₹0"): string {
  if (amount === undefined || amount === null || String(amount).trim() === "") {
    return fallback;
  }
  const str = String(amount).trim();
  if (str.startsWith("₹")) return str;
  const num = Number(str.replace(/,/g, ""));
  if (Number.isFinite(num)) {
    return `₹${num.toLocaleString("en-IN")}`;
  }
  return str;
}

export function renderKeyValueRows(rows: Array<[string, string | number | undefined | null]>): string {
  const validRows = rows.filter(
    ([, val]) => val !== undefined && val !== null && String(val).trim() !== ""
  );
  if (validRows.length === 0) return "";

  const cells = validRows
    .map(
      ([label, val], idx) => `
      <tr>
        <td style="padding:10px 14px;font-size:13px;font-weight:600;color:${BRAND.muted};border-bottom:${
          idx === validRows.length - 1 ? "0" : `1px solid ${BRAND.border}`
        };width:42%;vertical-align:top;">
          ${escapeHtml(label)}
        </td>
        <td style="padding:10px 14px;font-size:13.5px;font-weight:700;color:${BRAND.navy};border-bottom:${
          idx === validRows.length - 1 ? "0" : `1px solid ${BRAND.border}`
        };text-align:right;vertical-align:top;">
          ${escapeHtml(String(val))}
        </td>
      </tr>`
    )
    .join("");

  return `
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:18px 0;background:${BRAND.cream};border:1px solid ${BRAND.border};border-radius:12px;border-collapse:separate;">
      ${cells}
    </table>`;
}

function renderBadge(text: string, tone: "green" | "red" | "navy" = "green"): string {
  const palette =
    tone === "red"
      ? { bg: "#FDECEE", color: BRAND.red, border: "#F8C3CA" }
      : tone === "navy"
      ? { bg: "#E8EFF1", color: BRAND.navy, border: "#CBD8DC" }
      : { bg: "#E6F7F4", color: "#007A68", border: "#B7E7DE" };

  return `<span style="display:inline-block;padding:5px 12px;border-radius:999px;font-size:11.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;background:${palette.bg};color:${palette.color};border:1px solid ${palette.border};">${escapeHtml(
    text
  )}</span>`;
}

export function renderCtaButton(label: string, href: string, tone: "navy" | "green" | "red" = "green"): string {
  const bg = tone === "red" ? BRAND.red : tone === "navy" ? BRAND.navy : BRAND.green;
  const safeHref = href && /^https?:\/\//i.test(href) ? href : `${getSiteUrl()}${href.startsWith("/") ? href : "/"}`;
  return `
    <div style="margin:22px 0 8px;">
      <a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;border-radius:10px;background:${bg};color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;letter-spacing:0.01em;">
        ${escapeHtml(label)}
      </a>
    </div>`;
}

export function wrapWithBrandedLayout(options: {
  badgeText: string;
  badgeTone?: "green" | "red" | "navy";
  heading: string;
  subtitle?: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  const footerNote =
    options.footerNote ||
    "CST Pro Cricket Academy & Sports Management Portal • Automated Notification";
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(options.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:${BRAND.cream};font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:${BRAND.navy};">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:${BRAND.cream};padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="600" style="max-width:600px;width:100%;background-color:${BRAND.white};border:1px solid ${BRAND.border};border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(7,30,38,0.08);">
          <tr>
            <td style="padding:26px 28px;background:linear-gradient(135deg,${BRAND.navy} 0%,${BRAND.teal} 65%,${BRAND.green} 100%);color:${BRAND.white};">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#8DF0DF;margin-bottom:8px;">
                CST SPORTS ACADEMY MIS
              </div>
              <h1 style="margin:0;font-size:22px;line-height:1.25;font-weight:800;color:${BRAND.white};">
                ${escapeHtml(options.heading)}
              </h1>
              ${
                options.subtitle
                  ? `<p style="margin:8px 0 0;font-size:13.5px;line-height:1.5;color:rgba(255,255,255,0.85);">${escapeHtml(
                      options.subtitle
                    )}</p>`
                  : ""
              }
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <div style="margin-bottom:16px;">
                ${renderBadge(options.badgeText, options.badgeTone || "green")}
              </div>
              ${options.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:${BRAND.cream};border-top:1px solid ${BRAND.border};font-size:12px;line-height:1.55;color:${BRAND.muted};">
              <div>${escapeHtml(footerNote)}</div>
              <div style="margin-top:4px;">&copy; ${year} CST Sports. Please do not reply directly unless specified.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export const EMAIL_TEMPLATE_DEFINITIONS: EmailTemplateDefinition[] = [
  {
    id: "user_registration",
    label: "User Registration",
    description: "Welcome credential & portal access notification for newly registered users.",
    category: "Authentication",
    fields: ["name", "email", "appointmentNo", "roleName", "academyName", "branchName", "loginUrl"],
    sampleData: {
      name: "Aarav Sharma",
      email: "aarav.sharma@example.com",
      appointmentNo: "USR-2026-0142",
      roleName: "Academy User",
      academyName: "CST Pro Cricket Academy",
      branchName: "Main Campus",
      loginUrl: `${getSiteUrl()}/login`,
    },
  },
  {
    id: "staff_registration",
    label: "Staff Registration",
    description: "Onboarding welcome email for Coaches, Ground Staff, Accountants & Officials.",
    category: "Onboarding",
    fields: ["name", "staffRole", "appointmentNo", "employeeCode", "academyName", "branchName", "joiningDate", "loginUrl"],
    sampleData: {
      name: "Vikram Rathore",
      staffRole: "Head Batting Coach",
      appointmentNo: "STF-2026-0048",
      employeeCode: "EMP-048",
      academyName: "CST Pro Cricket Academy",
      branchName: "Gurugram Branch",
      joiningDate: "10 Dec 2026",
      loginUrl: `${getSiteUrl()}/login`,
    },
  },
  {
    id: "player_admission",
    label: "Player Admission",
    description: "Admission confirmation email with program, batch, admission no, and initial fee paid.",
    category: "Onboarding",
    fields: ["playerName", "guardianName", "admissionNo", "programName", "batchName", "academyName", "branchName", "feePaid", "portalUrl"],
    sampleData: {
      playerName: "Rohan Verma",
      guardianName: "Suresh Verma",
      admissionNo: "ADM-2026-9910",
      programName: "High Performance U-16",
      batchName: "Morning Net Squad A",
      academyName: "CST Pro Cricket Academy",
      branchName: "Main Campus",
      feePaid: 4500,
      portalUrl: `${getSiteUrl()}/next_panel/player-dashboard`,
    },
  },
  {
    id: "payment_confirmation",
    label: "Payment Confirmation",
    description: "Official payment receipt confirmation for program fees, match fees, or ground bookings.",
    category: "Billing",
    fields: ["recipientName", "playerName", "receiptNo", "paymentType", "amountPaid", "balanceDue", "paymentMode", "paymentDate", "academyName"],
    sampleData: {
      recipientName: "Suresh Verma",
      playerName: "Rohan Verma",
      receiptNo: "RCPT-2026-0831",
      paymentType: "Monthly Program Fee (Dec 2026)",
      amountPaid: 2500,
      balanceDue: 0,
      paymentMode: "UPI",
      paymentDate: "10 Dec 2026",
      academyName: "CST Pro Cricket Academy",
    },
  },
  {
    id: "password_reset",
    label: "Password Reset",
    description: "Security verification code (OTP) or reset instruction email.",
    category: "Authentication",
    fields: ["name", "otpCode", "expiresInMinutes", "identifier", "academyName", "resetUrl"],
    sampleData: {
      name: "Chandan Keshri",
      otpCode: "482910",
      expiresInMinutes: 10,
      identifier: "ACAD-2026-0001",
      academyName: "CST Pro Cricket Academy",
      resetUrl: `${getSiteUrl()}/login`,
    },
  },
  {
    id: "academy_registration",
    label: "Academy Registration",
    description: "Tenant onboarding confirmation when a new Academy signs up on CST Sports SaaS.",
    category: "Onboarding",
    fields: ["academyName", "academyCode", "adminName", "appointmentNo", "planName", "trialEndDate", "loginUrl"],
    sampleData: {
      academyName: "Elite Strikers Cricket Academy",
      academyCode: "ESCA-001",
      adminName: "Raju Bansal",
      appointmentNo: "ACAD-2026-0018",
      planName: "1-Month Free Trial",
      trialEndDate: "10 Jan 2027",
      loginUrl: `${getSiteUrl()}/login`,
    },
  },
  {
    id: "subscription_expiry",
    label: "Subscription Expiry",
    description: "Grace-period warning or expired subscription alert urging academy renewal.",
    category: "Billing",
    fields: ["academyName", "adminName", "planName", "expiryDate", "graceEndDate", "graceDaysRemaining", "isExpired", "renewUrl"],
    sampleData: {
      academyName: "SS Cricket Academy",
      adminName: "Rajneesh Sharma",
      planName: "Pro Academy Annual",
      expiryDate: "05 Dec 2026",
      graceEndDate: "12 Dec 2026",
      graceDaysRemaining: 2,
      isExpired: false,
      renewUrl: `${getSiteUrl()}/next_panel/academy-subscriptions`,
    },
  },
  {
    id: "subscription_renewal",
    label: "Subscription Renewal",
    description: "Confirmation receipt after academy plan renewal or upgrade.",
    category: "Billing",
    fields: ["academyName", "adminName", "planName", "billingCycle", "amountPaid", "invoiceNo", "transactionId", "validUntil", "portalUrl"],
    sampleData: {
      academyName: "SS Cricket Academy",
      adminName: "Rajneesh Sharma",
      planName: "Pro Academy Annual",
      billingCycle: "Yearly",
      amountPaid: 14999,
      invoiceNo: "INV-SUB-2026-1022",
      transactionId: "TXN-99284100",
      validUntil: "10 Dec 2027",
      portalUrl: `${getSiteUrl()}/next_panel/dashboard`,
    },
  },
  {
    id: "contact_notification",
    label: "Contact Form Notifications",
    description: "Inbound enquiry / trial request / contact message notification for academy teams.",
    category: "Communication",
    fields: ["senderName", "senderEmail", "senderPhone", "inquirySubject", "message", "academyName", "branchName", "submittedAt"],
    sampleData: {
      senderName: "Karan Mehta",
      senderEmail: "karan.mehta@example.com",
      senderPhone: "+91 98110 12345",
      inquirySubject: "U-14 Weekend Coaching Batch Inquiry",
      message: "Hello team, I would like to schedule a free assessment trial for my son this Saturday morning.",
      academyName: "CST Pro Cricket Academy",
      branchName: "Gurugram Branch",
      submittedAt: "10 Dec 2026, 02:30 PM IST",
    },
  },
];

export function isValidEmailTemplateId(value: unknown): value is EmailTemplateId {
  return EMAIL_TEMPLATE_IDS.includes(value as EmailTemplateId);
}

function renderSecurityNoPasswordNote(): string {
  return `<div style="margin:14px 0;padding:10px 14px;border-radius:8px;background:#E8EFF1;border:1px solid #CBD8DC;font-size:12.5px;color:${BRAND.navy};line-height:1.5;">
    <strong>Security Notice:</strong> For your privacy and protection, account passwords are never stored in plain text or included in any email notification.
  </div>`;
}

function renderInitialCredentialsBox(loginIdentifier?: string, defaultPassword?: string): string {
  const pwd = String(defaultPassword || "").trim();
  if (!pwd) return "";
  return `<div style="margin:18px 0;padding:14px 16px;border-radius:12px;background:#FFF7ED;border:1px solid #FED7AA;color:${BRAND.navy};">
    <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#C2410C;margin-bottom:8px;">
      Initial Portal Login Credentials
    </div>
    ${
      loginIdentifier
        ? `<div style="font-size:13.5px;margin-bottom:4px;"><strong>Login ID / Email:</strong> ${escapeHtml(loginIdentifier)}</div>`
        : ""
    }
    <div style="font-size:14px;margin-bottom:8px;"><strong>Initial Default Password:</strong> <code style="padding:2px 8px;border-radius:6px;background:#FFFFFF;border:1px solid #FDBA74;color:${BRAND.navy};font-weight:800;">${escapeHtml(pwd)}</code></div>
    <div style="font-size:12px;line-height:1.5;color:#7C2D12;">
      You can sign in immediately using these credentials. Please change your password after your first login from <strong>Account &rarr; Change Password</strong> for account security.
    </div>
  </div>`;
}

function renderUpdatedFieldsBox(updatedFields?: string[] | string, updatedAt?: string): string {
  const rawList = Array.isArray(updatedFields)
    ? updatedFields
    : typeof updatedFields === "string"
    ? updatedFields.split(",")
    : [];
  const cleanFields = rawList.map((f) => String(f || "").trim()).filter(Boolean);
  if (cleanFields.length === 0 && !updatedAt) return "";
  return `<div style="margin:14px 0;padding:12px 14px;border-left:4px solid ${BRAND.green};background:${BRAND.cream};border-radius:8px;font-size:13px;color:${BRAND.navy};line-height:1.6;">
    ${cleanFields.length > 0 ? `<div><strong>Updated Fields:</strong> ${escapeHtml(cleanFields.join(", "))}</div>` : ""}
    ${updatedAt ? `<div><strong>Updated At:</strong> ${escapeHtml(updatedAt)}</div>` : ""}
  </div>`;
}

function resolveDueLabel(balanceDue?: string | number): string | undefined {
  if (balanceDue === undefined || balanceDue === null || String(balanceDue).trim() === "") return undefined;
  const num = Number(balanceDue);
  if (Number.isFinite(num)) {
    return num <= 0 ? "Settled (₹0 Due)" : `${formatInr(num)} Due`;
  }
  return formatInr(balanceDue);
}

export function renderEmailTemplate(
  templateId: EmailTemplateId,
  rawData: DynamicEmailValues = {},
  overrides: TemplateOverrides = {}
): RenderedEmail {
  const data = rawData || {};
  const siteUrl = getSiteUrl();

  let defaultSubject = "CST Sports Notification";
  let badgeText = "Notification";
  let badgeTone: "green" | "red" | "navy" = "green";
  let heading = "CST Sports Update";
  let subtitle = "";
  let defaultBodyHtml = "";

  switch (templateId) {
    case "user_registration": {
      const d = data as UserRegistrationTemplateData;
      const name = d.name || "User";
      const academy = d.academyName || "CST Sports Academy";
      const isUpdate = Boolean(d.isUpdate);
      defaultSubject = isUpdate
        ? `Profile Updated — ${name} (${academy})`
        : `Welcome to ${academy} — Your Account is Ready`;
      badgeText = isUpdate ? "Profile Update Summary" : "User Registration";
      badgeTone = isUpdate ? "navy" : "green";
      heading = isUpdate ? `Profile Updated: ${name}` : `Welcome, ${name}!`;
      subtitle = isUpdate
        ? `Account profile changes confirmed • ${academy}`
        : `Your portal account at ${academy} has been created.`;
      defaultBodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.navy};">
          ${
            isUpdate
              ? `Hello <strong>${escapeHtml(name)}</strong>, your account profile at <strong>${escapeHtml(academy)}</strong> has been updated. Review your current profile summary below:`
              : `Hello <strong>${escapeHtml(name)}</strong>, your user account has been successfully registered. You can now sign in using your registered credentials.`
          }
        </p>
        ${isUpdate ? renderUpdatedFieldsBox(d.updatedFields, d.updatedAt) : ""}
        ${renderKeyValueRows([
          ["Full Name", name],
          ["Academy", academy],
          ["Branch", d.branchName],
          ["Assigned Role", d.roleName || "Portal User"],
          ["Appointment / ID", d.appointmentNo],
          ["Registered Email", d.email],
          ["Phone", d.phone],
          ["Account Status", d.statusLabel],
        ])}
        ${renderSecurityNoPasswordNote()}
        ${renderCtaButton("Sign In to Portal", d.loginUrl || `${siteUrl}/login`, "navy")}`;
      break;
    }

    case "staff_registration": {
      const d = data as StaffRegistrationTemplateData;
      const name = d.name || "Staff Member";
      const academy = d.academyName || "CST Sports Academy";
      const isUpdate = Boolean(d.isUpdate);
      defaultSubject = isUpdate
        ? `Staff Profile Updated — ${name} (${academy})`
        : `Staff Onboarding Confirmed — ${academy}`;
      badgeText = isUpdate ? "Staff Profile Update" : "Staff Registration";
      badgeTone = "navy";
      heading = isUpdate ? `Staff Profile Updated: ${name}` : `Welcome to the Team, ${name}!`;
      subtitle = `${d.staffRole || "Coaching & Operations Staff"} • ${academy}`;
      defaultBodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.navy};">
          ${
            isUpdate
              ? `Dear <strong>${escapeHtml(name)}</strong>, your staff profile details in CST Sports MIS have been updated. Review the updated summary below:`
              : `Dear <strong>${escapeHtml(name)}</strong>, your staff profile has been created in the CST Sports Management System. Review your onboarding details below:`
          }
        </p>
        ${isUpdate ? renderUpdatedFieldsBox(d.updatedFields, d.updatedAt) : ""}
        ${renderKeyValueRows([
          ["Full Name", name],
          ["Staff Role", d.staffRole || "Academy Staff"],
          ["Academy", academy],
          ["Branch", d.branchName],
          ["Appointment No", d.appointmentNo],
          ["Employee Code", d.employeeCode],
          ["Speciality", d.speciality],
          ["Qualification", d.qualification],
          ["Experience", d.experience !== undefined && d.experience !== null && String(d.experience) !== "" ? `${d.experience} yr(s)` : undefined],
          ["Registered Email", d.email],
          ["Phone", d.phone],
          ["Joining Date", d.joiningDate],
          ["Profile Status", d.statusLabel],
        ])}
        ${
          !isUpdate && d.defaultPassword
            ? renderInitialCredentialsBox(d.email || d.appointmentNo, d.defaultPassword)
            : renderSecurityNoPasswordNote()
        }
        ${renderCtaButton("Access Staff Workspace", d.loginUrl || `${siteUrl}/login`, "green")}`;
      break;
    }

    case "player_admission": {
      const d = data as PlayerAdmissionTemplateData;
      const playerName = d.playerName || "Player";
      const academy = d.academyName || "CST Sports Academy";
      const isUpdate = Boolean(d.isUpdate);
      defaultSubject = isUpdate
        ? `Player Profile Updated (${d.admissionNo || playerName}) — ${academy}`
        : `Player Admission Confirmed (${d.admissionNo || playerName}) — ${academy}`;
      badgeText = isUpdate ? "Player Profile Update" : "Player Admission";
      badgeTone = isUpdate ? "navy" : "green";
      heading = isUpdate ? `Player Profile Updated: ${playerName}` : `Admission Confirmed: ${playerName}`;
      subtitle = isUpdate ? `Official player profile update at ${academy}` : `Official enrollment summary at ${academy}`;
      defaultBodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.navy};">
          ${
            isUpdate
              ? `Dear <strong>${escapeHtml(d.guardianName || playerName)}</strong>, the official profile for <strong>${escapeHtml(playerName)}</strong> at ${escapeHtml(academy)} has been updated.`
              : `Dear <strong>${escapeHtml(d.guardianName || playerName)}</strong>, congratulations! <strong>${escapeHtml(playerName)}</strong> has been officially admitted to ${escapeHtml(academy)}.`
          }
        </p>
        ${isUpdate ? renderUpdatedFieldsBox(d.updatedFields, d.updatedAt) : ""}
        ${renderKeyValueRows([
          ["Player Name", playerName],
          ["Guardian Name", d.guardianName],
          ["Admission No", d.admissionNo],
          ["Academy", academy],
          ["Branch", d.branchName],
          ["Program", d.programName],
          ["Batch", d.batchName],
          ["Age Group", d.ageGroup],
          ["Gender", d.gender],
          ["Email", d.email],
          ["Phone", d.phone],
          ["Location", [d.city, d.state].filter(Boolean).join(", ") || undefined],
          ["Initial Fee Paid", !isUpdate && d.feePaid !== undefined ? formatInr(d.feePaid) : undefined],
          ["Admission Status", d.statusLabel],
        ])}
        ${
          !isUpdate && d.defaultPassword
            ? renderInitialCredentialsBox(d.email || d.admissionNo, d.defaultPassword)
            : renderSecurityNoPasswordNote()
        }
        ${renderCtaButton("Open Player Dashboard", d.portalUrl || `${siteUrl}/next_panel/player-dashboard`, "green")}`;
      break;
    }

    case "payment_confirmation": {
      const d = data as PaymentConfirmationTemplateData;
      const academy = d.academyName || "CST Sports Academy";
      const amount = formatInr(d.amountPaid);
      const category = d.paymentCategory || d.paymentType || "Payment Receipt";
      const dueStr = resolveDueLabel(d.balanceDue);
      const computedStatus =
        d.paymentStatus ||
        (d.balanceDue !== undefined && Number(d.balanceDue) > 0 ? "Partial" : "Paid");
      defaultSubject = `${category} Receipt ${d.receiptNo ? `(${d.receiptNo}) ` : ""}— ${amount} ${computedStatus}`;
      badgeText = `${category} • ${computedStatus}`;
      badgeTone = computedStatus.toLowerCase().includes("partial") ? "navy" : "green";
      heading = `Payment Receipt: ${amount}`;
      subtitle = `${d.paymentType || category} • ${academy}`;
      defaultBodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.navy};">
          Hello <strong>${escapeHtml(d.recipientName || d.payerName || d.playerName || "Member")}</strong>, thank you for your payment. Full payment receipt details are below:
        </p>
        ${renderKeyValueRows([
          ["Payment Category", category],
          ["Description / Type", d.paymentType || category],
          ["Payment Status", computedStatus],
          ["Receipt Number", d.receiptNo],
          ["Transaction / Ref ID", d.referenceNo],
          ["Payer / Player Name", d.payerName || d.playerName || d.recipientName],
          ["Academy", academy],
          ["Branch", d.branchName],
          ["Program", d.programName],
          ["Batch", d.batchName],
          ["Tournament", d.tournamentName],
          ["Match", d.matchName],
          ["Ground", d.groundName],
          ["Billing Period", d.billingPeriod],
          ["Amount Paid", amount],
          ["Payment Mode", d.paymentMode],
          ["Remaining Balance / Due", dueStr],
          ["Payment Date & Time", d.paymentDate],
        ])}`;
      break;
    }

    case "password_reset": {
      const d = data as PasswordResetTemplateData;
      const name = d.name || "User";
      const expires = d.expiresInMinutes || 10;
      const resetHref = d.resetUrl || `${siteUrl}/login?forgot=1`;
      defaultSubject = `Password Reset 6-Digit Verification Code — CST Sports`;
      badgeText = "Security Verification";
      badgeTone = "red";
      heading = `Reset Your Password`;
      subtitle = `${d.academyName || "CST Sports Portal"} • Valid for ${expires} minutes`;
      defaultBodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.navy};">
          Hello <strong>${escapeHtml(name)}</strong>, use the 6-digit verification code below on the Password Reset screen to verify your identity and set a new password. If you did not request this, you can safely ignore this email.
        </p>
        ${
          d.otpCode
            ? `<div style="margin:20px 0;padding:18px;border-radius:12px;background:${BRAND.cream};border:1px dashed ${BRAND.green};text-align:center;">
                <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.muted};margin-bottom:6px;">6-Digit Verification Code</div>
                <div style="font-size:30px;font-weight:800;letter-spacing:0.22em;color:${BRAND.navy};font-family:ui-monospace,Consolas,monospace;">${escapeHtml(
                  d.otpCode
                )}</div>
              </div>`
            : ""
        }
        ${renderKeyValueRows([
          ["Account Identifier", d.identifier],
          ["Expires In", `${expires} minutes`],
          ["Instructions", "Enter the 6-digit code manually on the Forgot Password screen."],
        ])}
        ${renderSecurityNoPasswordNote()}
        ${renderCtaButton("Open Password Reset Screen", resetHref, "navy")}`;
      break;
    }

    case "academy_registration": {
      const d = data as AcademyRegistrationTemplateData;
      const academy = d.academyName || "Your Cricket Academy";
      const isUpdate = Boolean(d.isUpdate);
      defaultSubject = isUpdate
        ? `Academy Profile Updated — ${academy} (${d.academyCode || "CST MIS"})`
        : `Academy Workspace Ready — ${academy} (${d.academyCode || "CST MIS"})`;
      badgeText = isUpdate ? "Academy Profile Update" : "Academy Registered";
      badgeTone = isUpdate ? "navy" : "green";
      heading = isUpdate ? `Academy Profile Updated: ${academy}` : `Welcome to CST Sports, ${academy}!`;
      subtitle = isUpdate
        ? `Academy profile summary & changes confirmed`
        : `Your Cloud Academy MIS workspace is now active`;
      defaultBodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.navy};">
          ${
            isUpdate
              ? `Dear <strong>${escapeHtml(d.adminName || d.contactPerson || "Academy Administrator")}</strong>, profile information for <strong>${escapeHtml(academy)}</strong> has been updated.`
              : `Dear <strong>${escapeHtml(d.adminName || d.contactPerson || "Academy Administrator")}</strong>, your academy has been provisioned with branches, fee matrix, attendance, and match tools.`
          }
        </p>
        ${isUpdate ? renderUpdatedFieldsBox(d.updatedFields, d.updatedAt) : ""}
        ${renderKeyValueRows([
          ["Academy Name", academy],
          ["Academy Code", d.academyCode],
          ["Contact Person", d.contactPerson || d.adminName],
          ["Registered Email", d.email],
          ["Phone", d.phone],
          ["Location", [d.city, d.state].filter(Boolean).join(", ") || undefined],
          ["Website", d.website],
          ["Admin Appointment No", d.appointmentNo],
          ["Active Plan", !isUpdate ? d.planName || "Academy Workspace" : undefined],
          ["Trial / Validity Ends", !isUpdate ? d.trialEndDate : undefined],
          ["Status", d.statusLabel],
        ])}
        ${renderSecurityNoPasswordNote()}
        ${renderCtaButton("Launch Academy Admin Panel", d.loginUrl || `${siteUrl}/login`, "green")}`;
      break;
    }

    case "subscription_expiry": {
      const d = data as SubscriptionExpiryTemplateData;
      const academy = d.academyName || "Academy";
      const isExpired = Boolean(d.isExpired);
      defaultSubject = isExpired
        ? `Action Required: Subscription Expired for ${academy}`
        : `Subscription Grace Period Notice (${d.graceDaysRemaining ?? 0}d left) — ${academy}`;
      badgeText = isExpired ? "Subscription Expired" : "Grace Period Active";
      badgeTone = "red";
      heading = isExpired
        ? `Subscription Expired: ${academy}`
        : `Subscription Expiring Soon: ${academy}`;
      subtitle = isExpired
        ? "Write operations are temporarily restricted until renewal."
        : `Grace period ends on ${d.graceEndDate || "soon"}. Renew now to prevent disruption.`;
      defaultBodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.navy};">
          Dear <strong>${escapeHtml(d.adminName || "Academy Administrator")}</strong>, this is an automated reminder regarding your CST Sports MIS subscription status.
        </p>
        ${renderKeyValueRows([
          ["Academy", academy],
          ["Plan Name", d.planName],
          ["Subscription End Date", d.expiryDate],
          ["Grace End Date", d.graceEndDate],
          ["Grace Days Remaining", d.graceDaysRemaining !== undefined ? `${d.graceDaysRemaining} day(s)` : undefined],
        ])}
        ${renderCtaButton("Renew Subscription Now", d.renewUrl || `${siteUrl}/next_panel/academy-subscriptions`, "red")}`;
      break;
    }

    case "subscription_renewal": {
      const d = data as SubscriptionRenewalTemplateData;
      const academy = d.academyName || "Academy";
      defaultSubject = `Subscription Renewed — ${academy} (${d.planName || "CST Plan"})`;
      badgeText = "Subscription Renewed";
      badgeTone = "green";
      heading = `Subscription Renewed Successfully`;
      subtitle = `${academy} • Full MIS access restored & extended`;
      defaultBodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.navy};">
          Dear <strong>${escapeHtml(d.adminName || "Academy Administrator")}</strong>, thank you! Your academy subscription has been renewed.
        </p>
        ${renderKeyValueRows([
          ["Academy", academy],
          ["Plan", d.planName],
          ["Billing Cycle", d.billingCycle],
          ["Amount Paid", d.amountPaid !== undefined ? formatInr(d.amountPaid) : undefined],
          ["Payment Mode", d.paymentMode],
          ["Payment Status", d.paymentStatus || "Success"],
          ["Payment Date & Time", d.paymentDate],
          ["Invoice Number", d.invoiceNo],
          ["Transaction ID", d.transactionId],
          ["Valid Until", d.validUntil],
        ])}
        ${renderCtaButton("Open Dashboard", d.portalUrl || `${siteUrl}/next_panel/dashboard`, "green")}`;
      break;
    }

    case "contact_notification": {
      const d = data as ContactNotificationTemplateData;
      defaultSubject = `New Contact Enquiry: ${d.inquirySubject || d.senderName || "Website Inquiry"}`;
      badgeText = "Contact Form Alert";
      badgeTone = "navy";
      heading = `New Inquiry Received`;
      subtitle = `${d.academyName || "CST Sports"}${d.branchName ? ` • ${d.branchName}` : ""}`;
      defaultBodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.navy};">
          A new contact or trial inquiry has been submitted. Contact details and message are summarized below:
        </p>
        ${renderKeyValueRows([
          ["Sender Name", d.senderName],
          ["Email", d.senderEmail],
          ["Phone", d.senderPhone],
          ["Subject", d.inquirySubject],
          ["Branch", d.branchName],
          ["Submitted At", d.submittedAt],
        ])}
        ${
          d.message
            ? `<div style="margin-top:16px;padding:14px 16px;border-left:4px solid ${BRAND.green};background:${BRAND.cream};border-radius:8px;font-size:14px;line-height:1.6;color:${BRAND.navy};">${escapeHtml(
                d.message
              ).replace(/\n/g, "<br />")}</div>`
            : ""
        }`;
      break;
    }
  }

  // Allow any module to pass custom headline / intro / body HTML / text / subject
  const customIntro = overrides.introText
    ? textToSafeHtmlParagraphs(overrides.introText)
    : "";
  const customBody = overrides.bodyHtml
    ? sanitizeEmailHtml(overrides.bodyHtml)
    : overrides.bodyText
    ? textToSafeHtmlParagraphs(overrides.bodyText)
    : "";

  const finalBodyHtml = customBody
    ? `${customIntro}${customBody}`
    : `${customIntro}${defaultBodyHtml}`;

  const wrappedHtml = sanitizeEmailHtml(
    wrapWithBrandedLayout({
      badgeText,
      badgeTone,
      heading: overrides.headline || heading,
      subtitle,
      bodyHtml: finalBodyHtml,
      footerNote: overrides.footerNote,
    })
  );

  const finalSubject = stripHeaderBreaks(overrides.subject || defaultSubject, 250);
  const finalText = overrides.bodyText?.trim()
    ? `${finalSubject}\n\n${overrides.bodyText.trim()}`
    : htmlToPlainText(wrappedHtml);

  return {
    templateId,
    subject: finalSubject,
    html: wrappedHtml,
    text: finalText,
  };
}
