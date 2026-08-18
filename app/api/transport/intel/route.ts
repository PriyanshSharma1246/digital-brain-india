import { NextResponse } from "next/server";
import { getTransportIntel } from "@/lib/transport";

/** Transport Intelligence API (GET + POST). */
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
    const intel = await getTransportIntel(input);
    return NextResponse.json({ success: true, intel });
  } catch (error) {
    console.error("Transport intel error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Transport intelligence failed",
      },
      { status: 500 },
    );
  }
}