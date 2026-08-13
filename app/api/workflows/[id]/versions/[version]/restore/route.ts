import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getWorkflowVersion, restoreWorkflowVersion } from "@/lib/workflow/versioning";
import { logError } from "@/lib/logger";
import { checkWorkflowAccess } from "@/lib/workflow/access";

/**
 * Phase 13.1 — restore a workflow version snapshot.
 *
 *   POST /api/workflows/[id]/versions/[version]/restore
 *
 * Replaces the live nodes/edges with the snapshot content and appends a new
 * version of record ("Restored from vN") so history stays append-only.
 */

/** Extracts [id] and [version] from /api/workflows/[id]/versions/[version]/restore. */
function getIds(req: Request): { workflowId: string | null; version: string | null } {
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  // ["api", "workflows", "<id>", "versions", "<version>", "restore"]
  return { workflowId: parts[2] ?? null, version: parts[4] ?? null };
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { workflowId, version } = getIds(req);
  if (!workflowId || !version) return NextResponse.json({ success: false, error: "Missing workflow or version id" }, { status: 400 });

  const access = await checkWorkflowAccess(workflowId, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  const versionNumber = Number.parseInt(version, 10);
  if (!Number.isInteger(versionNumber) || versionNumber < 1) {
    return NextResponse.json({ success: false, error: "Invalid version" }, { status: 400 });
  }

  try {
    const existing = await getWorkflowVersion(workflowId, versionNumber);
    if (!existing) return NextResponse.json({ success: false, error: "Version not found" }, { status: 404 });

    const created = await restoreWorkflowVersion(workflowId, versionNumber, session.user.id);
    return NextResponse.json({ success: true, version: created });
  } catch (err) {
    logError("Failed to restore workflow version", {
      workflowId,
      version,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ success: false, error: "Unable to restore version" }, { status: 500 });
  }
}