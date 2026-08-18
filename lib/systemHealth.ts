import { prisma } from "@/lib/prisma";
import { logEvent } from "@/lib/logger";

/**
 * System health helpers used by /api/health and its readiness/liveness probes.
 * Kept separate from lib/health.ts (the healthcare domain module).
 */

/** Pings the database; returns true when a round-trip query succeeds. */
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    logEvent("error", "Database health check failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}