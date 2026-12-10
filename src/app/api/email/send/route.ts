import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/app/components/lib/tenant-isolation.js";
import { ROLES } from "@/app/components/lib/rbac.js";
import {
  checkEmailRateLimit,
  isValidEmailTemplateId,
  sendEmail,
  sendTemplatedEmail,
} from "@/app/components/lib/email";
import type { DynamicEmailValues, TemplateOverrides } from "@/app/components/lib/email";

export const runtime = "nodejs";

interface AuthenticatedEmailUser {
  id: number;
  academy_id?: number | null;
  branch_id?: number | null;
  role: string;
  isSuperAdmin?: boolean;
  is_read_only?: boolean;
}

const EMAIL_ADMIN_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ACADEMY_ADMIN,
  ROLES.BRANCH_ADMIN,
  ROLES.MANAGEMENT,
  ROLES.ACCOUNTANT,
];

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthenticatedUser(request, {
      allowedRoles: EMAIL_ADMIN_ROLES,
    });
    if (auth.errorResponse || !auth.user) {
      return auth.errorResponse || NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    const authUser = auth.user as unknown as AuthenticatedEmailUser;

    if (authUser.is_read_only) {
      return NextResponse.json(
        {
          success: false,
          message: "Your academy subscription is in read-only mode. Please renew to send emails.",
        },
        { status: 403 }
      );
    }

    const rateKey = `email:send:user:${authUser.id}:${getClientIp(request)}`;
    const rate = checkEmailRateLimit({
      key: rateKey,
      maxRequests: Number(process.env.EMAIL_RATE_LIMIT_MAX || 25),
      windowMs: 15 * 60 * 1000,
    });

    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: `Rate limit exceeded. Try again in ${rate.retryAfterSeconds} second(s).`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const to = body.to as string | string[] | undefined;
    const cc = body.cc as string | string[] | undefined;
    const bcc = body.bcc as string | string[] | undefined;
    const replyTo = typeof body.replyTo === "string" ? body.replyTo : undefined;
    const templateId = typeof body.templateId === "string" ? body.templateId.trim() : "";

    // Enforce strict tenant isolation: non-Super-Admin cannot log/send under another academy
    const requestedAcademyId =
      body.academyId !== undefined && body.academyId !== null && body.academyId !== ""
        ? Number(body.academyId)
        : null;

    if (
      !authUser.isSuperAdmin &&
      requestedAcademyId &&
      Number(authUser.academy_id) !== requestedAcademyId
    ) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Cross-academy email access denied." },
        { status: 403 }
      );
    }

    const effectiveAcademyId = authUser.isSuperAdmin
      ? requestedAcademyId
      : authUser.academy_id
      ? Number(authUser.academy_id)
      : null;

    if (templateId && templateId !== "custom") {
      if (!isValidEmailTemplateId(templateId)) {
        return NextResponse.json(
          { success: false, message: `Unknown email template "${templateId}".` },
          { status: 400 }
        );
      }

      const data =
        body.data && typeof body.data === "object"
          ? (body.data as DynamicEmailValues)
          : {};
      const dynamicData =
        body.dynamicData && typeof body.dynamicData === "object"
          ? (body.dynamicData as DynamicEmailValues)
          : undefined;

      const rawOverrides =
        body.overrides && typeof body.overrides === "object"
          ? (body.overrides as TemplateOverrides)
          : {};

      const overrides: TemplateOverrides = {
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
      };

      const result = await sendTemplatedEmail({
        templateId,
        to,
        cc,
        bcc,
        replyTo,
        data,
        dynamicData,
        overrides,
        academyId: effectiveAcademyId,
        userId: Number(authUser.id),
        meta: {
          triggeredByRole: authUser.role,
          source: "api/email/send",
        },
      });

      if (!result.success) {
        const isValidation = Boolean(
          result.error &&
            /(required|invalid|at most|cannot exceed|unsupported)/i.test(result.error)
        );
        return NextResponse.json(
          {
            success: false,
            message: result.error || "Failed to send email.",
            data: result,
          },
          { status: isValidation ? 400 : 502 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Email sent successfully.",
        data: result,
      });
    }

    const subject = typeof body.subject === "string" ? body.subject : "";
    const html = typeof body.html === "string" ? body.html : undefined;
    const text = typeof body.text === "string" ? body.text : undefined;
    const dynamicData =
      body.dynamicData && typeof body.dynamicData === "object"
        ? (body.dynamicData as DynamicEmailValues)
        : body.data && typeof body.data === "object"
        ? (body.data as DynamicEmailValues)
        : undefined;

    const result = await sendEmail({
      to,
      cc,
      bcc,
      replyTo,
      subject,
      html,
      text,
      dynamicData,
      emailType: typeof body.emailType === "string" && body.emailType.trim() ? body.emailType : "custom",
      academyId: effectiveAcademyId,
      userId: Number(authUser.id),
      meta: {
        triggeredByRole: authUser.role,
        source: "api/email/send",
      },
    });

    if (!result.success) {
      const isValidation = Boolean(
        result.error && /(required|invalid|at most|cannot exceed)/i.test(result.error)
      );
      return NextResponse.json(
        {
          success: false,
          message: result.error || "Failed to send email.",
          data: result,
        },
        { status: isValidation ? 400 : 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Email sent successfully.",
      data: result,
    });
  } catch (err) {
    console.error("[API /api/email/send] Unexpected error:", err);
    return NextResponse.json(
      { success: false, message: "Internal server error while sending email." },
      { status: 500 }
    );
  }
}
