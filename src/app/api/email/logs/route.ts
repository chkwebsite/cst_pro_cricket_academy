import { NextResponse } from "next/server";
import { getAuthenticatedUser, resolveTenantScope } from "@/app/components/lib/tenant-isolation.js";
import { ROLES } from "@/app/components/lib/rbac.js";
import { queryEmailLogs } from "@/app/components/lib/email";

export const runtime = "nodejs";

interface AuthenticatedEmailUser {
  id: number;
  academy_id?: number | null;
  role: string;
  isSuperAdmin?: boolean;
}

interface TenantScopeResult {
  academyId: number | null;
  branchIds: number[];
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
    if (auth.errorResponse || !auth.user) {
      return auth.errorResponse || NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    const authUser = auth.user as unknown as AuthenticatedEmailUser;

    const { searchParams } = new URL(request.url);
    const scope = resolveTenantScope(authUser, searchParams) as unknown as TenantScopeResult;

    const status = searchParams.get("status");
    const emailType = searchParams.get("email_type");
    const search = searchParams.get("search");
    const page = Number(searchParams.get("page") || 1);
    const limit = Number(searchParams.get("limit") || 20);

    const result = await queryEmailLogs({
      academyId: scope.academyId,
      status,
      emailType,
      search,
      page,
      limit,
    });

    return NextResponse.json({
      success: true,
      data: result.logs,
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      },
    });
  } catch (err) {
    console.error("[API /api/email/logs GET] Error:", err);
    return NextResponse.json(
      { success: false, message: "Failed to fetch email logs." },
      { status: 500 }
    );
  }
}
