import { and, desc, eq, getTableColumns, gte, inArray, isNull, ne, notExists, sql, type SQL } from "drizzle-orm";
import { ANALYTICS_CACHE, invalidate, UNREAD_COUNTS_CACHE } from "../../cache.server";
import type { Db } from "../client.server";
import { application, emailLink, emailMessage, type NewApplication } from "../schema";

const nowIso = () => new Date().toISOString();

const { description: _description, notes: _notes, jdKeywordsJson: _keywords, researchJson: _research, prepJson: _prep, ...listColumns } = getTableColumns(application);

export function applicationRows(db: Db, userId: string) {
  return db
    .select(listColumns)
    .from(application)
    .where(eq(application.userId, userId))
    .orderBy(desc(application.appliedAt), desc(application.updatedAt));
}

export function applicationById(db: Db, userId: string, id: string) {
  return db
    .select()
    .from(application)
    .where(and(eq(application.id, id), eq(application.userId, userId)))
    .limit(1);
}

export async function getApplication(db: Db, userId: string, id: string) {
  const [row] = await applicationById(db, userId, id);
  return row ?? null;
}

export async function findRecentDuplicate(
  db: Db,
  userId: string,
  match: { url: string; company: string; role: string },
  sinceDays = 30,
) {
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString();
  const latestWhere = (condition: SQL) =>
    db
      .select()
      .from(application)
      .where(and(eq(application.userId, userId), condition, gte(application.appliedAt, since)))
      .orderBy(desc(application.appliedAt))
      .limit(1);
  const sameRole = latestWhere(
    sql`lower(${application.company}) = ${match.company.toLowerCase()} and lower(${application.role}) = ${match.role.toLowerCase()}`,
  );
  if (!match.url) return (await sameRole)[0] ?? null;
  const [[byUrl], [byRole]] = await db.batch([latestWhere(eq(application.url, match.url)), sameRole]);
  return byUrl ?? byRole ?? null;
}

export async function createApplication(
  db: Db,
  input: Omit<NewApplication, "appliedAt" | "updatedAt"> & {
    appliedAt?: string;
  },
) {
  const ts = nowIso();
  const row: NewApplication = {
    ...input,
    appliedAt: input.appliedAt ?? ts,
    updatedAt: ts,
  };
  const [created] = await db.insert(application).values(row).returning();
  await invalidate(ANALYTICS_CACHE, row.userId);
  return created;
}

export async function updateApplication(
  db: Db,
  userId: string,
  id: string,
  patch: Partial<NewApplication>,
) {
  const [updated] = await db
    .update(application)
    .set({ ...patch, updatedAt: nowIso() })
    .where(and(eq(application.id, id), eq(application.userId, userId)))
    .returning();
  await invalidate(ANALYTICS_CACHE, userId);
  return updated ?? null;
}

export async function deleteApplication(db: Db, userId: string, id: string) {
  const deleted = await db
    .delete(application)
    .where(and(eq(application.id, id), eq(application.userId, userId)))
    .returning({ id: application.id });
  await Promise.all([invalidate(ANALYTICS_CACHE, userId), invalidate(UNREAD_COUNTS_CACHE, userId)]);
  return deleted.length > 0;
}

export function savedJobs(db: Db, userId: string) {
  return db
    .select({ id: application.id, company: application.company, role: application.role, url: application.url, location: application.location, description: application.description, savedAt: application.appliedAt })
    .from(application)
    .where(and(eq(application.userId, userId), eq(application.status, "saved")))
    .orderBy(application.appliedAt);
}

export function appliedSince(db: Db, userId: string, since: string) {
  return db
    .select({ id: application.id, company: application.company, role: application.role, appliedAt: application.appliedAt })
    .from(application)
    .where(and(eq(application.userId, userId), ne(application.status, "saved"), gte(application.appliedAt, since)));
}

export function deleteSavedApplication(db: Db, userId: string, id: string) {
  return db
    .delete(application)
    .where(and(eq(application.id, id), eq(application.userId, userId), eq(application.status, "saved")))
    .returning({ id: application.id });
}

export function unapplyApplication(db: Db, userId: string, id: string) {
  const linkedEmail = db
    .select({ id: emailLink.id })
    .from(emailLink)
    .where(and(eq(emailLink.applicationId, application.id), eq(emailLink.userId, userId), isNull(emailLink.dismissedAt)));
  return db
    .update(application)
    .set({ status: "saved", starred: true, manualStatusAt: null, updatedAt: nowIso() })
    .where(and(eq(application.id, id), eq(application.userId, userId), ne(application.status, "saved"), notExists(linkedEmail)))
    .returning({ id: application.id });
}

export function updateSavedApplication(db: Db, userId: string, id: string, patch: Partial<NewApplication>) {
  return db
    .update(application)
    .set(patch)
    .where(and(eq(application.id, id), eq(application.userId, userId), eq(application.status, "saved")))
    .returning({ id: application.id });
}

export async function applicationStats(db: Db, userId: string) {
  const rows = await db
    .select({
      status: application.status,
      count: sql<number>`count(*)`.as("count"),
    })
    .from(application)
    .where(and(eq(application.userId, userId), ne(application.status, "saved")))
    .groupBy(application.status);

  const byStatus: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    byStatus[r.status] = r.count;
    total += r.count;
  }
  return { total, byStatus };
}

export function earliestApplication(db: Db, userId: string) {
  return db
    .select({ appliedAt: application.appliedAt })
    .from(application)
    .where(eq(application.userId, userId))
    .orderBy(application.appliedAt)
    .limit(1);
}

export function latestApplicationUpdate(db: Db, userId: string) {
  return db
    .select({ updatedAt: application.updatedAt })
    .from(application)
    .where(eq(application.userId, userId))
    .orderBy(desc(application.updatedAt))
    .limit(1);
}

export function saveJdKeywords(db: Db, userId: string, id: string, json: string) {
  return db
    .update(application)
    .set({ jdKeywordsJson: json })
    .where(and(eq(application.id, id), eq(application.userId, userId)));
}

export function saveApplicationCv(db: Db, userId: string, id: string, cvId: string) {
  return db
    .update(application)
    .set({ cvId })
    .where(and(eq(application.id, id), eq(application.userId, userId)));
}

export function saveJevMatch(db: Db, userId: string, id: string, json: string) {
  return db
    .update(application)
    .set({ jevMatchJson: json })
    .where(and(eq(application.id, id), eq(application.userId, userId)));
}

export function saveResearch(db: Db, userId: string, id: string, json: string) {
  return db
    .update(application)
    .set({ researchJson: json })
    .where(and(eq(application.id, id), eq(application.userId, userId)));
}

export function savePrep(db: Db, userId: string, id: string, json: string) {
  return db
    .update(application)
    .set({ prepJson: json })
    .where(and(eq(application.id, id), eq(application.userId, userId)));
}

export function followUpRows(db: Db, userId: string, statuses: string[]) {
  return db
    .select({
      applicationId: application.id,
      company: application.company,
      role: application.role,
      status: application.status,
      appliedAt: application.appliedAt,
      followedUpAt: application.followedUpAt,
      lastEmailAt: sql<string | null>`max(${emailMessage.receivedAt})`,
    })
    .from(application)
    .leftJoin(emailLink, and(eq(emailLink.applicationId, application.id), eq(emailLink.userId, application.userId), isNull(emailLink.dismissedAt)))
    .leftJoin(emailMessage, and(eq(emailMessage.id, emailLink.id), eq(emailMessage.userId, emailLink.userId)))
    .where(and(eq(application.userId, userId), inArray(application.status, statuses)))
    .groupBy(application.id);
}
