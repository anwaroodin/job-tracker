import { cvContent } from "~/lib/cv";
import { roleDescription } from "../cv/tailoring/role";
import type { Db } from "../db/client.server";
import { getApplication, saveJevMatch } from "../db/queries/applications.server";
import { getMasterCv, saveCvJevScore } from "../db/queries/master-cv.server";
import { getRoleCv, saveRoleJevMatch } from "../db/queries/role-cv.server";
import { latestTailoredCv } from "../db/queries/tailored-cv.server";
import { overJevBudget, recordJevSpend, type JevSpend } from "../jev/budget.server";
import { cvScoreKey, matchKey, scoreCv, scoreMatch } from "../jev/cv-score.server";
import type { Cv, CvContent } from "~/types/cv";
import type { JevCvScore, JevMatch } from "~/types/jev-score";

type JevResult = { error: string } | { ok: true };
type Master = { category: string | null; cv: Cv };

const targetOf = (master: Master) => [master.category, ...master.cv.targetRoles].filter((t): t is string => !!t);

export async function cvJevView(master: Master & { jevScore: JevCvScore | null }) {
  const score = master.jevScore;
  return { score, stale: !!score && score.key !== (await cvScoreKey(cvContent(master.cv), targetOf(master))) };
}

export async function matchJevView(match: JevMatch | null, description: string | null, before: CvContent, after: CvContent | null) {
  return { match, stale: !!match && (!description || match.key !== (await matchKey(description, before, after))) };
}

async function withJev<T extends { spend: JevSpend }>(env: Env, db: Db, userId: string, source: string, run: (apiKey: string) => Promise<T>) {
  const apiKey = env.TYPESAFE_API_KEY;
  if (!apiKey) return { error: "Jev isn't set up on this server." };
  if (await overJevBudget(db, userId)) return { error: "You've used this month's Jev budget. Raise it in Settings to score again." };
  try {
    const result = await run(apiKey);
    await recordJevSpend(db, userId, source, [result.spend]);
    return result;
  } catch (error) {
    console.error(`jev ${source} failed`, error);
    return { error: "Jev couldn't be reached. Try again in a minute." };
  }
}

export async function scoreMasterCv(env: Env, db: Db, userId: string, cvId: string | null): Promise<JevResult> {
  const master = await getMasterCv(db, userId, cvId);
  if (!master.id) return { error: "Save your CV first." };
  const id = master.id;
  const result = await withJev(env, db, userId, "cv-score", (apiKey) => scoreCv(apiKey, cvContent(master.cv), targetOf(master), new Date().toISOString().slice(0, 10)));
  if ("error" in result) return result;
  await saveCvJevScore(db, userId, id, result.score);
  return { ok: true };
}

export async function scoreJobMatch(env: Env, db: Db, userId: string, applicationId: string): Promise<JevResult> {
  const row = await getApplication(db, userId, applicationId);
  if (!row?.description) return { error: "This job has no description to score against." };
  const [master, tailored] = await Promise.all([getMasterCv(db, userId, row.cvId), latestTailoredCv(db, userId, row.id)]);
  const description = row.description;
  const result = await withJev(env, db, userId, "cv-match", (apiKey) => scoreMatch(apiKey, description, cvContent(master.cv), tailored?.cv ?? null));
  if ("error" in result) return result;
  await saveJevMatch(db, userId, row.id, JSON.stringify(result.match));
  return { ok: true };
}

export async function scoreRoleMatch(env: Env, db: Db, userId: string, roleId: string): Promise<JevResult> {
  const role = await getRoleCv(db, userId, roleId);
  if (!role?.keywords) return { error: "Tailor to this role first, so there's a typical posting to score against." };
  const master = await getMasterCv(db, userId, role.cvId);
  const description = roleDescription(role.title, role.keywords);
  const result = await withJev(env, db, userId, "cv-match", (apiKey) => scoreMatch(apiKey, description, cvContent(master.cv), role.cv));
  if ("error" in result) return result;
  await saveRoleJevMatch(db, userId, role.id, result.match);
  return { ok: true };
}
