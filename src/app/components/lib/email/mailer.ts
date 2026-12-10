import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import tls from "node:tls";
import { assertSmtpConfigured, readSmtpEnv } from "./config";
import { createEmailLog, markEmailLogFailed, markEmailLogSent } from "./logger";
import {
  htmlToPlainText,
  interpolateDynamicContent,
  isValidEmailAddress,
  sanitizeEmailHtml,
  stripHeaderBreaks,
  textToSafeHtmlParagraphs,
  validateRecipientsBundle,
} from "./sanitize";
import { isValidEmailTemplateId, renderEmailTemplate, wrapWithBrandedLayout } from "./templates";
import type {
  DynamicEmailValues,
  SendEmailOptions,
  SendEmailResult,
  SendTemplatedEmailOptions,
} from "./types";

const globalForMailer = globalThis as typeof globalThis & {
  _cstSmtpTransporter?: Transporter;
  _cstSmtpConfigKey?: string;
  _cstTestTransporter?: Transporter | null;
};

/**
 * Allows unit & integration tests to inject a mock Nodemailer transporter
 * without mutating production environment variables or hitting live Gmail SMTP.
 */
export function setEmailTransporterForTesting(transporter: Transporter | null): void {
  globalForMailer._cstTestTransporter = transporter;
}

