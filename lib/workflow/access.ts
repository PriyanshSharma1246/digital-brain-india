import { prisma } from "@/lib/prisma";

export type WorkflowAccessCheck = "not-found" | "forbidden" | "ok";

/**
 * Phase 12.5 — ownership guard for workflow APIs.
 *
 * Workflows are private to their owner (POST /api/workflows sets
 * `ownerId = session.user.id`). Every id-scoped workflow route must verify the
 * session user owns the workflow before reading, mutating, running, scheduling
 * or versioning it. Returns:
 *   - "not-found"  the workflow id does not exist,
 *   - "forbidden"  the workflow exists but belongs to another user,
 *   - "ok"         the session user owns the workflow.
 */
export async function checkWorkflowAccess(
  workflowId: string,
  userId: string
): Promise<WorkflowAccessCheck> {
  const row = await prisma.workflow.findUnique({
    where: { id: workflowId },
    select: { id: true, ownerId: true },
  });
  if (!row) return "not-found";
  return row.ownerId === userId ? "ok" : "forbidden";
}