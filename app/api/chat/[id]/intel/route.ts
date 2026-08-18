import { NextResponse } from "next/server";
import { getAgricultureIntel } from "@/lib/agriculture";

/**
 * Per-chat Agriculture Intelligence endpoint.
 *
 * GET /api/chat/[id]/intel?query=...&location=...&crop=...&soilType=...&irrigationDayOffset=...
 *
 * `[id]` is the chat session id. Context is derived from the supplied query/params
 * (the handler can be extended later to pull the conversation's prior
 * location/crop context from storage). Returns the same trust-labelled agriculture
 * decision-support payload as `/api/agriculture/intel` so the chat UI can render
 * DATA / PREDICTION / AI-REASONING / RECOMMENDATION / FACT sections in-chat.
 * It never fabricates live data.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const query = url.searchParams.get("query") ?? undefined;
  const location = url.searchParams.get("location") ?? undefined;
  const crop = url.searchParams.get("crop") ?? undefined;
  const soilType = url.searchParams.get("soilType") ?? undefined;
  const dayOffsetRaw = url.searchParams.get("irrigationDayOffset");

  try {
    const intel = await getAgricultureIntel({
      query,
      location,
      crop,
      irrigationDayOffset: dayOffsetRaw ? Number(dayOffsetRaw) : undefined,
      farmerContext: soilType ? { soilType } : undefined,
    });
    return NextResponse.json({ success: true, intel });
  } catch (error) {
    console.error("Agriculture chat-intel error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Agriculture intelligence failed",
      },
      { status: 500 },
    );
  }
}
