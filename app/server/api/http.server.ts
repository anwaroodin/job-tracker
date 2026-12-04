import { getDb, type Db } from "../db/client.server";
import { apiCaller, type ApiCaller } from "./keys.server";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message = code,
  ) {
    super(message);
  }
}

export const apiJson = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

const crossSite = (request: Request) => {
  const origin = request.headers.get("Origin");
  return !!origin && origin !== new URL(request.url).origin;
};

export async function rateLimit(env: Env, key: string) {
  const limit = await env.API_RATE_LIMIT?.limit({ key });
  if (limit && !limit.success) throw new ApiError(429, "rate_limited", "Too many requests. Slow down and try again in a minute.");
}

export async function guardedApi(request: Request, run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) return apiJson({ error: error.code, message: error.message }, error.status);
    console.error(`${request.method} ${new URL(request.url).pathname} failed`, error);
    return apiJson({ error: "server_error" }, 500);
  }
}

export function withApiKey(request: Request, env: Env, run: (caller: ApiCaller, db: Db) => Promise<Response>) {
  return guardedApi(request, async () => {
    if (crossSite(request)) throw new ApiError(403, "forbidden_origin", "Browsers can't call this API from other sites.");
    const db = getDb(env.DB);
    const caller = await apiCaller(db, request.headers.get("Authorization"));
    if (!caller) {
      return apiJson({ error: "invalid_api_key", message: "Send a j*b API key as `Authorization: Bearer jt_…`. Create one in Settings." }, 401, { "www-authenticate": 'Bearer realm="j*b"' });
    }
    await rateLimit(env, caller.keyId);
    return run(caller, db);
  });
}

export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  if (request.method === "GET" || request.method === "HEAD") return {};
  const raw = await request.text();
  if (!raw.trim()) return {};
  if (!request.headers.get("content-type")?.includes("application/json")) throw new ApiError(415, "unsupported_media_type", "Send a JSON body.");
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {}
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "invalid_json", "The body must be a JSON object.");
  return body as Record<string, unknown>;
}
