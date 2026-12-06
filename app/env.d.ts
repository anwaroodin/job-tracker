/**
 * Secrets set with `wrangler secret put` don't land in worker-configuration.d.ts.
 * Declare them here so `env.SECRET_NAME` type-checks in loaders and actions.
 * Bindings (DB, CVS, SESSIONS, ASSETS) and non-secret vars (APP_URL) come
 * from wrangler's generated file automatically.
 */
import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";

declare global {
  interface Env {
    OAUTH_PROVIDER: OAuthHelpers;
    // Secrets — set with `wrangler secret put <NAME>`
    SESSION_SECRET: string;
    GOOGLE_CLIENT_ID: string;
    GOOGLE_CLIENT_SECRET: string;
    // Optional: classifies emails with Jev when set, otherwise the regex classifier is used
    TYPESAFE_API_KEY?: string;
    // Optional: "regex" turns Jev off even when TYPESAFE_API_KEY is set
    EMAIL_CLASSIFIER?: "jev" | "regex";
    // Optional: Logo.dev publishable key, looks up company logos by name
    LOGO_DEV_TOKEN?: string;
    SMTP_CHECKER_URL?: string;
    SMTP_CHECKER_SECRET?: string;
    GENERECT_API_KEY?: string;
    BRAVE_SEARCH_API_KEY?: string;
    BRAVE_MONTHLY_BUDGET_USD?: string;
    GENERECT_MONTHLY_BUDGET_USD?: string;
    SYNC_HOURS?: string;
    SYNC_TIMEZONE?: string;
  }
}

export {};
