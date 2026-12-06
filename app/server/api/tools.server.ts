import { cvContent } from "~/lib/cv";
import { APPLICATION_STATUSES } from "~/lib/status";
import type { NewApplication } from "~/types/application";
import type { JevMatch } from "~/types/jev-score";
import type { Db } from "../db/client.server";
import type { ApiScope } from "../db/queries/api-keys.server";
import { applicationStats, getApplication, updateApplication } from "../db/queries/applications.server";
import { contactsFor } from "../db/queries/contacts.server";
import { getMasterCv, listCvs } from "../db/queries/master-cv.server";
import { latestTailoredCv } from "../db/queries/tailored-cv.server";
import { applicationStatus, cleanUrl, jobDetails, text } from "../extension/input.server";
import { storedJev } from "../jev/stored";
import { listApplications } from "../services/applications/list.server";
import { trackPosting } from "../services/applications/track.server";
import { scoreJobMatch, scoreMasterCv } from "../services/cv-score.server";
import { setByHand } from "../services/status/manual";
import { clearBookmarkOnApply } from "../services/status/rules";
import { ApiError } from "./http.server";
import { applicationSummary, cvScoreSummary, matchSummary } from "./views";

type Args = Record<string, unknown>;
type Schema = Record<string, unknown>;
export interface ToolContext {
  env: Env;
  db: Db;
  userId: string;
}
export interface Tool {
  name: string;
  description: string;
  scope: ApiScope;
  input: Schema;
  run: (ctx: ToolContext, args: Args) => Promise<Record<string, unknown>>;
}

const invalid = (field: string, why = "isn't valid"): never => {
  throw new ApiError(400, "invalid_argument", `${field} ${why}.`);
};
const noApplication = (): never => {
  throw new ApiError(404, "not_found", "There's no application with that id.");
};
const bool = (value: unknown, field: string) => (value === true || value === "true" ? true : value === false || value === "false" ? false : invalid(field, "must be true or false"));
const status = (value: unknown) => applicationStatus(value) || invalid("status", `must be one of ${APPLICATION_STATUSES.join(", ")}`);
const requiredId = (args: Args) => text(args.id, 100) || invalid("id", "is required");

