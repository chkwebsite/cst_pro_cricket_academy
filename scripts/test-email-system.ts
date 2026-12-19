import test from "node:test";
import assert from "node:assert/strict";
import type { Transporter } from "nodemailer";
import jwt from "jsonwebtoken";
import pool from "../src/app/components/lib/db";
import { getJwtSecret } from "../src/app/components/lib/jwt-config";
import { POST as sendRoutePOST } from "../src/app/api/email/send/route";
import { GET as previewRouteGET, POST as previewRoutePOST } from "../src/app/api/email/preview/route";
import { GET as logsRouteGET } from "../src/app/api/email/logs/route";
import { POST as forgotRequestCodePOST } from "../src/app/api/auth/forgot-password/request-code/route";

import {
  EMAIL_TEMPLATE_IDS,
  EMAIL_TEMPLATE_DEFINITIONS,
  checkEmailRateLimit,
  getSafeSmtpStatus,
  htmlToPlainText,
  interpolateDynamicContent,
  isValidEmailAddress,
  isValidEmailTemplateId,
  notifyAcademyRegistration,
  notifyFeeStatusPayment,
  notifyGroundBooking,
  notifyGroundBookingRequest,
  notifyGroundPayment,
  notifyIndividualTraining,
  notifyMatchPlayerSelection,
  notifyMonthlyFeePayment,
  notifyOrderPayment,
  notifyPlayerAdmission,
  notifyStaffRegistration,
  notifyStudentEnquiry,
  notifySubscriptionExpiry,
  notifySubscriptionRenewal,
  notifyUserRegistration,
  parseRecipientList,
  renderEmailTemplate,
  resetEmailRateLimits,
  sanitizeEmailHtml,
  sendEmail,
  sendTemplatedEmail,
  setEmailLogDbForTesting,
  setEmailTransporterForTesting,
  stripHeaderBreaks,
  validateRecipientsBundle,
  verifySmtpConnection,
  computeUpdatedFieldLabels,
  notifyPasswordResetCompleted,
  notifySubscriptionPayment,
  notifyTournamentNotification,
} from "../src/app/components/lib/email/index";
import type { EmailLogDbAdapter } from "../src/app/components/lib/email/logger";

interface MockLogRow {
  id: number;
  academy_id: number | null;
  user_id: number | null;
  recipient: string;
  cc_recipients: string | null;
  bcc_recipients: string | null;
  subject: string;
  email_type: string;
  status: string;
  message_id: string | null;
  error_details: string | null;
}

function createMockLogDb(): { adapter: EmailLogDbAdapter; rows: MockLogRow[] } {
  const rows: MockLogRow[] = [];
  let seq = 1;

  const adapter: EmailLogDbAdapter = {
    async query<T = unknown>(sql: string, params: unknown[] = []): Promise<[T, unknown]> {
      const normalized = sql.replace(/\s+/g, " ").trim().toUpperCase();

      if (normalized.startsWith("INSERT INTO CST_EMAIL_LOGS")) {
        const id = seq++;
        rows.push({
          id,
          academy_id: (params[0] as number | null) ?? null,
          user_id: (params[1] as number | null) ?? null,
          recipient: String(params[2] ?? ""),
          cc_recipients: (params[3] as string | null) ?? null,
          bcc_recipients: (params[4] as string | null) ?? null,
          subject: String(params[5] ?? ""),
          email_type: String(params[6] ?? ""),
          status: "pending",
          message_id: null,
          error_details: null,
        });
        return [{ insertId: id } as unknown as T, []];
      }

      if (normalized.startsWith("UPDATE CST_EMAIL_LOGS SET STATUS = 'SENT'")) {
        const messageId = (params[0] as string | null) ?? null;
        const id = Number(params[1]);
        const target = rows.find((r) => r.id === id);
        if (target) {
          target.status = "sent";
          target.message_id = messageId;
          target.error_details = null;
        }
        return [{ affectedRows: target ? 1 : 0 } as unknown as T, []];
      }

      if (normalized.startsWith("UPDATE CST_EMAIL_LOGS SET STATUS = 'FAILED'")) {
        const errDetails = String(params[0] ?? "");
        const id = Number(params[1]);
        const target = rows.find((r) => r.id === id);
        if (target) {
          target.status = "failed";
          target.error_details = errDetails;
        }
        return [{ affectedRows: target ? 1 : 0 } as unknown as T, []];
      }

      if (normalized.startsWith("SELECT COUNT(*) AS TOTAL FROM CST_EMAIL_LOGS")) {
        return [[{ total: rows.length }] as unknown as T, []];
      }

      if (normalized.startsWith("SELECT L.*,")) {
        return [[...rows].reverse() as unknown as T, []];
      }

      return [[] as unknown as T, []];
    },
  };

  return { adapter, rows };
}

test.beforeEach(() => {
  resetEmailRateLimits();
  setEmailTransporterForTesting(null);
  setEmailLogDbForTesting(null);
});

