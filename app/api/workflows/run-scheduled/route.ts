import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { executeScheduledWorkflows } from "@/lib/workflow/scheduler";
import { logError } from "@/lib/logger";

export async function POST(_req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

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
