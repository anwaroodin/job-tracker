import type { Db } from "../db/client.server";
import { apiKeyByHash, countApiKeys, insertApiKey, touchApiKey, type ApiScope } from "../db/queries/api-keys.server";
import { randomToken, sha256 } from "../hash.server";

export const MAX_API_KEYS = 10;
const TOKEN = /^Bearer (jt_[A-Za-z0-9_-]{43})$/;
const TOUCH_EVERY_MS = 3_600_000;

export interface ApiCaller {
  keyId: string;
  userId: string;
  scope: ApiScope;
}

export const apiScope = (value: unknown): ApiScope => (value === "write" ? "write" : "read");

export async function createApiKey(db: Db, userId: string, name: string, scope: ApiScope) {
  if ((await countApiKeys(db, userId)) >= MAX_API_KEYS) return { error: `You can have up to ${MAX_API_KEYS} keys. Revoke one first.` };
  const token = `jt_${randomToken()}`;
  await insertApiKey(db, { userId, name, scope, hint: `${token.slice(0, 7)}…${token.slice(-4)}`, tokenHash: await sha256(token) });
  return { token };
}

export async function apiCaller(db: Db, authorization: string | null): Promise<ApiCaller | null> {
  const token = TOKEN.exec(authorization ?? "")?.[1];
  if (!token) return null;
  const key = await apiKeyByHash(db, await sha256(token));
  if (!key) return null;
  const now = Date.now();
  await touchApiKey(db, key.id, new Date(now).toISOString(), new Date(now - TOUCH_EVERY_MS).toISOString());
  return { keyId: key.id, userId: key.userId, scope: key.scope };
}
