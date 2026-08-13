import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { logError } from "@/lib/logger";
import { queueUploadedDocuments, type UploadCandidate } from "@/lib/knowledge/upload";

/**
 * Admin Knowledge Upload API — Phase 14.1 (Production queue-based upload).
 *
 * POST /api/admin/knowledge/uploads -> validate, persist and QUEUE documents.
 *
 * Accepts multipart/form-data with a `files` field (one or more files) and an
 * optional `category` field. Each file is validated (PDF/DOCX/TXT/Markdown,
 * ≤ 20 MB), saved into the persistent knowledge storage, recorded as document
 * metadata in PostgreSQL, and linked to a queued `IngestionJob` (`type:
 * "upload"`). Documents are NOT processed here — chunking/embedding is deferred
 * to the queue processor (future phase).
 *
 * All endpoints require an authenticated session.
 */

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch (error) {
    logError("Knowledge upload: invalid request body", {
      userId: session.user.id,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: "Invalid upload request" }, { status: 400 });
  }

  const files = formData.getAll("files").filter((entry): entry is File => entry instanceof File);
  const category = (formData.get("category")?.toString() ?? "").trim();

  if (files.length === 0) {
    return NextResponse.json({ success: false, error: "No files provided" }, { status: 400 });
  }

  try {
    const result = await queueUploadedDocuments({
      files: files as UploadCandidate[],
      category: category || "governance",
      userId: session.user.id,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    logError("Knowledge upload failed", {
      userId: session.user.id,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: "Upload failed" }, { status: 500 });
  }
}