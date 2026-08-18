import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/lib/systemHealth";

export const dynamic = "force-dynamic";

/**
 * Readiness probe: 200 once the app can serve traffic (database reachable).
 * Returned 5xx tells orchestrators/load balancers to stop routing traffic.
 */
export async function GET() {
  const databaseUp = await checkDatabaseHealth();
  const ready = databaseUp;

  return NextResponse.json(
    {
      ready,
      database: databaseUp ? "ok" : "down",
      timestamp: new Date().toISOString(),
    },
    { status: ready ? 200 : 503 }
  );
}