import { NextResponse, type NextRequest } from "next/server";

/**
 * Phase 15 — lightweight request observability middleware.
 *
 * Logs non-sensitive request metadata (method + path) in production so deploy
 * and request activity can be correlated. It NEVER logs bodies, headers,
 * query strings, or user data, and it never mutates the request/response.
 */
export function middleware(request: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    const { pathname } = request.nextUrl;
    console.log(
      JSON.stringify({
        level: "info",
        message: "http-request",
        context: { method: request.method, path: pathname },
      })
    );
  }
  return NextResponse.next();
}

export const config = {
  // Run on API + page routes; skip Next static assets and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};