test("POSITIVE: parseRecipientList & validateRecipientsBundle handle single, multiple, comma/semicolon lists & deduplication", () => {
  const parsed = parseRecipientList([
    "Coach One <coach1@cstsports.in>",
    "coach2@cstsports.in; COACH1@CSTSPORTS.IN",
    "player@cstsports.in, admin@cstsports.in",
  ]);
  assert.deepEqual(parsed.invalid, []);
  assert.deepEqual(parsed.valid, [
    "coach1@cstsports.in",
    "coach2@cstsports.in",
    "player@cstsports.in",
    "admin@cstsports.in",
  ]);

  const bundle = validateRecipientsBundle({
    to: ["a@cstsports.in", "b@cstsports.in"],
    cc: "c@cstsports.in, d@cstsports.in",
    bcc: "e@cstsports.in",
  });
  assert.equal(bundle.ok, true);
  assert.equal(bundle.to.length, 2);
  assert.equal(bundle.cc.length, 2);
  assert.equal(bundle.bcc.length, 1);
});

test("POSITIVE: sanitizeEmailHtml removes XSS scripts/handlers while keeping safe email formatting", () => {
  const dirty = `
    <div style="color:#071E26">Hello <strong>Player</strong></div>
    <script>alert('xss')</script>
    <img src="x" onerror="fetch('https://evil.test')" />
    <iframe src="https://evil.test"></iframe>
    <a href="javascript:alert(1)">Bad Link</a>
    <a href="https://cstsports.in/login">Safe Link</a>
  `;
  const clean = sanitizeEmailHtml(dirty);
  assert.equal(/<script/i.test(clean), false);
  assert.equal(/<iframe/i.test(clean), false);
  assert.equal(/onerror=/i.test(clean), false);
  assert.equal(/javascript:/i.test(clean), false);
  assert.equal(clean.includes("<strong>Player</strong>"), true);
  assert.equal(clean.includes('href="https://cstsports.in/login"'), true);
});

test("POSITIVE: interpolateDynamicContent & htmlToPlainText render safe dynamic content", () => {
  const renderedHtml = interpolateDynamicContent(
    "<p>Hi {{name}}, amount ₹{{amount}}</p>",
    { name: "Rohan <Admin>", amount: 2500 },
    { escapeValuesAsHtml: true }
  );
  assert.equal(renderedHtml.includes("Rohan &lt;Admin&gt;"), true);

  const plain = htmlToPlainText(renderedHtml);
  assert.equal(plain, "Hi Rohan <Admin>, amount ₹2500");

  const safeSubject = stripHeaderBreaks("Hello\r\nBcc: evil@test.com", 250);
  assert.equal(safeSubject.includes("\r"), false);
  assert.equal(safeSubject.includes("\n"), false);
});

test("POSITIVE: All 9 centralized email templates render branded HTML, text, subject & support module overrides", () => {
  assert.equal(EMAIL_TEMPLATE_IDS.length, 9);
  assert.equal(EMAIL_TEMPLATE_DEFINITIONS.length, 9);

  for (const def of EMAIL_TEMPLATE_DEFINITIONS) {
    assert.equal(isValidEmailTemplateId(def.id), true);
    const rendered = renderEmailTemplate(def.id, {
      ...def.sampleData,
      name: "Test <script>alert(1)</script> User",
    });
    assert.ok(rendered.subject.length > 5, `Expected subject for ${def.id}`);
    assert.ok(rendered.html.includes("CST SPORTS ACADEMY MIS"), `Expected layout for ${def.id}`);
    assert.equal(/<script/i.test(rendered.html), false, `Expected escaped script for ${def.id}`);
    assert.ok(rendered.text.length > 20, `Expected plain text for ${def.id}`);
  }

  const overridden = renderEmailTemplate(
    "payment_confirmation",
    { amountPaid: 5000 },
    {
      subject: "Custom Module Subject Line",
      bodyHtml: "<p>Custom module body content</p>",
    }
  );
  assert.equal(overridden.subject, "Custom Module Subject Line");
  assert.equal(overridden.html.includes("Custom module body content"), true);
});

test("POSITIVE: sendEmail & sendTemplatedEmail deliver To/CC/BCC/multiple recipients & persist sent log", async () => {
  const { adapter, rows } = createMockLogDb();
  setEmailLogDbForTesting(adapter);

  const sentPayloads: Array<Record<string, unknown>> = [];
  const mockTransport = {
    async verify() {
      return true;
    },
    async sendMail(mailOptions: Record<string, unknown>) {
      sentPayloads.push(mailOptions);
      return {
        messageId: "<msg-123@gmail.com>",
        accepted: ["a@cstsports.in", "b@cstsports.in"],
        rejected: [],
      };
    },
  } as unknown as Transporter;
  setEmailTransporterForTesting(mockTransport);

  const verifyResult = await verifySmtpConnection();
  assert.equal(verifyResult.ok, true);

  const customRes = await sendEmail({
    to: ["a@cstsports.in", "b@cstsports.in"],
    cc: "coach@cstsports.in",
    bcc: "audit@cstsports.in",
    replyTo: "support@cstsports.in",
    subject: "Schedule Alert for {{batch}}",
    html: "<p>Hello <strong>{{name}}</strong>, report at {{time}}.</p>",
    dynamicData: { batch: "Morning U-16", name: "Aarav", time: "06:30 AM" },
    emailType: "custom_schedule",
    academyId: 3,
    userId: 9,
  });

  assert.equal(customRes.success, true);
  assert.equal(customRes.messageId, "<msg-123@gmail.com>");
  assert.equal(customRes.logId, 1);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].to, "a@cstsports.in, b@cstsports.in");
  assert.equal(sentPayloads[0].cc, "coach@cstsports.in");
  assert.equal(sentPayloads[0].bcc, "audit@cstsports.in");
  assert.equal(sentPayloads[0].subject, "Schedule Alert for Morning U-16");
  assert.equal(String(sentPayloads[0].html).includes("Morning") || String(sentPayloads[0].html).includes("06:30 AM"), true);
  assert.equal(rows[0].status, "sent");
  assert.equal(rows[0].academy_id, 3);
  assert.equal(rows[0].user_id, 9);

  const tplRes = await sendTemplatedEmail({
    templateId: "player_admission",
    to: "parent@cstsports.in",
    academyId: 3,
    userId: 9,
    data: {
      playerName: "Rohan",
      admissionNo: "ADM-2026-01",
      programName: "Cricket Foundation",
      feePaid: 3000,
    },
  });
  assert.equal(tplRes.success, true);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].email_type, "player_admission");
  assert.equal(rows[1].status, "sent");
});

