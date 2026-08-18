import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/**
 * Standardized auth guard for route handlers.
 *
 * Returns the authenticated user id, or `null` when there is no valid session.
 * Use it at the top of every admin / chat / conversation / workflow route so
 * authorization is consistent and a missing session is never silently allowed.
 */
export async function requireUserId(): Promise<string | null> {
  try {
    const session = await getServerSession(authOptions);
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}