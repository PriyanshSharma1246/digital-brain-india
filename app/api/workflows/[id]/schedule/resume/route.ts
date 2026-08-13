import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { resumeSchedule } from "@/lib/workflow/scheduler";
import { checkWorkflowAccess } from "@/lib/workflow/access";
import { logError } from "@/lib/logger";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const id = url.pathname.split("/").slice(-3, -2)[0];
  if (!id) return NextResponse.json({ success: false, error: "Missing workflow id" }, { status: 400 });

  const access = await checkWorkflowAccess(id, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  try {
    const schedule = await resumeSchedule(id);
    return NextResponse.json({ success: true, schedule });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logError("Failed to resume schedule", { workflowId: id, error: message });
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
