import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness probe: always 200 while the process is up. Used by schedulers and
 * orchestrators to detect a dead/hung instance (restart instead of draining).
 */
export async function GET() {
  return NextResponse.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
}