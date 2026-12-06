import { describe, expect, it } from "vitest";
import { mcpHandler } from "~/server/api/mcp.server";

const rpc = (body: unknown) => new Request("https://j0b.test/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const ctx = (scope: string[]) => ({ props: { userId: "user-1" }, auth: { token: "t", audience: "https://j0b.test/mcp", scope } }) as unknown as ExecutionContext;
const env = {} as Env;

describe("MCP over OAuth", () => {
  it("speaks JSON-RPC, filters tools by scope and asks to step up for writes", async () => {
    const init = await mcpHandler.fetch(rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }), env, ctx(["mcp:read"]));
    expect(await init.json()).toMatchObject({ id: 1, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} } } });

    expect((await mcpHandler.fetch(rpc({ jsonrpc: "2.0", method: "notifications/initialized" }), env, ctx(["mcp:read"]))).status).toBe(202);

    const names = async (scope: string[]) => {
      const res = await mcpHandler.fetch(rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }), env, ctx(scope));
      return ((await res.json()) as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name);
    };
    expect(await names(["mcp:read"])).not.toContain("track_job");
    expect(await names(["mcp:read", "mcp:write"])).toContain("track_job");

    const write = await mcpHandler.fetch(rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "track_job", arguments: { company: "A", role: "B" } } }), env, ctx(["mcp:read"]));
    expect(write.status).toBe(403);
    expect(write.headers.get("www-authenticate")).toContain('scope="mcp:read mcp:write"');

    const bad = await mcpHandler.fetch(new Request("https://j0b.test/mcp", { method: "POST", body: "{" }), env, ctx(["mcp:read"]));
    expect(await bad.json()).toMatchObject({ error: { code: -32700 } });
    expect((await mcpHandler.fetch(new Request("https://j0b.test/mcp"), env, ctx(["mcp:read"]))).status).toBe(405);
  });
});
