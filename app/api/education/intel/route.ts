import { NextResponse } from "next/server";
import { getEducationIntel } from "@/lib/education";

/** Education Intelligence API (GET + POST). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  return run({
    query: url.searchParams.get("query") ?? undefined,
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return run({
    query: typeof body.query === "string" ? body.query : undefined,
  });
}

async function run(input: { query?: string }) {
  try {
    const intel = await getEducationIntel(input);
    return NextResponse.json({ success: true, intel });
  } catch (error) {
    console.error("Education intel error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Education intelligence failed",
      },
      { status: 500 },
    );
  }
}