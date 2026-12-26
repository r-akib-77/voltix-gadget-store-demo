/**
 * Thin JSON client for the admin API. Every endpoint returns
 * `{ data }` or `{ error: { code, message, details? } }`.
 */

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(body: ApiErrorBody, status: number) {
    super(body.message);
    this.code = body.code;
    this.status = status;
    this.details = body.details;
  }
}

export async function api<T>(
  input: string,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...init?.headers,
    },
  });

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const err = (body as { error?: ApiErrorBody } | null)?.error ?? {
      code: "INTERNAL_ERROR",
      message: `Request failed (${response.status}).`,
    };
    throw new ApiError(err, response.status);
  }
  const data = (body as { data?: unknown } | null)?.data;
  return data as T;
}

export type { ApiErrorBody as ApiErrorShape };
