import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  createWorkflowVersionIfChanged,
  listWorkflowVersions,
  snapshotDefinition,
  workflowRowToDefinition,
} from "@/lib/workflow/versioning";
import { logError } from "@/lib/logger";
import { checkWorkflowAccess } from "@/lib/workflow/access";

/**
 * Phase 13.1 — Workflow Version History.
 *
 *   GET  /api/workflows/[id]/versions         -> list snapshots, newest first
 *   POST /api/workflows/[id]/versions         -> snapshot the current definition
 *        body: { message?: string }
 *
 * Saving through PUT /api/workflows/[id] also snapshots automatically; POST is
 * the explicit "create a version now" action (e.g. before a release).
 */

/** Extracts the workflow id from /api/workflows/[id]/versions. */
function getWorkflowId(req: Request): string | null {
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  // ["api", "workflows", "<id>", "versions"]
  if (parts.length < 4) return null;
  return parts[2] ?? null;
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const id = getWorkflowId(req);
  const workflowId = id ?? "";
  if (!workflowId) return NextResponse.json({ success: false, error: "Missing workflow id" }, { status: 400 });

  const access = await checkWorkflowAccess(workflowId, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  try {
    const versions = await listWorkflowVersions(workflowId);
    return NextResponse.json({ success: true, versions });
  } catch (err) {
    logError("Failed to list workflow versions", {
      workflowId,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ success: false, error: "Unable to list versions" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const workflowId = getWorkflowId(req);
  if (!workflowId) return NextResponse.json({ success: false, error: "Missing workflow id" }, { status: 400 });

  const access = await checkWorkflowAccess(workflowId, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  try {
    const body = await req.json().catch(() => ({}));
    const message = typeof body.message === "string" ? body.message : "Manual snapshot";

    const wf = await prisma.workflow.findUnique({
      where: { id: workflowId },
      include: { nodes: true, edges: true },
    });
    if (!wf) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

    const result = await createWorkflowVersionIfChanged(workflowId, {
      name: wf.name,
      description: wf.description ?? null,
      message,
      definition: snapshotDefinition(workflowRowToDefinition(wf)),
      createdById: session.user.id,
    });

    if (result.reason === "not-found") {
      return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    }
    if (result.reason === "unchanged") {
      return NextResponse.json({ success: true, versioned: false, version: null, reason: "unchanged" });
    }

    return NextResponse.json({ success: true, versioned: true, version: result.created });
  } catch (err) {
    logError("Failed to create workflow version", {
      workflowId,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ success: false, error: "Unable to create version" }, { status: 500 });
  }
}