test("POSITIVE: getSafeSmtpStatus masks email and never returns password", () => {
  const prevPass = process.env.SMTP_PASSWORD;
  const prevUser = process.env.SMTP_USER;
  const prevFrom = process.env.EMAIL_FROM_ADDRESS;
  try {
    process.env.SMTP_USER = "academy.mailer@gmail.com";
    process.env.SMTP_PASSWORD = "super-secret-app-password";
    process.env.EMAIL_FROM_ADDRESS = "academy.mailer@gmail.com";

    const status = getSafeSmtpStatus();
    assert.equal(status.configured, true);
    assert.equal(status.fromAddressMasked, "ac***@gmail.com");
    assert.equal(JSON.stringify(status).includes("super-secret-app-password"), false);
  } finally {
    process.env.SMTP_PASSWORD = prevPass;
    process.env.SMTP_USER = prevUser;
    process.env.EMAIL_FROM_ADDRESS = prevFrom;
  }
});

test("NEGATIVE: rejects invalid recipients, CRLF attacks, empty content & invalid template IDs", async () => {
  assert.equal(isValidEmailAddress("bad-email"), false);
  assert.equal(isValidEmailAddress("bad\nemail@cstsports.in"), false);

  const invalidRecipientRes = await sendEmail({
    to: "not-an-email",
    subject: "Test",
    text: "Hello",
    skipLog: true,
  });
  assert.equal(invalidRecipientRes.success, false);
  assert.match(invalidRecipientRes.error || "", /invalid recipient/i);

  const missingBodyRes = await sendEmail({
    to: "valid@cstsports.in",
    subject: "No Body",
    skipLog: true,
  });
  assert.equal(missingBodyRes.success, false);
  assert.match(missingBodyRes.error || "", /body is required/i);

  const invalidTemplateRes = await sendTemplatedEmail({
    templateId: "unknown_template" as never,
    to: "valid@cstsports.in",
    skipLog: true,
  });
  assert.equal(invalidTemplateRes.success, false);
  assert.match(invalidTemplateRes.error || "", /unsupported email template/i);
});

test("NEGATIVE: missing SMTP config & transport failure record failed log and redact secrets", async () => {
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASSWORD;
  const prevFrom = process.env.EMAIL_FROM_ADDRESS;
  const prevGmailUser = process.env.GMAIL_USER;
  const prevGmailPass = process.env.GMAIL_APP_PASSWORD;

  const { adapter, rows } = createMockLogDb();
  setEmailLogDbForTesting(adapter);

  try {
    // 1. Missing SMTP env config
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASSWORD;
    delete process.env.EMAIL_FROM_ADDRESS;
    delete process.env.GMAIL_USER;
    delete process.env.GMAIL_APP_PASSWORD;

    const missingCfgRes = await sendEmail({
      to: "user@cstsports.in",
      subject: "Will Fail Config",
      text: "Hello",
    });
    assert.equal(missingCfgRes.success, false);
    assert.match(missingCfgRes.error || "", /not configured/i);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "failed");

    // 2. Transport failure scrubs SMTP password from logged error details
    process.env.SMTP_USER = "mailer@gmail.com";
    process.env.SMTP_PASSWORD = "my-top-secret-password-999";
    process.env.EMAIL_FROM_ADDRESS = "mailer@gmail.com";

    const failingTransport = {
      async sendMail() {
        throw new Error("Auth error with my-top-secret-password-999 on smtp.gmail.com");
      },
    } as unknown as Transporter;
    setEmailTransporterForTesting(failingTransport);

    const failedSendRes = await sendEmail({
      to: "user@cstsports.in",
      subject: "Transport Fail Test",
      text: "Hello",
    });
    assert.equal(failedSendRes.success, false);
    assert.equal(failedSendRes.error?.includes("my-top-secret-password-999"), false);
    assert.equal(failedSendRes.error?.includes("[REDACTED]"), true);
    assert.equal(rows[1].status, "failed");
    assert.equal(rows[1].error_details?.includes("my-top-secret-password-999"), false);
    assert.equal(rows[1].error_details?.includes("[REDACTED]"), true);
  } finally {
    process.env.SMTP_USER = prevUser;
    process.env.SMTP_PASSWORD = prevPass;
    process.env.EMAIL_FROM_ADDRESS = prevFrom;
    process.env.GMAIL_USER = prevGmailUser;
    process.env.GMAIL_APP_PASSWORD = prevGmailPass;
  }
});

