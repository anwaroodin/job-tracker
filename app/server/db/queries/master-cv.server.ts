import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../client.server";
import { masterCv } from "../schema";
import { parseSavedAts, type SavedAts } from "~/lib/ats";
import { EMPTY_CV } from "~/lib/cv";
import { cleanCv } from "../../cv/clean";
import { cvDesign, type Cv, type CvDesign } from "~/types/cv";
import type { JevCvScore } from "~/types/jev-score";
import { storedJev } from "../../jev/stored";
import { getAnswers, saveAnswers } from "./profile.server";

export const DEFAULT_CV_NAME = "Main CV";

const nowIso = () => new Date().toISOString();
const mine = (userId: string, id: string) => and(eq(masterCv.userId, userId), eq(masterCv.id, id));

function parse<T>(json: string | null, clean: (raw: unknown) => T, fallback: T) {
  try {
    return json ? clean(JSON.parse(json)) : fallback;
  } catch {
    return fallback;
  }
}

export function listCvs(db: Db, userId: string) {
  return db
    .select({ id: masterCv.id, name: masterCv.name, category: masterCv.category, isDefault: masterCv.isDefault, updatedAt: masterCv.updatedAt })
    .from(masterCv)
    .where(eq(masterCv.userId, userId))
    .orderBy(desc(masterCv.isDefault), asc(masterCv.createdAt));
}

export type CvSummary = Awaited<ReturnType<typeof listCvs>>[number];

export async function getMasterCv(db: Db, userId: string, id?: string | null) {
  const [[row], confirmed] = await Promise.all([
    db
      .select()
      .from(masterCv)
      .where(eq(masterCv.userId, userId))
      .orderBy(sql`${masterCv.id} = ${id ?? ""} desc`, desc(masterCv.isDefault), asc(masterCv.createdAt))
      .limit(1),
    getAnswers(db, userId),
  ]);
  const cv: Cv = { ...parse(row?.json ?? null, cleanCv, EMPTY_CV), confirmed };
  return {
    id: row?.id ?? null,
    name: row?.name ?? DEFAULT_CV_NAME,
    category: row?.category ?? null,
    design: cvDesign(row?.design),
    ats: parse<SavedAts | null>(row?.atsJson ?? null, parseSavedAts, null),
    jevScore: storedJev<JevCvScore>(row?.jevScoreJson ?? null),
    cv,
  };
}

export async function getCv(db: Db, userId: string, id?: string | null) {
  return (await getMasterCv(db, userId, id)).cv;
}

export async function createCv(db: Db, userId: string, fields: { name: string; category: string | null; cv?: Cv }) {
  const id = crypto.randomUUID();
  const now = nowIso();
  const [first] = await listCvs(db, userId).limit(1);
  await db.insert(masterCv).values({
    id,
    userId,
    name: fields.name,
    category: fields.category,
    json: JSON.stringify({ ...(fields.cv ?? EMPTY_CV), confirmed: [] }),
    isDefault: !first,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

export async function saveCv(db: Db, userId: string, id: string | null, cv: Cv) {
  const target = id ?? (await getMasterCv(db, userId)).id;
  await saveAnswers(db, userId, cv.confirmed);
  if (!target) return createCv(db, userId, { name: DEFAULT_CV_NAME, category: null, cv });
  await db
    .update(masterCv)
    .set({ json: JSON.stringify({ ...cv, confirmed: [] }), updatedAt: nowIso() })
    .where(mine(userId, target));
  return target;
}

export function renameCv(db: Db, userId: string, id: string, fields: { name: string; category: string | null }) {
  return db.update(masterCv).set(fields).where(mine(userId, id));
}

export function setDefaultCv(db: Db, userId: string, id: string) {
  return db.batch([
    db.update(masterCv).set({ isDefault: false }).where(eq(masterCv.userId, userId)),
    db.update(masterCv).set({ isDefault: true }).where(mine(userId, id)),
  ]);
}

export function deleteCv(db: Db, userId: string, id: string) {
  return db.delete(masterCv).where(and(mine(userId, id), eq(masterCv.isDefault, false)));
}

export function saveCvDesign(db: Db, userId: string, id: string, design: CvDesign) {
  return db.update(masterCv).set({ design }).where(mine(userId, id));
}

export function saveCvAts(db: Db, userId: string, id: string, ats: SavedAts) {
  return db.update(masterCv).set({ atsJson: JSON.stringify(ats) }).where(mine(userId, id));
}

export function saveCvJevScore(db: Db, userId: string, id: string, score: JevCvScore) {
  return db.update(masterCv).set({ jevScoreJson: JSON.stringify(score) }).where(mine(userId, id));
}
