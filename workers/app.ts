import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { RouterContextProvider, createRequestHandler } from "react-router";
import * as build from "virtual:react-router/server-build";
import { mcpHandler } from "~/server/api/mcp.server";
import { sessionCookies } from "~/server/auth/session.server";
import { envContext, execContext } from "~/server/context.server";
import { syncGmail } from "~/server/gmail/sync/index.server";
import { enqueueGmailSyncs } from "~/server/gmail/sync/schedule.server";
import { READ_SCOPE, SCOPES } from "~/server/oauth/scopes";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const AUTH_PATH = "/api/auth/";
const EXTENSION_PATH = "/api/ext/";
const EXTENSION_ORIGIN = /^(chrome|moz)-extension:\/\//;

const requestHandler = createRequestHandler(build, import.meta.env.MODE);

const app = {
  async fetch(request, env, ctx) {
    if (isCrossOriginMutation(request)) return new Response("Forbidden", { status: 403 });
    const context = new RouterContextProvider();
    context.set(envContext, env);
    context.set(execContext, ctx);
    const cookies: string[] = [];
    const response = await sessionCookies.run(cookies, () => requestHandler(request, context));
    if (!cookies.length) return response;
    const withCookies = new Response(response.body, response);
    for (const cookie of new Set(cookies)) withCookies.headers.append("Set-Cookie", cookie);
    return withCookies;
  },
} satisfies ExportedHandler<Env>;

const providers = new Map<string, OAuthProvider<Env>>();

function oauthProvider(origin: string) {
  let provider = providers.get(origin);
  if (!provider) {
    provider = new OAuthProvider<Env>({
      apiRoute: "/mcp",
      apiHandler: mcpHandler,
      defaultHandler: app,
      authorizeEndpoint: "/oauth/authorize",
      tokenEndpoint: "/oauth/token",
      clientRegistrationEndpoint: "/oauth/register",
      clientIdMetadataDocumentEnabled: true,
      scopesSupported: SCOPES,
      requiredScopes: [READ_SCOPE],
      resourceMetadata: { resource: `${origin}/mcp`, authorization_servers: [origin] },
    });
    providers.set(origin, provider);
  }
  return provider;
}

export default {
  fetch: (request, env, ctx) => oauthProvider(new URL(request.url).origin).fetch(request, env, ctx),
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(enqueueGmailSyncs(env));
  },
  async queue(batch, env) {
    for (const message of batch.messages) {
      const { userId } = message.body as { userId: string };
      try {
        await syncGmail(env, userId, "auto");
        message.ack();
      } catch (e) {
        console.error("queued gmail sync threw", userId, e);
        message.retry();
      }
    }
  },
} satisfies ExportedHandler<Env>;

function isCrossOriginMutation(request: Request) {
  if (SAFE_METHODS.has(request.method)) return false;
  const url = new URL(request.url);
  if (url.pathname.startsWith(AUTH_PATH)) return false;
  const origin = request.headers.get("Origin");
  if (origin === null || origin === url.origin) return false;
  // The session cookie is SameSite=None for the extension, so other websites
  // must not be able to post to its endpoints.
  return !(url.pathname.startsWith(EXTENSION_PATH) && EXTENSION_ORIGIN.test(origin));
}
