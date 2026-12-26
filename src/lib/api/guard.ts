import { NextResponse } from "next/server";
import { fail } from "@/lib/api/response";
import { getSessionUser, type AdminUser, type AdminRole } from "@/lib/auth/session";

/**
 * Guard an admin API handler. Requires a valid session AND a same-origin
 * `Origin` on state-changing requests (CSRF defence on top of SameSite=Lax).
 */
export async function requireAdmin(
  request: Request,
  options: { roles?: AdminRole[] } = {}
): Promise<{ user: AdminUser } | { response: NextResponse }> {
  const user = await getSessionUser();
  if (!user) return { response: fail("UNAUTHORIZED", "Sign in to continue.") };
  if (options.roles && !options.roles.includes(user.role)) {
    return { response: fail("FORBIDDEN", "You do not have permission to do that.") };
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (origin) {
      const host = request.headers.get("host");
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = "";
      }
      if (!host || originHost !== host) {
        return { response: fail("FORBIDDEN", "Cross-origin request blocked.") };
      }
    }
  }
  return { user };
}