test("NEGATIVE: sliding-window rate limiter blocks excess requests cleanly", () => {
  const key = "email:test:rate";
  const t0 = 1_700_000_000_000;
  for (let i = 0; i < 3; i++) {
    const ok = checkEmailRateLimit({ key, maxRequests: 3, windowMs: 60_000, now: t0 + i * 10 });
    assert.equal(ok.allowed, true);
  }
  const blocked = checkEmailRateLimit({ key, maxRequests: 3, windowMs: 60_000, now: t0 + 100 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds > 0);

  // Allowed again once window expires
  const afterWindow = checkEmailRateLimit({ key, maxRequests: 3, windowMs: 60_000, now: t0 + 61_000 });
  assert.equal(afterWindow.allowed, true);
});

test("NEGATIVE & POSITIVE (HTTP API Routes): auth (401), RBAC (403), validation (400), rate limit (429), preview (200), send (200) & tenant logs", async () => {
  // 1. Unauthenticated requests -> 401
  const unauthSendRes = await sendRoutePOST(
    new Request("http://localhost/api/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "a@cstsports.in", subject: "Hi", text: "Hi" }),
    })
  );
  assert.equal(unauthSendRes.status, 401);

  const unauthPreviewRes = await previewRouteGET(new Request("http://localhost/api/email/preview"));
  assert.equal(unauthPreviewRes.status, 401);

  const unauthLogsRes = await logsRouteGET(new Request("http://localhost/api/email/logs"));
  assert.equal(unauthLogsRes.status, 401);

  // Stub pool.query cleanly so RBAC/Tenant/Send/Preview API handlers execute without touching live DB
  const origQuery = pool.query.bind(pool);
  const mockDb = createMockLogDb();
  setEmailLogDbForTesting(mockDb.adapter);

  let activeMockUser = {
    id: 77,
    appointment_no: "PLY-2026-077",
    academy_id: 5,
    branch_id: 12,
    first_name: "Player",
    last_name: "One",
    email: "player@cstsports.in",
    phone: "9999999999",
    user_type: "Player",
    status: 1,
    is_deleted: 0,
    academy_name: "Test Academy",
    academy_code: "TA-1",
    academy_logo: null,
    branch_name: "Main Branch",
  };

  let mockSubActive = true;

  (pool as unknown as { query: typeof pool.query }).query = (async (sql: string) => {
    const s = String(sql).toUpperCase();
    if (s.includes("FROM CST_USERS U")) {
      return [[activeMockUser], []];
    }
    if (s.includes("FROM CST_USER_BRANCHES")) {
      return [[{ branch_id: activeMockUser.branch_id }], []];
    }
    if (s.includes("FROM CST_ACADEMY_SUBSCRIPTIONS S")) {
      if (!mockSubActive) return [[], []];
      return [
        [
          {
            id: 11,
            academy_id: 5,
            plan_id: 2,
            plan_name: "Pro Plan",
            plan_code: "PRO",
            duration_months: 12,
            price: 9999,
            subscription_start_date: "2026-01-01",
            subscription_end_date: "2099-12-31",
            grace_period_days: 5,
            subscription_status: "active",
            payment_status: "success",
            is_manual: 0,
          },
        ],
        [],
      ];
    }
    if (s.includes("FROM CST_ACADEMY")) {
      return [[{ id: 5, academy_name: "Test Academy", academy_code: "TA-1", status: 1, is_deleted: 0 }], []];
    }
    return [[], []];
  }) as unknown as typeof pool.query;

  const prevPass = process.env.SMTP_PASSWORD;
  const prevUser = process.env.SMTP_USER;
  const prevFrom = process.env.EMAIL_FROM_ADDRESS;

  try {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "test_suite_ephemeral_jwt_secret";
    const secret = getJwtSecret();
    const token = jwt.sign({ id: 77 }, secret, { expiresIn: "1h" });

    // 2. Player role -> 403 Forbidden across all email endpoints
    const playerRes = await sendRoutePOST(
      new Request("http://localhost/api/email/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ to: "a@cstsports.in", subject: "Hi", text: "Hi" }),
      })
    );
    assert.equal(playerRes.status, 403);

    // 3. Switch mock user to Academy Admin (academy_id = 5)
    activeMockUser = {
      ...activeMockUser,
      id: 22,
      user_type: "Academy Admin",
      first_name: "Admin",
    };
    const adminToken = jwt.sign({ id: 22 }, secret, { expiresIn: "1h" });

    // 4. Cross-academy send attempt -> 403 Forbidden
    const crossTenantRes = await sendRoutePOST(
      new Request("http://localhost/api/email/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: "user@cstsports.in",
          academyId: 99,
          subject: "Unauthorized Tenant",
          text: "Hello",
        }),
      })
    );
    assert.equal(crossTenantRes.status, 403);

    // 5. Preview GET (templates + masked SMTP status, zero credentials) & Preview POST
    process.env.SMTP_USER = "academy@gmail.com";
    process.env.SMTP_PASSWORD = "app-password-secret-xyz";
    process.env.EMAIL_FROM_ADDRESS = "academy@gmail.com";

    const getPreviewRes = await previewRouteGET(
      new Request("http://localhost/api/email/preview", {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    assert.equal(getPreviewRes.status, 200);
    const getPreviewJson = await getPreviewRes.json();
    assert.equal(getPreviewJson.data.templates.length, 9);
    assert.equal(JSON.stringify(getPreviewJson).includes("app-password-secret-xyz"), false);

    const postPreviewRes = await previewRoutePOST(
      new Request("http://localhost/api/email/preview", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          templateId: "subscription_renewal",
          data: { academyName: "Elite Strikers", planName: "Pro", amountPaid: 9999 },
        }),
      })
    );
    assert.equal(postPreviewRes.status, 200);
    const postPreviewJson = await postPreviewRes.json();
    assert.equal(postPreviewJson.data.html.includes("Elite Strikers"), true);

    // 6. Send email API -> 200 OK + mocked SMTP transport + logs retrieval
    const mockTransport = {
      async sendMail() {
        return { messageId: "<api-msg@gmail.com>", accepted: ["player@cstsports.in"], rejected: [] };
      },
    } as unknown as Transporter;
    setEmailTransporterForTesting(mockTransport);

    const sendOkRes = await sendRoutePOST(
      new Request("http://localhost/api/email/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: "player@cstsports.in",
          templateId: "contact_notification",
          data: { senderName: "Karan", message: "Trial request" },
        }),
      })
    );
    assert.equal(sendOkRes.status, 200);
    const sendOkJson = await sendOkRes.json();
    assert.equal(sendOkJson.success, true);
    assert.equal(sendOkJson.data.messageId, "<api-msg@gmail.com>");

    const logsRes = await logsRouteGET(
      new Request("http://localhost/api/email/logs?status=sent", {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    assert.equal(logsRes.status, 200);
    const logsJson = await logsRes.json();
    assert.equal(logsJson.data.length, 1);
    assert.equal(logsJson.data[0].academy_id, 5);

    // 7. Invalid recipient on API send -> 400 Bad Request
    const badReqRes = await sendRoutePOST(
      new Request("http://localhost/api/email/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: "bad-email-format",
          subject: "Hello",
          text: "World",
        }),
      })
    );
    assert.equal(badReqRes.status, 400);

    // 8. Read-only / missing subscription -> 403 Forbidden
    mockSubActive = false;
    const readOnlyRes = await sendRoutePOST(
      new Request("http://localhost/api/email/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: "player@cstsports.in",
          subject: "Hello",
          text: "World",
        }),
      })
    );
    assert.equal(readOnlyRes.status, 403);
  } finally {
    (pool as unknown as { query: typeof pool.query }).query = origQuery;
    process.env.SMTP_PASSWORD = prevPass;
    process.env.SMTP_USER = prevUser;
    process.env.EMAIL_FROM_ADDRESS = prevFrom;
  }
});

