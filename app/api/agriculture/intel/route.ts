import { NextResponse } from "next/server";
import { getAgricultureIntel } from "@/lib/agriculture";

/**
 * Agriculture Intelligence API.
 *
 * POST body or query params:
 *   query?             original farmer question (auto-detects location/crop)
 *   location?          explicit city/district
 *   crop?              explicit crop
 *   soilType?          soil type
 *   farmerContext?     JSON object (optional structured context)
 *   irrigationDayOffset? forecast day for irrigation advice (default 1 = tomorrow)
 *
 * Returns a full, trust-labelled agriculture decision-support payload
 * (weather, irrigation, crop suitability, pests, yield estimate, market,
 * schemes, alerts). Works for both the Agriculture dashboard and the chat.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const query = url.searchParams.get("query") ?? undefined;
  const location = url.searchParams.get("location") ?? undefined;
  const crop = url.searchParams.get("crop") ?? undefined;
  const soilType = url.searchParams.get("soilType") ?? undefined;
  const dayOffsetRaw = url.searchParams.get("irrigationDayOffset");

  return run({
    query,
    location,
    crop,
    soilType,
    irrigationDayOffset: dayOffsetRaw ? Number(dayOffsetRaw) : undefined,
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return run({
    query: typeof body.query === "string" ? body.query : undefined,
    location: typeof body.location === "string" ? body.location : undefined,
    crop: typeof body.crop === "string" ? body.crop : undefined,
    soilType: typeof body.soilType === "string" ? body.soilType : undefined,
    farmerContext:
      body.farmerContext && typeof body.farmerContext === "object"
        ? body.farmerContext
        : undefined,
    irrigationDayOffset:
      typeof body.irrigationDayOffset === "number"
        ? body.irrigationDayOffset
        : undefined,
  });
}

async function run(input: {
  query?: string;
  location?: string;
  crop?: string;
  soilType?: string;
  farmerContext?: unknown;
  irrigationDayOffset?: number;
}) {
  try {
    const farmerContext =
      input.farmerContext && typeof input.farmerContext === "object"
        ? (input.farmerContext as Record<string, unknown>)
        : undefined;

    const intel = await getAgricultureIntel({
      query: input.query,
      location: input.location,
      crop: input.crop,
      irrigationDayOffset: input.irrigationDayOffset,
      farmerContext: farmerContext
        ? {
            ...(typeof farmerContext === "object" ? farmerContext : {}),
            soilType:
              input.soilType ??
              (typeof farmerContext.soilType === "string"
                ? farmerContext.soilType
                : undefined),
          }
        : input.soilType
          ? { soilType: input.soilType }
          : undefined,
    });

    return NextResponse.json({ success: true, intel });
  } catch (error) {
    console.error("Agriculture intel error:", error);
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
