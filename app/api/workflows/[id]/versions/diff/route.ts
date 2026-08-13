import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { diffWorkflowDefinitions, loadWorkflowVersionDefinition } from "@/lib/workflow/versioning";
import { logError } from "@/lib/logger";
import { checkWorkflowAccess } from "@/lib/workflow/access";

/**
 * Phase 13.1 — diff two workflow versions.
 *
 *   GET /api/workflows/[id]/versions/diff?from=N&to=M
 *
 * (Static "diff" segment is preferred by Next.js routing over the [version]
 *  dynamic segment, so both routes coexist.)
 */

function getWorkflowId(req: Request): string | null {
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  // ["api", "workflows", "<id>", "versions", "diff"]
  return parts[2] ?? null;
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const workflowId = getWorkflowId(req);
  if (!workflowId) return NextResponse.json({ success: false, error: "Missing workflow id" }, { status: 400 });

  const access = await checkWorkflowAccess(workflowId, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const from = Number.parseInt(searchParams.get("from") ?? "", 10);
  const to = Number.parseInt(searchParams.get("to") ?? "", 10);
  if (!Number.isInteger(from) || from < 1 || !Number.isInteger(to) || to < 1) {
    return NextResponse.json({ success: false, error: "Missing or invalid 'from' / 'to' query params" }, { status: 400 });
  }

  try {
    const [fromDef, toDef] = await Promise.all([
      loadWorkflowVersionDefinition(workflowId, from),
      loadWorkflowVersionDefinition(workflowId, to),
    ]);
    if (!fromDef || !toDef) {
      return NextResponse.json({ success: false, error: "Version not found" }, { status: 404 });
    }
    const diff = diffWorkflowDefinitions(fromDef, toDef);
    return NextResponse.json({ success: true, diff });
  } catch (err) {
    logError("Failed to diff workflow versions", {
      workflowId,
      from,
      to,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ success: false, error: "Unable to diff versions" }, { status: 500 });
  }
}