import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { ROLES } from "@/app/components/lib/rbac.js";
import {
  checkEmailRateLimit,
  EMAIL_TEMPLATE_DEFINITIONS,
  getSafeSmtpStatus,
  htmlToPlainText,
  interpolateDynamicContent,
  isValidEmailTemplateId,
  renderEmailTemplate,
  sanitizeEmailHtml,
  stripHeaderBreaks,
  textToSafeHtmlParagraphs,
  verifySmtpConnection,
  wrapWithBrandedLayout,
} from "@/app/components/lib/email";
import type { DynamicEmailValues, TemplateOverrides } from "@/app/components/lib/email";

export const runtime = "nodejs";

interface AuthenticatedEmailUser {
  id: number;
  academy_id?: number | null;
  role: string;
}

const EMAIL_ADMIN_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ACADEMY_ADMIN,
  ROLES.BRANCH_ADMIN,
  ROLES.MANAGEMENT,
  ROLES.ACCOUNTANT,
];

export async function GET(request: Request) {
  try {
    const auth = await getAuthenticatedUser(request, {
      allowedRoles: EMAIL_ADMIN_ROLES,
      skipSubscriptionCheck: true,
    });
    if (auth.errorResponse) return auth.errorResponse;

    return NextResponse.json({
      success: true,
      data: {
        templates: EMAIL_TEMPLATE_DEFINITIONS,
        smtpStatus: getSafeSmtpStatus(),
      },
    });
  } catch (err) {
    console.error("[API /api/email/preview GET] Error:", err);
    return NextResponse.json(
      { success: false, message: "Failed to load email templates." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthenticatedUser(request, {
      allowedRoles: EMAIL_ADMIN_ROLES,
      skipSubscriptionCheck: true,
    });
    if (auth.errorResponse || !auth.user) {
      return auth.errorResponse || NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    const authUser = auth.user as unknown as AuthenticatedEmailUser;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    if (body.action === "verify") {
      const rate = checkEmailRateLimit({
        key: `email:verify:user:${authUser.id}`,
        maxRequests: 10,
        windowMs: 15 * 60 * 1000,
      });
      if (!rate.allowed) {
        return NextResponse.json(
          {
            success: false,
            message: `Too many verification checks. Retry in ${rate.retryAfterSeconds}s.`,
          },
          { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
        );
      }

      const verifyRes = await verifySmtpConnection();
      return NextResponse.json(
        {
          success: verifyRes.ok,
          message: verifyRes.message,
          data: {
            smtpStatus: getSafeSmtpStatus(),
          },
        },
        { status: verifyRes.ok ? 200 : 502 }
      );
    }

    const templateId = typeof body.templateId === "string" ? body.templateId.trim() : "custom";
    const dynamicData =
      body.data && typeof body.data === "object"
        ? (body.data as DynamicEmailValues)
        : body.dynamicData && typeof body.dynamicData === "object"
        ? (body.dynamicData as DynamicEmailValues)
        : {};

    if (templateId && templateId !== "custom") {
      if (!isValidEmailTemplateId(templateId)) {
        return NextResponse.json(
          { success: false, message: `Unknown email template "${templateId}".` },
          { status: 400 }
        );
      }

      const rawOverrides =
        body.overrides && typeof body.overrides === "object"
          ? (body.overrides as TemplateOverrides)
          : {};

      const rendered = renderEmailTemplate(templateId, dynamicData, {
        ...rawOverrides,
        ...(typeof body.subject === "string" && body.subject.trim()
          ? { subject: body.subject }
          : {}),
        ...(typeof body.html === "string" && body.html.trim()
          ? { bodyHtml: body.html }
          : {}),
        ...(typeof body.text === "string" && body.text.trim()
          ? { bodyText: body.text }
          : {}),
      });

      return NextResponse.json({
        success: true,
        data: rendered,
      });
    }

    const subject = stripHeaderBreaks(
      interpolateDynamicContent(
        typeof body.subject === "string" && body.subject.trim()
          ? body.subject
          : "CST Sports Notification Preview",
        dynamicData,
        { stripNewlines: true }
      ),
      250
    );

    const rawHtml =
      typeof body.html === "string" && body.html.trim()
        ? interpolateDynamicContent(body.html, dynamicData, { escapeValuesAsHtml: true })
        : "";
    const rawText =
      typeof body.text === "string" && body.text.trim()
        ? interpolateDynamicContent(body.text, dynamicData, { escapeValuesAsHtml: false })
        : "";

    const safeHtml = rawHtml
      ? sanitizeEmailHtml(rawHtml)
      : sanitizeEmailHtml(
          wrapWithBrandedLayout({
            badgeText: "Custom Preview",
            badgeTone: "navy",
            heading: subject,
            bodyHtml: textToSafeHtmlParagraphs(rawText || "Custom email body preview."),
          })
        );

    const plainText = rawText || htmlToPlainText(safeHtml);

    return NextResponse.json({
      success: true,
      data: {
        templateId: "custom",
        subject,
        html: safeHtml,
        text: plainText,
      },
    });
  } catch (err) {
    console.error("[API /api/email/preview POST] Error:", err);
    return NextResponse.json(
      { success: false, message: "Failed to render email preview." },
      { status: 500 }
    );
  }
}
