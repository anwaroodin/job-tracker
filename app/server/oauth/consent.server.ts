import { AuthorizationError, CimdFetchError, type AuthRequest, type OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import { redirect } from "react-router";
import { OFFLINE_SCOPE, READ_SCOPE, WRITE_SCOPE } from "./scopes";

export interface ConsentView {
  handle: string;
  clientName: string;
  clientDomain: string | null;
  redirectHost: string;
  redirectIsLoopback: boolean;
  wantsWrite: boolean;
}

export type ConsentPage = { consent: ConsentView; error?: never } | { error: string; consent?: never };

function failure(error: unknown): ConsentPage {
  if (error instanceof AuthorizationError && error.redirectTo) throw redirect(error.redirectTo);
  if (error instanceof AuthorizationError) return { error: error.description ?? "This sign-in link isn't valid. Start connecting again from the app." };
  if (error instanceof CimdFetchError) return { error: "This app couldn't be verified, so it can't connect." };
  throw error;
}

async function grant(oauth: OAuthHelpers, request: AuthRequest, userId: string, scope: string[]) {
  const { clientName, clientDomain } = await oauth.describeConsent(request);
  const { redirectTo } = await oauth.completeAuthorization({
    request,
    userId,
    metadata: { clientName, clientDomain: clientDomain ?? null },
    scope,
    props: { userId },
  });
  return redirectTo;
}

export async function startConsent(env: Env, request: Request): Promise<{ page: ConsentPage; headers?: Headers }> {
  const oauth = env.OAUTH_PROVIDER;
  try {
    const authRequest = await oauth.parseAuthRequest(request);
    const details = await oauth.describeConsent(authRequest);
    const { handle, headers } = await oauth.beginConsent(authRequest);
    const consent = {
      handle,
      clientName: details.clientName,
      clientDomain: details.clientDomain ?? null,
      redirectHost: details.redirectHost,
      redirectIsLoopback: details.redirectIsLoopback,
      wantsWrite: details.scope.includes(WRITE_SCOPE),
    };
    return { page: { consent }, headers };
  } catch (error) {
    return { page: failure(error) };
  }
}

export async function finishConsent(env: Env, request: Request, userId: string): Promise<Response | ConsentPage> {
  const oauth = env.OAUTH_PROVIDER;
  const form = await request.formData();
  const handle = String(form.get("handle") ?? "");
  try {
    if (form.get("decision") !== "allow") {
      const denied = await oauth.denyConsent(request, handle);
      return new Response(null, { status: 302, headers: denied.headers });
    }
    const scope = [READ_SCOPE, ...(form.get("write") === "on" ? [WRITE_SCOPE] : []), OFFLINE_SCOPE];
    const approved = await oauth.approveConsent(request, handle, { scope });
    approved.headers.set("Location", await grant(oauth, approved.request, userId, approved.request.scope));
    return new Response(null, { status: 302, headers: approved.headers });
  } catch (error) {
    return failure(error);
  }
}
