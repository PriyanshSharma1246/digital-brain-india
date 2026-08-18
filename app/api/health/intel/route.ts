import { NextResponse } from "next/server";
import { getHealthIntel } from "@/lib/health";

/**
 * Healthcare Intelligence API.
 *
 * GET query params or POST body:
 *   query?      original health question (auto-detects intent/location)
 *   location?   explicit city/district
 *
 * Returns a full, trust-labelled healthcare intelligence payload
 * (disease information, public health, schemes, emergency guidance,
 * nearby healthcare availability). Works for both the Healthcare dashboard
 * and the chat.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  return run({
    query: url.searchParams.get("query") ?? undefined,
    location: url.searchParams.get("location") ?? undefined,
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return run({
    query: typeof body.query === "string" ? body.query : undefined,
    location: typeof body.location === "string" ? body.location : undefined,
  });
}

async function run(input: { query?: string; location?: string }) {
  try {
    const intel = await getHealthIntel(input);
    return NextResponse.json({ success: true, intel });
  } catch (error) {
    console.error("Health intel error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Healthcare intelligence failed",
      },
      { status: 500 },
    );
  }
}
