import { insufficientScope, type OAuthResourceContext } from "@cloudflare/workers-oauth-provider";
import { getDb } from "../db/client.server";
import { accessOf, READ_SCOPE, WRITE_SCOPE } from "../oauth/scopes";
import { apiJson, ApiError, guardedApi, rateLimit } from "./http.server";
import { callTool, toolsFor } from "./tools.server";

export interface McpProps {
  userId: string;
}

const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const INSTRUCTIONS =
  "j*b is the user's job-search tracker. Use list_applications to find jobs, get_application for the details, and update_application to record progress. Scoring tools spend the user's Jev budget, so only call them when asked.";

type Message = { id?: string | number | null; method?: string; params?: Record<string, unknown> };

const reply = (id: Message["id"], result: unknown) => apiJson({ jsonrpc: "2.0", id, result });
const fail = (id: Message["id"], code: number, message: string) => apiJson({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handle(request: Request, env: Env, { props, auth }: OAuthResourceContext<McpProps>) {
  if (request.method !== "POST") return apiJson({ error: "method_not_allowed", message: "POST JSON-RPC messages to this endpoint." }, 405, { allow: "POST" });
  await rateLimit(env, props.userId);
  const message: unknown = await request.json().catch(() => undefined);
  if (message === undefined) return fail(null, -32700, "The body isn't valid JSON.");
  if (!message || typeof message !== "object" || Array.isArray(message)) return fail(null, -32600, "Send one JSON-RPC message per request.");
  const { id, method, params = {} } = message as Message;
  if (id === undefined || !method) return new Response(null, { status: 202 });

  const access = accessOf(auth.scope);
  if (method === "initialize") {
    const asked = String(params.protocolVersion ?? "");
    return reply(id, {
      protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
      capabilities: { tools: {} },
      serverInfo: { name: "j0b", title: "j*b", version: "1.0.0" },
      instructions: INSTRUCTIONS,
    });
  }
  if (method === "ping") return reply(id, {});
  if (method === "tools/list") {
    const tools = toolsFor(access).map((t) => ({ name: t.name, description: t.description, inputSchema: t.input, annotations: { readOnlyHint: t.scope === "read" } }));
    return reply(id, { tools });
  }
  if (method === "tools/call") {
    const args = params.arguments && typeof params.arguments === "object" ? (params.arguments as Record<string, unknown>) : {};
    try {
      const result = await callTool({ env, db: getDb(env.DB), userId: props.userId }, access, String(params.name), args);
      return reply(id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === "insufficient_scope") return insufficientScope(auth, [READ_SCOPE, WRITE_SCOPE], error.message);
      return reply(id, { content: [{ type: "text", text: error.message }], isError: true });
    }
  }
  return fail(id, -32601, `Unknown method ${method}.`);
}

export const mcpHandler = {
  fetch: (request: Request, env: Env, ctx: ExecutionContext) => guardedApi(request, () => handle(request, env, ctx as OAuthResourceContext<McpProps>)),
};
