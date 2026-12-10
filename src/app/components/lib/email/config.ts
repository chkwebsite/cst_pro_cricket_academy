import type { SafeSmtpStatus } from "./types";

export interface ResolvedSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromAddress: string;
}

function parsePort(raw: string | undefined, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0 || num > 65535) return fallback;
  return Math.trunc(num);
}

function parseSecure(raw: string | undefined, port: number): boolean {
  if (raw === undefined || raw.trim() === "") {
    return port === 465;
  }
  return ["1", "true", "yes"].includes(raw.trim().toLowerCase());
}

export function readSmtpEnv(): ResolvedSmtpConfig {
  const host = (process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const port = parsePort(process.env.SMTP_PORT, 587);
  const secure = parseSecure(process.env.SMTP_SECURE, port);
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = (process.env.SMTP_PASSWORD || process.env.GMAIL_APP_PASSWORD || "").trim();
  const fromName = (process.env.EMAIL_FROM_NAME || "CST Sports Academy").trim();
  const fromAddress = (process.env.EMAIL_FROM_ADDRESS || user).trim();

  return {
    host,
    port,
    secure,
    user,
    pass,
    fromName,
    fromAddress,
  };
}

export function getMissingSmtpEnvKeys(cfg: ResolvedSmtpConfig = readSmtpEnv()): string[] {
  const missing: string[] = [];
  if (!cfg.host) missing.push("SMTP_HOST");
  if (!cfg.user) missing.push("SMTP_USER");
  if (!cfg.pass) missing.push("SMTP_PASSWORD");
  if (!cfg.fromAddress) missing.push("EMAIL_FROM_ADDRESS");
  return missing;
}

export function maskEmailAddress(email: string): string | null {
  const clean = String(email || "").trim();
  const atIndex = clean.indexOf("@");
  if (atIndex <= 1) return clean ? `***${clean.slice(Math.max(0, atIndex))}` : null;
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  return `${local.slice(0, 2)}***@${domain}`;
}

export function assertSmtpConfigured(): ResolvedSmtpConfig {
  const cfg = readSmtpEnv();
  const missing = getMissingSmtpEnvKeys(cfg);
  if (missing.length > 0) {
    throw new Error(
      `Gmail SMTP is not configured. Missing environment variable(s): ${missing.join(", ")}`
    );
  }
  return cfg;
}

/**
 * Returns non-sensitive configuration metadata safe for admin diagnostics UI.
 * Never returns SMTP passwords, auth hashes, or unmasked login credentials.
 */
export function getSafeSmtpStatus(): SafeSmtpStatus {
  const cfg = readSmtpEnv();
  const missing = getMissingSmtpEnvKeys(cfg);
  return {
    configured: missing.length === 0,
    provider: "gmail_smtp",
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    fromName: cfg.fromName,
    fromAddressMasked: cfg.fromAddress ? maskEmailAddress(cfg.fromAddress) : null,
    missingEnvKeys: missing,
  };
}
