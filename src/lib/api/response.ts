import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION_ERROR: 422,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ data }, init);
}

export function fail(code: ErrorCode, message: string, details?: unknown): NextResponse {
  return NextResponse.json({ error: { code, message, details } }, { status: STATUS[code] });
}

export function failStatus(status: number, code: ErrorCode, message: string, details?: unknown): NextResponse {
  return NextResponse.json({ error: { code, message, details } }, { status });
}

/** Parse and validate a JSON body with Zod, returning a typed result or a 422 response. */
export async function parseBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<{ data: T } | { response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { response: fail("BAD_REQUEST", "Request body must be valid JSON.") };
  }
  try {
    return { data: schema.parse(raw) };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        response: fail(
          "VALIDATION_ERROR",
          "Some fields are invalid.",
          error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))
        ),
      };
    }
    throw error;
  }
}

export function parsePagination(url: URL, defaults = { page: 1, limit: 10, maxLimit: 100 }) {
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "", 10) || defaults.page);
  const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "", 10) || defaults.limit;
  const limit = Math.min(defaults.maxLimit, Math.max(1, rawLimit));
  return { page, limit, offset: (page - 1) * limit };
}
