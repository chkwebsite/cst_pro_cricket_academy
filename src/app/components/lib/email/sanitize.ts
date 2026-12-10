import type { DynamicEmailValues, RecipientInput } from "./types";

const EMAIL_FORMAT_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const MAX_RECIPIENTS_PER_FIELD = 50;
const MAX_TOTAL_RECIPIENTS = 100;

export function stripHeaderBreaks(value: unknown, maxLength = 250): string {
  return String(value ?? "")
    .replace(/[\r\n\0\u0008\u000B\u000C\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isValidEmailAddress(email: string): boolean {
  const cleaned = email.trim();
  if (!cleaned || cleaned.length > 254) return false;
  if (/[\r\n\s]/.test(cleaned)) return false;
  return EMAIL_FORMAT_REGEX.test(cleaned);
}

export interface ParsedRecipientsResult {
  valid: string[];
  invalid: string[];
}

export function parseRecipientList(input: RecipientInput): ParsedRecipientsResult {
  if (!input) {
    return { valid: [], invalid: [] };
  }

  const rawList = Array.isArray(input)
    ? input.flatMap((entry) => String(entry ?? "").split(/[;,]/))
    : String(input).split(/[;,]/);

  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];

  for (const item of rawList) {
    const cleaned = stripHeaderBreaks(item, 254).toLowerCase();
    if (!cleaned) continue;

    // Extract address if formatted as "Display Name <user@example.com>"
    const bracketMatch = cleaned.match(/<([^<>]+)>$/);
    const addr = bracketMatch ? bracketMatch[1].trim() : cleaned;

    if (!isValidEmailAddress(addr)) {
      invalid.push(cleaned);
      continue;
    }
    if (seen.has(addr)) continue;
    seen.add(addr);
    valid.push(addr);
  }

  return { valid, invalid };
}

export function validateRecipientsBundle(options: {
  to: RecipientInput;
  cc?: RecipientInput;
  bcc?: RecipientInput;
}): {
  ok: boolean;
  to: string[];
  cc: string[];
  bcc: string[];
  error?: string;
} {
  const parsedTo = parseRecipientList(options.to);
  const parsedCc = parseRecipientList(options.cc);
  const parsedBcc = parseRecipientList(options.bcc);

  if (parsedTo.invalid.length > 0) {
    return {
      ok: false,
      to: [],
      cc: [],
      bcc: [],
      error: `Invalid recipient email address(es): ${parsedTo.invalid.slice(0, 3).join(", ")}`,
    };
  }
  if (parsedCc.invalid.length > 0) {
    return {
      ok: false,
      to: [],
      cc: [],
      bcc: [],
      error: `Invalid CC email address(es): ${parsedCc.invalid.slice(0, 3).join(", ")}`,
    };
  }
  if (parsedBcc.invalid.length > 0) {
    return {
      ok: false,
      to: [],
      cc: [],
      bcc: [],
      error: `Invalid BCC email address(es): ${parsedBcc.invalid.slice(0, 3).join(", ")}`,
    };
  }

  if (parsedTo.valid.length === 0) {
    return {
      ok: false,
      to: [],
      cc: [],
      bcc: [],
      error: "At least one valid 'to' email address is required.",
    };
  }

  if (
    parsedTo.valid.length > MAX_RECIPIENTS_PER_FIELD ||
    parsedCc.valid.length > MAX_RECIPIENTS_PER_FIELD ||
    parsedBcc.valid.length > MAX_RECIPIENTS_PER_FIELD
  ) {
    return {
      ok: false,
      to: [],
      cc: [],
      bcc: [],
      error: `Each recipient field supports at most ${MAX_RECIPIENTS_PER_FIELD} addresses.`,
    };
  }

  const totalCount = parsedTo.valid.length + parsedCc.valid.length + parsedBcc.valid.length;
  if (totalCount > MAX_TOTAL_RECIPIENTS) {
    return {
      ok: false,
      to: [],
      cc: [],
      bcc: [],
      error: `Total recipients across To, CC, and BCC cannot exceed ${MAX_TOTAL_RECIPIENTS}.`,
    };
  }

  return {
    ok: true,
    to: parsedTo.valid,
    cc: parsedCc.valid,
    bcc: parsedBcc.valid,
  };
}

/**
 * Sanitizes custom or rendered HTML for email delivery and UI preview:
 * removes active scripts, event handlers, embeds, forms, and unsafe URI schemes
 * while keeping safe formatting tags and inline styling intact.
 */
export function sanitizeEmailHtml(html: string): string {
  let clean = String(html ?? "");
  if (!clean.trim()) return "";

  // Strip dangerous block tags and their inner contents
  clean = clean.replace(
    /<\s*(script|iframe|object|embed|applet|base|form|noscript|template|svg|math)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ""
  );
  // Strip self-closing / unclosed dangerous tags and meta refresh directives
  clean = clean.replace(
    /<\s*(script|iframe|object|embed|applet|base|form|input|button|select|textarea|meta|link|svg|math)\b[^>]*\/?>/gi,
    ""
  );
  // Strip inline event handlers (onclick=, onerror=, onload=, etc.)
  clean = clean.replace(
    /\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ""
  );
  // Strip javascript:, vbscript:, data:text/html URIs in href/src/background/style urls
  clean = clean.replace(
    /(\b(?:href|src|action|background|poster)\s*=\s*)(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi,
    '$1$2#$2'
  );
  clean = clean.replace(
    /(\b(?:href|src|action|background|poster)\s*=\s*)(?:javascript|vbscript|data\s*:\s*text\/html)[^\s>]*/gi,
    '$1"#"'
  );
  // Neutralize CSS expression() / url(javascript:...)
  clean = clean.replace(/expression\s*\([^)]*\)/gi, "none");
  clean = clean.replace(/url\(\s*(['"]?)\s*(?:javascript|vbscript):[^)]*\)/gi, "none");

  return clean.trim();
}

export function interpolateDynamicContent(
  template: string,
  dynamicData?: DynamicEmailValues,
  options: { escapeValuesAsHtml?: boolean; stripNewlines?: boolean } = {}
): string {
  const source = String(template ?? "");
  if (!source || !dynamicData || typeof dynamicData !== "object") {
    return options.stripNewlines ? stripHeaderBreaks(source, 250) : source;
  }

  const rendered = source.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, rawKey) => {
    if (!Object.prototype.hasOwnProperty.call(dynamicData, rawKey)) {
      return "";
    }
    const rawVal = dynamicData[rawKey];
    if (rawVal === null || rawVal === undefined) return "";
    const strVal = String(rawVal);
    if (options.escapeValuesAsHtml) {
      return escapeHtml(strVal);
    }
    if (options.stripNewlines) {
      return stripHeaderBreaks(strVal, 200);
    }
    return strVal;
  });

  return options.stripNewlines ? stripHeaderBreaks(rendered, 250) : rendered;
}

export function htmlToPlainText(html: string): string {
  const clean = String(html ?? "");
  if (!clean.trim()) return "";

  return clean
    .replace(/<\s*style\b[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi, "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(?:p|div|tr|h[1-6]|li|section|header|footer|table)\s*>/gi, "\n")
    .replace(/<\s*li\b[^>]*>/gi, "• ")
    .replace(/<\s*td\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function textToSafeHtmlParagraphs(text: string): string {
  const normalized = String(text ?? "").trim();
  if (!normalized) return "";
  return normalized
    .split(/\n{2,}/)
    .map(
      (block) =>
        `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:#071E26;">${escapeHtml(
          block
        ).replace(/\n/g, "<br />")}</p>`
    )
    .join("");
}
