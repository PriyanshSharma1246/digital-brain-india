import { NextResponse } from "next/server";
import { validateProductionEnvironment } from "@/lib/environment";
import { checkDatabaseHealth } from "@/lib/systemHealth";

export const dynamic = "force-dynamic";

export async function GET() {
  const environment = validateProductionEnvironment();
  const databaseUp = await checkDatabaseHealth();

  const degraded =
    (process.env.NODE_ENV === "production" && !environment.valid) || !databaseUp;
  const status = degraded ? 503 : 200;

  return NextResponse.json(
    {
      status: status === 200 ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      environment: { valid: environment.valid, missing: environment.missing },
      database: databaseUp ? "ok" : "down",
    },
    { status }
  );
}
