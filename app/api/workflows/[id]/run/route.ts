import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { executeWorkflow, listWorkflowRuns, getWorkflowRun } from "@/lib/workflow/engine";
import { checkWorkflowAccess } from "@/lib/workflow/access";
import { logError } from "@/lib/logger";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const id = url.pathname.split("/").slice(-2, -1)[0];
  if (!id) return NextResponse.json({ success: false, error: "Missing workflow id" }, { status: 400 });

  const access = await checkWorkflowAccess(id, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  const runId = url.searchParams.get("runId");
  if (runId) {
    const run = await getWorkflowRun(runId);
    // The path workflow id is the authority: a run id from a different
    // workflow must not leak through this endpoint.
    if (!run || run.workflowId !== id) return NextResponse.json({ success: false, error: "Run not found" }, { status: 404 });
    return NextResponse.json({ success: true, run });
  }

  const runs = await listWorkflowRuns(id);
  return NextResponse.json({ success: true, runs });
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const parts = url.pathname.split("/");
  const id = parts[parts.length - 2]; // /api/workflows/[id]/run
  if (!id) return NextResponse.json({ success: false, error: "Missing workflow id" }, { status: 400 });

  const access = await checkWorkflowAccess(id, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  try {
    const body = await req.json().catch(() => ({}));
    const input = body.input ?? undefined;
    // Phase 13.1 — optional version pins the run to a saved workflow snapshot.
    const version = typeof body.version === "number" ? body.version : undefined;
    const result = await executeWorkflow(id, session.user.id, input, version == null ? {} : { version });
    return NextResponse.json({ success: true, result });
  } catch (err) {
    logError("Workflow run failed", { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ success: false, error: "Unable to run workflow" }, { status: 500 });
  }
}
