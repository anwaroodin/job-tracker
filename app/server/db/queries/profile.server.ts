import { eq } from "drizzle-orm";
import type { Db } from "../client.server";
import { profile } from "../schema";
import { cleanConfirmations } from "../../cv/clean";
import type { Confirmation } from "~/types/cv";
import type { ProfileForm } from "~/types/profile";

const nowIso = () => new Date().toISOString();

const EMPTY_PROFILE: ProfileForm = {
  personal: {
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    address: {
      line1: "",
      line2: "",
      city: "",
      county: "",
      postcode: "",
      country: "",
    },
    linkedin: "",
    github: "",
    portfolio: "",
  },
  eligibility: {
    rightToWork: true,
    requiresSponsorship: false,
    noticePeriod: "",
    availableImmediately: true,
    salary: "",
  },
};

export async function getProfile(db: Db, userId: string): Promise<ProfileForm> {
  const rows = await db
    .select({
      firstName: profile.firstName,
      lastName: profile.lastName,
      contactEmail: profile.contactEmail,
      phone: profile.phone,
      addressJson: profile.addressJson,
      linkedinUrl: profile.linkedinUrl,
      githubUrl: profile.githubUrl,
      portfolioUrl: profile.portfolioUrl,
      eligibilityJson: profile.eligibilityJson,
    })
    .from(profile)
    .where(eq(profile.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row) return EMPTY_PROFILE;

  const parse = <T>(s: string | null, fallback: T): T => {
    if (!s) return fallback;
    try {
      return { ...fallback, ...JSON.parse(s) };
    } catch {
      return fallback;
    }
  };

  return {
    personal: {
      firstName: row.firstName ?? "",
      lastName: row.lastName ?? "",
      email: row.contactEmail ?? "",
      phone: row.phone ?? "",
      address: parse(row.addressJson, EMPTY_PROFILE.personal.address),
      linkedin: row.linkedinUrl ?? "",
      github: row.githubUrl ?? "",
      portfolio: row.portfolioUrl ?? "",
    },
    eligibility: parse(row.eligibilityJson, EMPTY_PROFILE.eligibility),
  };
}

export async function saveProfile(db: Db, userId: string, form: ProfileForm) {
  const row = {
    userId,
    firstName: form.personal.firstName || null,
    lastName: form.personal.lastName || null,
    contactEmail: form.personal.email || null,
    phone: form.personal.phone || null,
    addressJson: JSON.stringify(form.personal.address ?? {}),
    linkedinUrl: form.personal.linkedin || null,
    githubUrl: form.personal.github || null,
    portfolioUrl: form.personal.portfolio || null,
    eligibilityJson: JSON.stringify(form.eligibility ?? {}),
    updatedAt: nowIso(),
  };
  await db
    .insert(profile)
    .values(row)
    .onConflictDoUpdate({ target: profile.userId, set: row });
}

function saveProfileField(db: Db, userId: string, field: Partial<typeof profile.$inferInsert>) {
  const set = { ...field, updatedAt: nowIso() };
  return db
    .insert(profile)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: profile.userId, set });
}

export async function getAnswers(db: Db, userId: string): Promise<Confirmation[]> {
  const [row] = await db.select({ json: profile.cvAnswersJson }).from(profile).where(eq(profile.userId, userId)).limit(1);
  try {
    return cleanConfirmations(JSON.parse(row?.json ?? "[]"));
  } catch {
    return [];
  }
}

export function saveAnswers(db: Db, userId: string, confirmed: Confirmation[]) {
  return saveProfileField(db, userId, { cvAnswersJson: JSON.stringify(confirmed) });
}

export async function getStories(db: Db, userId: string) {
  const [row] = await db.select({ json: profile.storiesJson }).from(profile).where(eq(profile.userId, userId)).limit(1);
  return row?.json ?? null;
}

export function saveStories(db: Db, userId: string, json: string) {
  const set = { storiesJson: json, updatedAt: nowIso() };
  return db
    .insert(profile)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: profile.userId, set });
}
