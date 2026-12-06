import { accessOf } from "./scopes";

type GrantMetadata = { clientName?: string; clientDomain?: string | null } | null;

export async function connectedApps(env: Env, userId: string) {
  const { items } = await env.OAUTH_PROVIDER.listUserGrants(userId);
  return items
    .map((grant) => {
      const metadata = grant.metadata as GrantMetadata;
      return {
        id: grant.id,
        clientName: metadata?.clientName ?? grant.clientId,
        clientDomain: metadata?.clientDomain ?? null,
        access: accessOf(grant.scope),
        createdAt: new Date(grant.createdAt * 1000).toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const disconnectApp = (env: Env, userId: string, grantId: string) => env.OAUTH_PROVIDER.revokeGrant(grantId, userId);
