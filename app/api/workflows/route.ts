import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createWorkflowVersion, workflowRowToDefinition } from "@/lib/workflow/versioning";
import { logError } from "@/lib/logger";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  // Phase 12.5 — workflows are private to their owner. The list is always
  // scoped to the session user so it is impossible to enumerate other users'
  // workflows via the `owner` query parameter.
  const items = await prisma.workflow.findMany({
    where: { ownerId: session.user.id },
    include: { nodes: true, edges: true },
  });
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { name, description, nodes, edges } = body;
    if (!name || typeof name !== "string") return NextResponse.json({ success: false, error: "Missing name" }, { status: 400 });

    const wf = await prisma.workflow.create({
      data: {
        name,
        description: description ?? "",
        ownerId: session.user.id,
        nodes: { create: nodes ?? [] },
        edges: { create: edges ?? [] },
      },
      include: { nodes: true, edges: true },
    });

    // Phase 13.1 — every workflow starts with an immutable v1 snapshot so the
    // invariant "Workflow.version always has a matching snapshot" holds from
    // creation.
    await createWorkflowVersion(wf.id, {
      name: wf.name,
      description: wf.description ?? null,
      message: "Initial version",
      definition: workflowRowToDefinition({ ...wf, version: 1 }),
      createdById: session.user.id,
    }).catch((snapshotErr) => {
      // The workflow already exists; a snapshot failure must not fail creation.
      logError("Initial workflow version snapshot failed", {
        workflowId: wf.id,
        error: snapshotErr instanceof Error ? snapshotErr.message : String(snapshotErr),
      });
    });

    return NextResponse.json({ success: true, workflow: { ...wf, version: 1 } });
  } catch (err) {
    logError("Workflow creation failed", { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ success: false, error: "Unable to create workflow" }, { status: 500 });
  }
}
