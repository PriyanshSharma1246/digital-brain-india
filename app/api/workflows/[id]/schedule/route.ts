import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  createSchedule,
  getSchedule,
  updateSchedule,
  deleteSchedule,
  type CreateScheduleInput,
  type UpdateScheduleInput,
} from "@/lib/workflow/scheduler";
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

  try {
    const schedule = await getSchedule(id);
    return NextResponse.json({ success: true, schedule });
  } catch (err) {
    logError("Failed to load schedule", { workflowId: id, error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ success: false, error: "Unable to load schedule" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const id = url.pathname.split("/").slice(-2, -1)[0];
  if (!id) return NextResponse.json({ success: false, error: "Missing workflow id" }, { status: 400 });

  const access = await checkWorkflowAccess(id, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  try {
    const body = (await req.json()) as Partial<CreateScheduleInput>;
    const schedule = await createSchedule({
      workflowId: id,
      type: body.type ?? "daily",
      cronExpression: body.cronExpression,
      startAt: body.startAt ?? new Date().toISOString(),
      timezone: body.timezone ?? "UTC",
    });
    return NextResponse.json({ success: true, schedule });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logError("Failed to create schedule", { workflowId: id, error: message });
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const id = url.pathname.split("/").slice(-2, -1)[0];
  if (!id) return NextResponse.json({ success: false, error: "Missing workflow id" }, { status: 400 });

  const access = await checkWorkflowAccess(id, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  try {
    const body = (await req.json()) as UpdateScheduleInput;
    const schedule = await updateSchedule(id, body);
    return NextResponse.json({ success: true, schedule });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logError("Failed to update schedule", { workflowId: id, error: message });
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const id = url.pathname.split("/").slice(-2, -1)[0];
  if (!id) return NextResponse.json({ success: false, error: "Missing workflow id" }, { status: 400 });

  const access = await checkWorkflowAccess(id, session.user.id);
  if (access === "not-found") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

  try {
    await deleteSchedule(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    logError("Failed to delete schedule", { workflowId: id, error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ success: false, error: "Unable to delete schedule" }, { status: 500 });
  }
}
