import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "../client.server";
import { apiKey } from "../schema";

export type ApiScope = "read" | "write";

export function listApiKeys(db: Db, userId: string) {
  return db
    .select({ id: apiKey.id, name: apiKey.name, hint: apiKey.hint, scope: apiKey.scope, lastUsedAt: apiKey.lastUsedAt, createdAt: apiKey.createdAt })
    .from(apiKey)
    .where(eq(apiKey.userId, userId))
    .orderBy(desc(apiKey.createdAt));
}

export type ApiKeyRow = Awaited<ReturnType<typeof listApiKeys>>[number];

export async function countApiKeys(db: Db, userId: string) {
  const [row] = await db.select({ n: sql<number>`count(*)` }).from(apiKey).where(eq(apiKey.userId, userId));
  return row?.n ?? 0;
}

export function insertApiKey(db: Db, row: { userId: string; name: string; hint: string; tokenHash: string; scope: ApiScope }) {
  return db.insert(apiKey).values({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...row });
}

export function deleteApiKey(db: Db, userId: string, id: string) {
  return db.delete(apiKey).where(and(eq(apiKey.id, id), eq(apiKey.userId, userId)));
}

export async function apiKeyByHash(db: Db, tokenHash: string) {
  const [row] = await db
    .select({ id: apiKey.id, userId: apiKey.userId, scope: apiKey.scope })
    .from(apiKey)
    .where(eq(apiKey.tokenHash, tokenHash))
    .limit(1);
  return row ?? null;
}

export function touchApiKey(db: Db, id: string, now: string, staleBefore: string) {
  return db
    .update(apiKey)
    .set({ lastUsedAt: now })
    .where(and(eq(apiKey.id, id), or(isNull(apiKey.lastUsedAt), lt(apiKey.lastUsedAt, staleBefore))));
}
