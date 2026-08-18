import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/requireUser";
import { executeScheduledWorkflows } from "@/lib/workflow/scheduler";
import { logError } from "@/lib/logger";
import { timingSafeEqual } from "node:crypto";

export const dynamic = "force-dynamic";

/** Constant-time string comparison to avoid leaking the secret via timing. */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/**
 * Triggers any due scheduled workflows.
 *
 * Authentication:
 *   - A platform cron (GitHub Actions, Vercel Cron, cron job, etc.) calls with
 *     `Authorization: Bearer <CRON_SECRET>` — this works without a user session.
 *   - A signed-in admin can also trigger it directly via their NextAuth session.
 */
export async function POST(req: Request) {
  // Prefer the shared cron secret (constant-time compared) when a bearer token
  // is supplied; otherwise fall back to an authenticated admin session.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length).trim()
    : "";

  if (!cronSecret || !bearer || !constantTimeEqual(bearer, cronSecret)) {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const results = await executeScheduledWorkflows();
    const executed = results.filter((r) => r.kind === "executed");
    return NextResponse.json({ success: true, results, executedCount: executed.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logError("Failed to run scheduled workflows", { error: message });
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