const object = (properties: Schema, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const str = (description: string) => ({ type: "string", description });
const ID = str("The application id, from list_applications.");
const STATUS = { type: "string", enum: APPLICATION_STATUSES };
const DETAILS = {
  description: str("The full job description."),
  location: str("Where the job is."),
  work_type: str("Remote, hybrid or on-site."),
  salary: str("The pay as written in the posting."),
  employment_type: str("Full-time, part-time, contract…"),
  notes: str("Your notes. Replaces the existing notes."),
};

async function application({ db, userId }: ToolContext, id: string) {
  const row = (await getApplication(db, userId, id)) ?? noApplication();
  const [contacts, tailored] = await Promise.all([contactsFor(db, userId, row.id), latestTailoredCv(db, userId, row.id)]);
  const match = storedJev<JevMatch>(row.jevMatchJson);
  return {
    ...applicationSummary(row),
    description: row.description,
    notes: row.notes,
    employmentType: row.employmentType,
    postedAt: row.postedAt,
    followedUpAt: row.followedUpAt,
    contacts: contacts.map(({ name, profileUrl }) => ({ name, profileUrl })),
    tailoredCv: tailored ? { version: tailored.version, createdAt: tailored.createdAt } : null,
    recruiterRead: match ? matchSummary(match) : null,
  };
}

async function cv({ db, userId }: ToolContext, id: string | null) {
  const master = await getMasterCv(db, userId, id);
  if (!master.id) throw new ApiError(404, "not_found", "There's no CV yet. Add one on the CV page.");
  if (id && master.id !== id) throw new ApiError(404, "not_found", "There's no CV with that id.");
  return { id: master.id, name: master.name, category: master.category, cv: cvContent(master.cv), recruiterRead: master.jevScore ? cvScoreSummary(master.jevScore) : null };
}

export const TOOLS: Tool[] = [
  {
    name: "list_applications",
    description: "Lists tracked jobs, newest first. \"saved\" means bookmarked but not applied to yet. Filter by status, starred, or a text match on company and role.",
    scope: "read",
    input: object({ status: STATUS, starred: { type: "boolean" }, query: str("Matches company or role."), limit: { type: "integer", minimum: 1, maximum: 200, default: 50 } }),
    async run({ db, userId }, args) {
      const wanted = args.status === undefined ? null : status(args.status);
      const starred = args.starred === undefined ? null : bool(args.starred, "starred");
      const query = text(args.query, 200).toLowerCase();
      const limit = Math.min(200, Math.max(1, Math.floor(Number(args.limit ?? 50)) || 50));
      const rows = (await listApplications(db, userId)).filter(
        (r) => (!wanted || r.status === wanted) && (starred === null || r.starred === starred) && (!query || `${r.company} ${r.role}`.toLowerCase().includes(query)),
      );
      return { total: rows.length, applications: rows.slice(0, limit).map(applicationSummary) };
    },
  },
  {
    name: "get_application",
    description: "One tracked job in full: description, notes, contacts, whether a tailored CV exists, and the latest Jev recruiter read if it was scored.",
    scope: "read",
    input: object({ id: ID }, ["id"]),
    run: (ctx, args) => application(ctx, requiredId(args)),
  },
  {
    name: "get_stats",
    description: "How many applications there are, in total and by status. Saved jobs aren't counted.",
    scope: "read",
    input: object({}),
    run: ({ db, userId }) => applicationStats(db, userId),
  },
  {
    name: "list_cvs",
    description: "The user's master CVs, with their name, category and which one is the default.",
    scope: "read",
    input: object({}),
    run: async ({ db, userId }) => ({ cvs: await listCvs(db, userId) }),
  },
  {
    name: "get_cv",
    description: "A master CV's content: summary, experience, education, projects, skills. Leave out id for the default CV.",
    scope: "read",
    input: object({ id: str("A CV id from list_cvs.") }),
    run: (ctx, args) => cv(ctx, text(args.id, 100) || null),
  },
  {
    name: "track_job",
    description: "Tracks a job. If the same URL, or the same company and role, was tracked in the last 30 days, that one is updated instead. Status defaults to \"saved\" (bookmarked).",
    scope: "write",
    input: object({ company: str("The company."), role: str("The job title."), url: str("The posting's URL."), status: STATUS, starred: { type: "boolean" }, ...DETAILS }, ["company", "role"]),
    async run(ctx, args) {
      const company = text(args.company, 200) || invalid("company", "is required");
      const role = text(args.role, 200) || invalid("role", "is required");
      const { duplicate, application: row } = await trackPosting(ctx.db, ctx.userId, {
        company,
        role,
        url: cleanUrl(args.url),
        status: args.status === undefined ? "saved" : status(args.status),
        details: jobDetails(args),
        contacts: [],
        starred: args.starred === undefined ? undefined : bool(args.starred, "starred"),
        autoFilled: false,
      });
      if (typeof args.notes === "string") await updateApplication(ctx.db, ctx.userId, row.id, { notes: text(args.notes, 20_000) });
      return { duplicate, application: await application(ctx, row.id) };
    },
  },
  {
    name: "update_application",
    description: "Changes a tracked job: status, star, notes or job details. A status set here counts as set by hand, so email sync won't override it.",
    scope: "write",
    input: object({ id: ID, status: STATUS, starred: { type: "boolean" }, company: str("The company."), role: str("The job title."), ...DETAILS }, ["id"]),
    async run(ctx, args) {
      const id = requiredId(args);
      const current = (await getApplication(ctx.db, ctx.userId, id)) ?? noApplication();
      const patch: Partial<NewApplication> = jobDetails(args);
      if (args.status !== undefined) Object.assign(patch, setByHand(status(args.status)));
      if (args.starred !== undefined) patch.starred = bool(args.starred, "starred");
      if (typeof args.notes === "string") patch.notes = text(args.notes, 20_000);
      if (!Object.keys(patch).length) invalid("The request", "has nothing to change");
      await updateApplication(ctx.db, ctx.userId, id, clearBookmarkOnApply(current.status, patch));
      return application(ctx, id);
    },
  },
  {
    name: "score_job_match",
    description: "Asks Jev how well the user's CV fits this job, like a recruiter would: must-haves, relevant work, level, industry. Scores the tailored CV too if there is one. Costs a little of the monthly Jev budget, so only call it when asked.",
    scope: "write",
    input: object({ id: ID }, ["id"]),
    async run(ctx, args) {
      const id = requiredId(args);
      const result = await scoreJobMatch(ctx.env, ctx.db, ctx.userId, id);
      if ("error" in result) throw new ApiError(422, "cannot_score", result.error);
      return (await application(ctx, id)).recruiterRead ?? {};
    },
  },
  {
    name: "score_cv",
    description: "Asks Jev to read a master CV like a recruiter skimming it: responsibility, results, clarity, plus years of experience and career path. Costs a little of the monthly Jev budget, so only call it when asked. Leave out id for the default CV.",
    scope: "write",
    input: object({ id: str("A CV id from list_cvs.") }),
    async run(ctx, args) {
      const id = (await cv(ctx, text(args.id, 100) || null)).id;
      const result = await scoreMasterCv(ctx.env, ctx.db, ctx.userId, id);
      if ("error" in result) throw new ApiError(422, "cannot_score", result.error);
      return (await cv(ctx, id)).recruiterRead ?? {};
    },
  },
];

export const toolsFor = (scope: ApiScope) => TOOLS.filter((t) => scope === "write" || t.scope === "read");

export async function callTool(ctx: ToolContext, scope: ApiScope, name: string, args: Args) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new ApiError(404, "unknown_tool", `There's no tool called ${name}.`);
  if (tool.scope === "write" && scope !== "write") throw new ApiError(403, "insufficient_scope", "This access is read-only, so it can't make changes.");
  return tool.run(ctx, args);
}
