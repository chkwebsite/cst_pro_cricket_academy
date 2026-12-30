import { NextResponse } from "next/server";
import { getServerSession } from "@/app/components/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
    try {
        const session = await getServerSession(request);

        if (session && session.user) {
            return NextResponse.json({
                success: true,
                user: session.user,
                permissions: session.permissions || [],
                session,
            });
        }

        const { searchParams } = new URL(request.url);
        const isOptional = searchParams.get("optional") === "1";

        return NextResponse.json(
            {
                success: false,
                authenticated: false,
                message: "Not authenticated",
                user: null,
                session: null,
            },
            { status: isOptional ? 200 : 401 }
        );
    } catch (error) {
        console.error("GET /api/auth/me error:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Internal server error",
                user: null,
                session: null,
            },
            { status: 500 }
        );
    }
}
