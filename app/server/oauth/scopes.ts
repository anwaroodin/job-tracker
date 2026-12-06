import type { ApiScope } from "../db/queries/api-keys.server";

export const READ_SCOPE = "mcp:read";
export const WRITE_SCOPE = "mcp:write";
export const OFFLINE_SCOPE = "offline_access";
export const SCOPES = [READ_SCOPE, WRITE_SCOPE, OFFLINE_SCOPE];

export const accessOf = (scope: string[]): ApiScope => (scope.includes(WRITE_SCOPE) ? "write" : "read");
