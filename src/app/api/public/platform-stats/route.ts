import { NextResponse } from "next/server";
import { getVerifiedPlatformStats } from "@/app/components/lib/public-platform-data";

export const dynamic = "force-dynamic";

export async function GET() {
  const stats = await getVerifiedPlatformStats();
  return NextResponse.json(
    {
      success: stats.available,
      data: stats,
    },
    { status: 200 }
  );
}
