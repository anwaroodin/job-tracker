import type { Db } from "~/server/db/client.server";
import { getApplication } from "~/server/db/queries/applications.server";
import { getMasterCv } from "~/server/db/queries/master-cv.server";
import { getProfile } from "~/server/db/queries/profile.server";
import { liveShareLink, putShareLink } from "~/server/db/queries/share-links.server";
import { latestTailoredCv } from "~/server/db/queries/tailored-cv.server";
import { personFor, pdfCv } from "~/lib/cv";
import { DEFAULT_SHARE_DAYS, SHARE_DAYS } from "~/lib/share";

export const PRIVATE_HEADERS = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const shareDays = (value: unknown) => SHARE_DAYS.find((d) => String(d) === value) ?? DEFAULT_SHARE_DAYS;
export const expiryIn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Replaces any earlier link for the application, so the old URL stops working. Only the hash is stored. */
export async function createShareLink(db: Db, userId: string, applicationId: string, days: number, includeCv: boolean) {
  const token = newToken();
  await putShareLink(db, { userId, applicationId, tokenHash: await sha256(token), includeCv, expiresAt: expiryIn(days) });
  return token;
}

type ShareSource = { userId: string; applicationId: string; includeCv: boolean; expiresAt: string; account: { name: string | null; email: string } };

async function shareView(db: Db, link: ShareSource) {
  const row = await getApplication(db, link.userId, link.applicationId);
  if (!row) return null;
  const [tailored, profile, master] = await Promise.all([
    link.includeCv ? latestTailoredCv(db, link.userId, link.applicationId) : null,
    link.includeCv ? getProfile(db, link.userId) : null,
    link.includeCv ? getMasterCv(db, link.userId, row.cvId) : null,
  ]);
  const { company, role, location, workType, url, description, logoUrl, employmentType, postedAt, applicants } = row;
  return {
    job: { company, role, location, workType, url, description, logoUrl, employmentType, postedAt, applicants },
    expiresAt: link.expiresAt,
    cv: tailored && profile ? pdfCv(personFor(profile.personal, link.account), tailored.cv, master?.design) : null,
  };
}

export async function sharedApplication(db: Db, token: string) {
  if (!TOKEN_PATTERN.test(token)) return null;
  const link = await liveShareLink(db, await sha256(token), new Date().toISOString());
  return link ? shareView(db, link) : null;
}
