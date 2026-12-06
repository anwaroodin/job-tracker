import type { Route } from "./+types/v1";
import { apiJson, ApiError, jsonBody, withApiKey } from "~/server/api/http.server";
import { callTool, TOOLS, toolsFor } from "~/server/api/tools.server";
import { envContext } from "~/server/context.server";

const ROUTES: { method: string; path: string; tool: string }[] = [
  { method: "GET", path: "applications", tool: "list_applications" },
  { method: "POST", path: "applications", tool: "track_job" },
  { method: "GET", path: "applications/:id", tool: "get_application" },
  { method: "PATCH", path: "applications/:id", tool: "update_application" },
  { method: "POST", path: "applications/:id/jev-match", tool: "score_job_match" },
  { method: "GET", path: "stats", tool: "get_stats" },
  { method: "GET", path: "cvs", tool: "list_cvs" },
  { method: "GET", path: "cvs/:id", tool: "get_cv" },
  { method: "POST", path: "cvs/:id/jev-score", tool: "score_cv" },
];

function match(method: string, path: string) {
  const parts = path.split("/").filter(Boolean);
  for (const route of ROUTES) {
    const pattern = route.path.split("/");
    if (route.method !== method || pattern.length !== parts.length) continue;
    if (pattern.every((p, i) => p === ":id" || p === parts[i])) return { tool: route.tool, id: parts[pattern.indexOf(":id")] };
  }
  return null;
}

async function handle({ request, context, params }: Route.LoaderArgs | Route.ActionArgs) {
  const env = context.get(envContext);
  return withApiKey(request, env, async (caller, db) => {
    const path = params["*"] ?? "";
    if (!path && request.method === "GET") {
      const allowed = new Set(toolsFor(caller.scope).map((t) => t.name));
      const endpoints = ROUTES.filter((r) => allowed.has(r.tool)).map((r) => ({ method: r.method, path: `/api/v1/${r.path}`, description: TOOLS.find((t) => t.name === r.tool)?.description }));
      return apiJson({ scope: caller.scope, endpoints, mcp: "/mcp" });
    }
    const route = match(request.method, path);
    if (!route) throw new ApiError(404, "not_found", "No such endpoint. GET /api/v1 lists them.");
    const query = Object.fromEntries(new URL(request.url).searchParams);
    const args = { ...query, ...(await jsonBody(request)), ...(route.id ? { id: route.id } : {}) };
    return apiJson(await callTool({ env, db, userId: caller.userId }, caller.scope, route.tool, args));
  });
}

export const loader = (args: Route.LoaderArgs) => handle(args);
export const action = (args: Route.ActionArgs) => handle(args);