function getTransporter(): { transporter: Transporter; fromHeader: string } {
  if (globalForMailer._cstTestTransporter) {
    const envCfg = readSmtpEnv();
    const safeName = stripHeaderBreaks(envCfg.fromName || "CST Sports Academy", 100);
    const safeAddr = stripHeaderBreaks(envCfg.fromAddress || "noreply@cstsports.in", 150);
    return {
      transporter: globalForMailer._cstTestTransporter,
      fromHeader: safeName ? `"${safeName.replace(/"/g, "")}" <${safeAddr}>` : safeAddr,
    };
  }

  const cfg = assertSmtpConfigured();
  const configKey = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}`;

  if (!globalForMailer._cstSmtpTransporter || globalForMailer._cstSmtpConfigKey !== configKey) {
    const tlsWithSystemCa = tls as typeof tls & {
      getCACertificates?: (type?: "default" | "system" | "bundled" | "extra") => string[];
    };
    const systemCas =
      typeof tlsWithSystemCa.getCACertificates === "function"
        ? tlsWithSystemCa.getCACertificates("system")
        : [];
    const ca =
      systemCas.length > 0 ? [...tls.rootCertificates, ...systemCas] : undefined;
    const rejectUnauthorized =
      process.env.SMTP_TLS_REJECT_UNAUTHORIZED === "false" ? false : true;

    globalForMailer._cstSmtpTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      tls: {
        minVersion: "TLSv1.2",
        rejectUnauthorized,
        ...(ca ? { ca } : {}),
      },
    });
    globalForMailer._cstSmtpConfigKey = configKey;
  }

  const safeName = stripHeaderBreaks(cfg.fromName, 100).replace(/"/g, "");
  const safeAddr = stripHeaderBreaks(cfg.fromAddress, 150);
  const fromHeader = safeName ? `"${safeName}" <${safeAddr}>` : safeAddr;

  return {
    transporter: globalForMailer._cstSmtpTransporter,
    fromHeader,
  };
}

function scrubCredentialLeaks(rawMessage: string): string {
  const cfg = readSmtpEnv();
  let safe = String(rawMessage || "Unknown email transport error");
  if (cfg.pass && safe.includes(cfg.pass)) {
    safe = safe.split(cfg.pass).join("[REDACTED]");
  }
  return safe.slice(0, 1500);
}

/**
 * Verify live Gmail SMTP connectivity & credentials without exposing secrets.
 */
export async function verifySmtpConnection(): Promise<{ ok: boolean; message: string }> {
  try {
    const { transporter } = getTransporter();
    await transporter.verify();
    return { ok: true, message: "Gmail SMTP connection verified successfully." };
  } catch (err) {
    const msg = scrubCredentialLeaks(err instanceof Error ? err.message : String(err));
    console.error("[EmailService] SMTP verification failed:", msg);
    return { ok: false, message: msg };
  }
}

/**
 * Centralized reusable email sender for all CST Sports modules.
 * Supports To, CC, BCC, multiple recipients, dynamic {{variable}} content,
 * sanitized HTML + plain-text bodies, Gmail SMTP delivery, and MySQL logging.
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const recipients = validateRecipientsBundle({
    to: options.to,
    cc: options.cc,
    bcc: options.bcc,
  });

  if (!recipients.ok) {
    return {
      success: false,
      logId: null,
      messageId: null,
      accepted: [],
      rejected: [],
      error: recipients.error,
    };
  }

  const interpolatedSubject = interpolateDynamicContent(options.subject, options.dynamicData, {
    stripNewlines: true,
  });
  const subject = stripHeaderBreaks(interpolatedSubject, 250);
  if (!subject) {
    return {
      success: false,
      logId: null,
      messageId: null,
      accepted: [],
      rejected: [],
      error: "Email subject is required.",
    };
  }

  let replyTo: string | undefined;
  if (options.replyTo && String(options.replyTo).trim()) {
    const cleanedReplyTo = stripHeaderBreaks(options.replyTo, 254).toLowerCase();
    if (!isValidEmailAddress(cleanedReplyTo)) {
      return {
        success: false,
        logId: null,
        messageId: null,
        accepted: [],
        rejected: [],
        error: "Invalid replyTo email address.",
      };
    }
    replyTo = cleanedReplyTo;
  }

  const rawHtml = options.html
    ? interpolateDynamicContent(options.html, options.dynamicData, { escapeValuesAsHtml: true })
    : "";
  const rawText = options.text
    ? interpolateDynamicContent(options.text, options.dynamicData, { escapeValuesAsHtml: false })
    : "";

  let safeHtml = rawHtml ? sanitizeEmailHtml(rawHtml) : "";
  if (!safeHtml && rawText) {
    safeHtml = sanitizeEmailHtml(
      wrapWithBrandedLayout({
        badgeText: "Notification",
        badgeTone: "navy",
        heading: subject,
        bodyHtml: textToSafeHtmlParagraphs(rawText),
      })
    );
  }

  const plainText = rawText.trim() || htmlToPlainText(safeHtml);
  if (!safeHtml && !plainText) {
    return {
      success: false,
      logId: null,
      messageId: null,
      accepted: [],
      rejected: [],
      error: "Either an HTML body or plain text body is required.",
    };
  }

  const emailType = stripHeaderBreaks(options.emailType || "custom", 80) || "custom";

  const logId = options.skipLog
    ? null
    : await createEmailLog({
        academyId: options.academyId ?? null,
        userId: options.userId ?? null,
        recipient: recipients.to.join(", "),
        ccRecipients: recipients.cc.length > 0 ? recipients.cc.join(", ") : null,
        bccRecipients: recipients.bcc.length > 0 ? recipients.bcc.join(", ") : null,
        subject,
        emailType,
        provider: "gmail_smtp",
        meta: options.meta,
      });

  try {
    const { transporter, fromHeader } = getTransporter();
    const info = await transporter.sendMail({
      from: fromHeader,
      to: recipients.to.join(", "),
      ...(recipients.cc.length > 0 ? { cc: recipients.cc.join(", ") } : {}),
      ...(recipients.bcc.length > 0 ? { bcc: recipients.bcc.join(", ") } : {}),
      ...(replyTo ? { replyTo } : {}),
      subject,
      html: safeHtml || undefined,
      text: plainText || undefined,
    });

    const messageId = info?.messageId ? String(info.messageId) : null;
    const accepted = Array.isArray(info?.accepted) ? info.accepted.map(String) : recipients.to;
    const rejected = Array.isArray(info?.rejected) ? info.rejected.map(String) : [];

    await markEmailLogSent(logId, messageId);

    return {
      success: true,
      logId,
      messageId,
      accepted,
      rejected,
    };
  } catch (err) {
    const safeError = scrubCredentialLeaks(err instanceof Error ? err.message : String(err));
    await markEmailLogFailed(logId, safeError);
    console.error(`[EmailService] Failed sending "${emailType}" email:`, safeError);

    return {
      success: false,
      logId,
      messageId: null,
      accepted: [],
      rejected: recipients.to,
      error: safeError,
    };
  }
}

/**
 * Renders one of the centralized CST Sports templates (with optional per-module
 * subject & body overrides + dynamic variables) and sends via sendEmail().
 */
export async function sendTemplatedEmail<T extends DynamicEmailValues = DynamicEmailValues>(
  options: SendTemplatedEmailOptions<T>
): Promise<SendEmailResult> {
  if (!isValidEmailTemplateId(options.templateId)) {
    return {
      success: false,
      logId: null,
      messageId: null,
      accepted: [],
      rejected: [],
      error: `Unsupported email template "${String(options.templateId)}".`,
    };
  }

  const mergedData: DynamicEmailValues = {
    ...(options.data || {}),
    ...(options.dynamicData || {}),
  };

  const rendered = renderEmailTemplate(options.templateId, mergedData, options.overrides);

  return sendEmail({
    to: options.to,
    cc: options.cc,
    bcc: options.bcc,
    replyTo: options.replyTo,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    dynamicData: options.dynamicData,
    emailType: options.templateId,
    academyId: options.academyId ?? null,
    userId: options.userId ?? null,
    meta: {
      templateId: options.templateId,
      ...(options.meta || {}),
    },
    skipLog: options.skipLog,
  });
}
