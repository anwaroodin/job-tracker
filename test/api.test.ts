import { describe, expect, it } from "vitest";
import { ApiError } from "~/server/api/http.server";
import { apiCaller, createApiKey } from "~/server/api/keys.server";
import { callTool, toolsFor } from "~/server/api/tools.server";
import { deleteApiKey, listApiKeys } from "~/server/db/queries/api-keys.server";
import { testDb, USER_ID } from "./db";

describe("agent API", () => {
  it("authenticates by key hash, enforces scope and runs tools", async () => {
    const { db } = testDb();
    const { token } = await createApiKey(db, USER_ID, "Agent", "read");
    if (!token) throw new Error("no token");
    const created = { token };
    const caller = await apiCaller(db, `Bearer ${created.token}`);
    expect(caller).toMatchObject({ userId: USER_ID, scope: "read" });
    expect(await apiCaller(db, `Bearer ${created.token.slice(0, -1)}x`)).toBeNull();
    expect(await apiCaller(db, created.token)).toBeNull();
    expect((await listApiKeys(db, USER_ID))[0]).toMatchObject({ hint: `${created.token.slice(0, 7)}…${created.token.slice(-4)}` });
    expect(JSON.stringify(await listApiKeys(db, USER_ID))).not.toContain(created.token);

    const ctx = { env: {} as Env, db, userId: USER_ID };
    expect(toolsFor("read").every((t) => t.scope === "read")).toBe(true);
    await expect(callTool(ctx, "read", "track_job", { company: "Acme", role: "Engineer" })).rejects.toMatchObject({ status: 403 });

    const tracked = (await callTool(ctx, "write", "track_job", { company: "Acme", role: "Engineer", notes: "Ref from Sam" })) as { application: { id: string; status: string; notes: string } };
    expect(tracked.application).toMatchObject({ status: "saved", notes: "Ref from Sam" });
    const id = tracked.application.id;

    await expect(callTool(ctx, "write", "update_application", { id, status: "hired" })).rejects.toBeInstanceOf(ApiError);
    await callTool(ctx, "write", "update_application", { id, status: "interview", starred: "true" });
    const list = await callTool(ctx, "read", "list_applications", { status: "interview", starred: true });
    expect(list).toMatchObject({ total: 1, applications: [{ id, status: "interview", starred: true }] });
    await expect(callTool(ctx, "read", "get_application", { id: "missing" })).rejects.toMatchObject({ status: 404 });
    await expect(callTool(ctx, "read", "get_cv", { id: "missing" })).rejects.toMatchObject({ status: 404 });
    await expect(callTool(ctx, "read", "nope", {})).rejects.toMatchObject({ code: "unknown_tool" });

    await deleteApiKey(db, USER_ID, caller!.keyId);
    expect(await apiCaller(db, `Bearer ${created.token}`)).toBeNull();
  });
});
