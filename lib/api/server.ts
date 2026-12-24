import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getApiEnv } from "@/lib/env";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type ApiFetchOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  redirectOnUnauthorized?: boolean;
};

async function readError(response: Response): Promise<{ message: string; code?: string }> {
  try {
    const data = (await response.json()) as { error?: { message?: string; code?: string }; message?: string };
    return {
      message: data.error?.message ?? data.message ?? `Request failed (${response.status})`,
      code: data.error?.code,
    };
  } catch {
    return { message: `Request failed (${response.status})` };
  }
}

function applySetCookie(cookieStore: ReturnType<typeof cookies>, setCookieHeader: string | null) {
  if (!setCookieHeader) return;
  // Fastify Serializes multiple cookies as a single comma+space separated header.
  for (const part of setCookieHeader.split(/,(?=\s*[A-Za-z0-9_-]+=)/)) {
    const [pair, ...attrs] = part.split(";").map((s) => s.trim());
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    const name = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    const options: Record<string, string | number | boolean> = {};
    for (const attr of attrs) {
      const aEq = attr.indexOf("=");
      const key = (aEq >= 0 ? attr.slice(0, aEq) : attr).toLowerCase();
      const val = aEq >= 0 ? attr.slice(aEq + 1) : "";
      if (key === "httponly") options.httpOnly = true;
      else if (key === "secure") options.secure = true;
      else if (key === "samesite") options.sameSite = val.toLowerCase() as "lax" | "strict" | "none";
      else if (key === "path") options.path = val;
      else if (key === "domain") options.domain = val;
      else if (key === "max-age") options.maxAge = Number(val);
    }
    try {
      if (options.maxAge === 0 || value === "") {
        cookieStore.delete(name);
      } else {
        // Next 14 cookies().set accepts a subset; cast to keep compatibility with httpOnly/secure/sameSite options.
        cookieStore.set(name, value, options as Parameters<ReturnType<typeof cookies>["set"]>[2]);
      }
    } catch {
      // Server Components cannot set cookies; login/signup call apiFetch from Server Actions.
    }
  }
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { apiOrigin } = getApiEnv();
  const cookieStore = cookies();
  const cookieHeader = cookieStore.toString();

  const headers = new Headers(options.headers);
  if (cookieHeader) headers.set("cookie", cookieHeader);
  if (options.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const response = await fetch(`${apiOrigin}${path}`, {
    ...options,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  applySetCookie(cookieStore, response.headers.get("set-cookie"));

  if (response.status === 401 && options.redirectOnUnauthorized) {
    // Invalid/expired session: clear cookie and redirect to login.
    // cookies().delete() is allowed in Server Actions/Route Handlers; in RSC it throws.
    try {
      cookieStore.delete("clan_session");
    } catch {
      redirect("/auth/clear");
    }
    redirect("/login");
  }

  if (!response.ok) {
    const err = await readError(response);
    throw new ApiError(response.status, err.message, err.code);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}