test("Domain email triggers: monthly fee receipts, domain notifications & forgot-password OTP leak guard", async () => {
  const { adapter, rows: logRows } = createMockLogDb();
  setEmailLogDbForTesting(adapter);

  const sentPackets: Array<{ to?: string; cc?: string; subject?: string; html?: string; text?: string }> = [];
  let failNextSend = false;

  const mockTransport = {
    async sendMail(mail: { to?: string; cc?: string; subject?: string; html?: string; text?: string }) {
      if (failNextSend) {
        throw new Error("Simulated SMTP connection refused on localhost");
      }
      sentPackets.push(mail);
      return {
        messageId: `<domain-${sentPackets.length}@cstsports.local>`,
        accepted: [mail.to || ""],
        rejected: [],
      };
    },
  } as unknown as Transporter;
  setEmailTransporterForTesting(mockTransport);

  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASSWORD;
  const prevFrom = process.env.EMAIL_FROM_ADDRESS;
  process.env.SMTP_USER = "sender@cstsports.in";
  process.env.SMTP_PASSWORD = "test-app-password";
  process.env.EMAIL_FROM_ADDRESS = "sender@cstsports.in";

  let scenario = "fee_valid";
  const mockQueryImpl = async (sql: string) => {
    const norm = sql.replace(/\s+/g, " ").trim();
    const upper = norm.toUpperCase();

    if (upper.includes("FROM CST_PLAYER_PROGRAM_FEES F")) {
      if (scenario === "fee_missing_email") {
        return [[{
          fee_id: 22,
          academy_id: 1,
          branch_id: 2,
          total_amount: 3000,
          paid_amount: 3000,
          due_amount: 0,
          fee_month_name: "December 2026",
          admission_player_id: 11,
          player_user_id: 101,
          admission_no: "ADM-2026-002",
          player_name: "Arjun Patel",
          father_name: "Ramesh Patel",
          admission_email: "",
          user_email: null,
          program_name: "Weekend Batch",
          academy_name: "CST Pro Cricket Academy",
          branch_name: "Main Campus",
        }], []];
      }
      return [[{
        fee_id: 21,
        academy_id: 1,
        branch_id: 2,
        total_amount: 3500,
        paid_amount: 2000,
        due_amount: 1500,
        fee_month_name: "December 2026",
        admission_player_id: 10,
        player_user_id: 100,
        admission_no: "ADM-2026-001",
        player_name: "Pranjal Gill",
        father_name: "P Gill",
        admission_email: "pranjal@example.com",
        user_email: "pranjal.user@example.com",
        program_name: "High Performance U-16",
        batch_name: "Morning Squad A",
        academy_name: "CST Pro Cricket Academy",
        branch_name: "Main Campus",
      }], []];
    }
    if (upper.includes("FROM CST_TOURNAMENTS T")) {
      return [[{
        tournament_name: "Winter Cup 2026",
        tournament_code: "TRN-2026-01",
        tournament_type: "Knockout",
        start_date: "2026-12-20",
        end_date: "2026-12-28",
        category: "Open",
        age_group: "U-19",
        team_fee: 5000,
        status: "Upcoming",
        academy_id: 1,
        branch_id: 2,
        academy_name: "CST Pro Cricket Academy",
        branch_name: "Main Campus",
      }], []];
    }
    if (upper.includes("FROM CST_ACADEMY_SUBSCRIPTIONS S")) {
      return [[{
        plan_name: "Annual Pro",
        subscription_start_date: "2026-12-10",
        subscription_end_date: "2027-12-10",
      }], []];
    }
    if (upper.includes("FROM CST_USERS U LEFT JOIN CST_ACADEMY")) {
      return [[{
        id: 201,
        email: "rohan.reset@example.com",
        first_name: "Rohan",
        last_name: "Sharma",
        appointment_no: "APP-201",
        academy_id: 1,
        academy_name: "CST Pro Cricket Academy",
      }], []];
    }

    if (upper.includes("FROM CST_FEE_STATUS FS")) {
      return [[{
        fee_status_id: 55,
        academy_id: 1,
        branch_id: 2,
        fee_type: "Match Player",
        fee_amount: 500,
        paid_amount: 500,
        balance_due: 0,
        resolved_user_id: 100,
        user_email: "player.match@example.com",
        admission_email: null,
        outside_email: null,
        player_name: "Rohan Verma",
        match_no: "M-2026-09",
        tournament_name: "Winter Cup",
        academy_name: "CST Pro Cricket Academy",
      }], []];
    }

    if (upper.includes("FROM CST_ACADEMY WHERE ID")) {
      return [[{ academy_name: "CST Pro Cricket Academy", contact_person: "Chandan", email: "admin@cstsports.in" }], []];
    }
    if (upper.includes("FROM CST_BRANCH WHERE ID")) {
      return [[{ branch_name: "Main Campus", academy_id: 1, email: "branch@cstsports.in" }], []];
    }
    if (upper.includes("FROM CST_PROGRAMS WHERE ID")) {
      return [[{ program_name: "High Performance U-16" }], []];
    }
    if (upper.includes("FROM CST_BATCHES WHERE ID")) {
      return [[{ batch_name: "Morning Squad A" }], []];
    }
    if (upper.includes("FROM CST_ROLES WHERE ID")) {
      return [[{ role_name: "Head Coach" }], []];
    }
    if (upper.includes("FROM CST_USERS U WHERE U.ACADEMY_ID")) {
      return [[{ email: "academyadmin@cstsports.in", first_name: "Admin", last_name: "User" }], []];
    }
    if (upper.includes("FROM CST_GROUND_SLOTS WHERE ID")) {
      return [[{ slot_name: "Morning 6-9 AM", start_time: "06:00", end_time: "09:00" }], []];
    }
    if (upper.includes("FROM CST_GROUND_BOOKINGS GB")) {
      return [[{
        booking_no: "GB-991",
        customer_name: "Karan",
        customer_email: "karan.booking@example.com",
        balance_amount: 0,
        ground_id: 3,
        ground_name: "Turf Ground 1",
        academy_id: 1,
        academy_name: "CST Sports",
      }], []];
    }
    if (upper.includes("FROM CST_GROUND G")) {
      return [[{ ground_name: "Turf Ground 1", ground_email: "ground@cstsports.in", academy_id: 1, academy_name: "CST Sports", academy_email: "acad@cstsports.in" }], []];
    }
    if (upper.includes("FROM CST_USER_PROGRAMS UP")) {
      return [[{ ap_email: "player1on1@example.com", u_email: null, player_name: "Dev Sharma", program_name: "1:1 Batting", academy_name: "CST Sports Academy" }], []];
    }
    if (upper.includes("FROM CST_USERS WHERE ID = ? LIMIT 1")) {
      return [[{ email: "coach@cstsports.in", coach_name: "Coach Vikram", name: "Dev Sharma" }], []];
    }
    if (upper.includes("FROM CST_MATCHES M")) {
      return [[{ match_no: "M-100", match_date: "2026-12-20", match_time: "08:00 AM", academy_id: 1, academy_name: "CST Sports", team_name: "Strikers XI", ground_name: "Turf 1" }], []];
    }
    if (upper.includes("FROM CST_ORDERS O")) {
      return [[{ order_no: "ORD-771", academy_id: 1, customer_name: "Neha", customer_email: "neha@example.com", grand_total: 1999, user_email: null, public_email: null, academy_name: "CST Store" }], []];
    }
    if (upper.includes("FROM CST_USERS WHERE (ID = ? OR APPOINTMENT_NO")) {
      return [[{ email: "staff.member@example.com" }], []];
    }
    return [[], []];
  };

  const origQuery = pool.query;
  const origGetConnection = pool.getConnection;
  (pool as unknown as { query: unknown }).query = mockQueryImpl;

  let forgotUserScenario: "with_email" | "no_email" | "smtp_fail" = "with_email";
  let deletedResetRow = false;
  (pool as unknown as { getConnection: unknown }).getConnection = async () => ({
    async query(sql: string) {
      const upper = sql.replace(/\s+/g, " ").trim().toUpperCase();
      if (upper.includes("FROM CST_USERS") && upper.includes("WHERE IS_DELETED = 0")) {
        if (forgotUserScenario === "no_email") {
          return [[{
            id: 202,
            appointment_no: "APP-202",
            academy_id: 1,
            branch_id: 2,
            first_name: "NoMail",
            last_name: "Player",
            email: "",
            phone: "9999999999",
            user_type: "Player",
            status: 1,
            is_deleted: 0,
          }], []];
        }
        return [[{
          id: 201,
          appointment_no: "APP-201",
          academy_id: 1,
          branch_id: 2,
          first_name: "Rohan",
          last_name: "Sharma",
          email: "rohan.reset@example.com",
          phone: "9876543210",
          user_type: "Player",
          status: 1,
          is_deleted: 0,
        }], []];
      }
      if (upper.startsWith("INSERT INTO CST_PASSWORD_RESETS")) {
        return [{ insertId: 777 }, []];
      }
      if (upper.startsWith("DELETE FROM CST_PASSWORD_RESETS WHERE ID = ?")) {
        deletedResetRow = true;
        return [{ affectedRows: 1 }, []];
      }
      return [[], []];
    },
    release() {},
  });

  try {
    // A. Monthly fee receipt positive
    scenario = "fee_valid";
    const feeRes = await notifyMonthlyFeePayment({
      paymentId: 901,
      playerProgramFeeId: 21,
      receiptNo: "CST-2026-00901",
      paidAmount: 2000,
      paymentMode: "UPI",
      transactionNo: "UPI-8899",
      paymentDate: "2026-12-10",
      actorUserId: 1,
    });
    assert.equal(feeRes.sent, true);
    assert.equal(sentPackets[0].to, "pranjal@example.com");
    assert.equal(sentPackets[0].cc, "pranjal.user@example.com");
    assert.equal(sentPackets[0].subject?.includes("CST-2026-00901"), true);
    assert.equal(sentPackets[0].html?.includes("High Performance U-16"), true);
    assert.equal(sentPackets[0].html?.includes("Morning Squad A"), true);
    assert.equal(sentPackets[0].html?.includes("Monthly Fee"), true);

    // B. Monthly fee receipt negative (no registered email -> graceful skip, no throw)
    scenario = "fee_missing_email";
    const missingFeeEmail = await notifyMonthlyFeePayment({
      paymentId: 902,
      playerProgramFeeId: 22,
      receiptNo: "CST-2026-00902",
      paidAmount: 3000,
    });
    assert.equal(missingFeeEmail.attempted, false);
    assert.equal(missingFeeEmail.sent, false);
    assert.equal(Boolean(missingFeeEmail.skippedReason), true);

    // C. Forgot Password 6-digit OTP -> sent to email ONLY, never returned in response JSON
    forgotUserScenario = "with_email";
    const fpRes = await forgotRequestCodePOST(
      new Request("http://localhost/api/auth/forgot-password/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: "rohan.reset@example.com" }),
      })
    );
    assert.equal(fpRes.status, 200);
    const fpJson = await fpRes.json();
    assert.equal(fpJson.success, true);
    assert.equal(fpJson.otp_code, undefined, "API response MUST NEVER expose otp_code");
    assert.equal(fpJson.otp, undefined, "API response MUST NEVER expose otp");
    assert.equal(fpJson.dev_otp, undefined, "API response MUST NEVER expose dev_otp");
    assert.equal(typeof fpJson.masked_email, "string");
    assert.equal(sentPackets[sentPackets.length - 1].to, "rohan.reset@example.com");
    assert.match(sentPackets[sentPackets.length - 1].html || "", /\b\d{6}\b/);
    assert.equal(sentPackets[sentPackets.length - 1].html?.includes("forgot=1"), true);

    // D. Forgot Password negative: missing registered email -> 400
    forgotUserScenario = "no_email";
    const fpNoEmailRes = await forgotRequestCodePOST(
      new Request("http://localhost/api/auth/forgot-password/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: "APP-202" }),
      })
    );
    assert.equal(fpNoEmailRes.status, 400);

    // E. Forgot Password negative: SMTP failure rolls back pending OTP row & returns 502
    forgotUserScenario = "smtp_fail";
    failNextSend = true;
    const fpFailRes = await forgotRequestCodePOST(
      new Request("http://localhost/api/auth/forgot-password/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: "rohan.reset@example.com" }),
      })
    );
    failNextSend = false;
    assert.equal(fpFailRes.status, 502);
    assert.equal(deletedResetRow, true);

    // F. All remaining module notifications succeed without throwing
    assert.equal((await notifyFeeStatusPayment({ feePaymentId: 5, feeStatusId: 55, amount: 500, paymentMode: "Cash" })).sent, true);
    assert.equal((await notifyPlayerAdmission({ email: "admit@example.com", playerName: "Aryan", admissionNo: "ADM-1", branchId: 2, programId: 1, batchId: 1, feePaid: 4500 })).sent, true);
    assert.equal((await notifyUserRegistration({ email: "user@example.com", name: "User One", academyId: 1 })).sent, true);
    assert.equal((await notifyStaffRegistration({ appointmentNo: "STF-1", name: "Coach A", academyId: 1, branchId: 2, roleId: 3 })).sent, true);
    assert.equal((await notifyAcademyRegistration({ email: "acad@example.com", academyId: 1, academyName: "Elite Academy", academyCode: "EL-01", adminName: "Owner", appointmentNo: "ACAD-1", planName: "Free Trial", trialEndDate: "2026-12-25", adminUserId: 10 })).sent, true);
    assert.equal((await notifySubscriptionRenewal({ academyId: 1, planName: "Annual Pro", amountPaid: 9999, invoiceNo: "INV-1", validUntil: "2027-12-10" })).sent, true);
    assert.equal((await notifySubscriptionExpiry({ academyId: 1, planName: "Annual Pro", expiryDate: "2026-12-10", graceEndDate: "2026-12-15", graceDaysRemaining: 3, isExpired: false })).sent, true);
    assert.equal((await notifyStudentEnquiry({ academyId: 1, branchId: 2, studentName: "Riya", phone: "9811112222", email: "riya@example.com", programId: 1 })).sent, true);
    assert.equal((await notifyGroundBooking({ bookingNo: "GB-10", customerEmail: "guest@example.com", customerName: "Guest", groundId: 3, slotId: 1, bookingDate: "2026-12-18", bookingStatus: "Booked", totalAmount: 2000, paidAmount: 500, balanceAmount: 1500 })).sent, true);
    assert.equal((await notifyGroundBookingRequest({ requestNumber: "GBR-10", customerName: "Req User", customerEmail: "req@example.com", mobile: "9800001111", groundId: 3, bookingDate: "2026-12-19", startTime: "07:00", endTime: "09:00", requestStatus: "Approved" })).sent, true);
    assert.equal((await notifyGroundPayment({ bookingId: 10, groundPaymentId: 33, amount: 1500, paymentMode: "UPI" })).sent, true);
    assert.equal((await notifyIndividualTraining({ trainingId: 12, academyId: 1, branchId: 2, userProgramId: 8, coachUserId: 9, trainingDays: "Monday,Wednesday", startTime: "06:30", endTime: "07:30", startDate: "2026-12-15", status: "Active" })).sent, true);
    assert.equal((await notifyMatchPlayerSelection({ matchId: 4, teamId: 2, userId: 100, playerFee: 300 })).sent, true);
    assert.equal((await notifyOrderPayment({ orderId: 88, orderPaymentId: 19, amount: 1999, paymentMethod: "Card" })).sent, true);

    // G. Profile updates (strict password exclusion), reset confirmation, subscription payment & tournament notifications
    const updatedFields = computeUpdatedFieldLabels(
      { first_name: "Aarav", email: "old@example.com", password: "oldSecretValue" },
      { first_name: "Aarav Kumar", email: "new@example.com", password: "NewSecretValue123!" },
      { first_name: "First Name", email: "Email", password: "Password" },
      true
    );
    assert.equal(updatedFields.includes("First Name"), true);
    assert.equal(updatedFields.includes("Email"), true);
    assert.equal(updatedFields.some((f) => f.includes("NewSecretValue123") || f.includes("oldSecretValue")), false);

    const uUpd = await notifyUserRegistration({
      email: "new@example.com",
      previousEmail: "old@example.com",
      name: "Aarav Kumar",
      phone: "9811112222",
      appointmentNo: "USR-1",
      roleName: "Coach",
      academyId: 1,
      status: 1,
      isUpdate: true,
      updatedFields,
    });
    assert.equal(uUpd.sent, true);
    const uUpdMail = sentPackets[sentPackets.length - 1];
    assert.equal(uUpdMail.subject?.includes("Profile Updated"), true);
    assert.equal(uUpdMail.html?.includes("Updated Fields:"), true);
    assert.equal(uUpdMail.html?.includes("passwords are never stored in plain text"), true);
    assert.equal(uUpdMail.html?.includes("NewSecretValue123"), false);

    assert.equal((await notifyStaffRegistration({ appointmentNo: "STF-1", name: "Coach A", academyId: 1, branchId: 2, roleId: 3, isUpdate: true, updatedFields: ["Speciality"] })).sent, true);
    assert.equal((await notifyPlayerAdmission({ email: "admit@example.com", playerName: "Aryan", admissionNo: "ADM-1", branchId: 2, isUpdate: true, updatedFields: ["Phone"] })).sent, true);
    assert.equal((await notifyAcademyRegistration({ email: "acad@example.com", academyId: 1, academyName: "Elite Academy", academyCode: "EL-01", contactPerson: "Owner", isUpdate: true, updatedFields: ["City"] })).sent, true);
    assert.equal((await notifyPasswordResetCompleted({ userId: 201 })).sent, true);
    assert.equal((await notifySubscriptionPayment({ academyId: 1, subscriptionId: 10, amount: 9999, paymentMode: "UPI", paymentStatus: "success", invoiceNo: "INV-SUB-10", transactionId: "TXN-10" })).sent, true);
    assert.equal((await notifyTournamentNotification({ tournamentId: 7, event: "created" })).sent, true);
    assert.equal((await notifyTournamentNotification({ tournamentId: 7, event: "updated" })).sent, true);
    assert.equal((await notifyTournamentNotification({ tournamentId: 7, event: "team_registered", teamName: "Strikers", registrationNo: "TR-01" })).sent, true);
    assert.equal((await notifyTournamentNotification({ tournamentId: 7, event: "player_added", userId: 100, playerFee: 1000 })).sent, true);

    assert.equal(logRows.some((r) => r.status === "sent"), true);
    assert.equal(logRows.some((r) => r.status === "failed"), true);
  } finally {
    (pool as unknown as { query: typeof pool.query }).query = origQuery;
    (pool as unknown as { getConnection: typeof pool.getConnection }).getConnection = origGetConnection;
    setEmailTransporterForTesting(null);
    setEmailLogDbForTesting(null);
    process.env.SMTP_PASSWORD = prevPass;
    process.env.SMTP_USER = prevUser;
    process.env.EMAIL_FROM_ADDRESS = prevFrom;
  }
});

test.after(async () => {
  await pool.end().catch(() => undefined);
});
