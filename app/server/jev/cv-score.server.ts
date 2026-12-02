import type { CvContent } from "~/types/cv";
import type { JevAnswer, JevCvScore, JevMatch, JevMatchSide, JevRun } from "~/types/jev-score";
import { sha256 } from "../hash.server";
import type { JevSpend } from "./budget.server";
import { askJev, type ChoiceAnswer, type ChoiceQuestion, type NoulAnswer, type NoulQuestion, type ScoreAnswer, type ScoreQuestion } from "./client.server";
import { JEV_SCORE_VERSION } from "./stored";

type Level = { label: string; text: string };
type Dimension = { id: string; label: string; weight: number; instructions: (cv: string) => string; levels: Level[] };
type Answer = ScoreAnswer | ChoiceAnswer<string> | NoulAnswer;
type Question = ScoreQuestion | ChoiceQuestion<string> | NoulQuestion;

const CV_DIMENSIONS: Dimension[] = [
  {
    id: "responsibility",
    label: "Responsibility",
    weight: 0.3,
    instructions: (cv) =>
      `Rate how much responsibility the person in \`${cv}\` took on, using the experience and project bullets: what they personally did and owned. Ignore job titles, company names and skills lists. When torn between two levels, pick the lower.`,
    levels: [
      { label: "Unclear", text: "The bullets list duties without saying what the person did, or there is no work history." },
      { label: "Set tasks", text: "Carried out set tasks under direction: served customers, processed orders, fixed small bugs, followed procedures." },
      { label: "Own tasks", text: "Handled their own work reliably with little supervision: ran a till or a section, built features end to end, looked after their own clients." },
      { label: "Owned an area", text: "Owned a whole area or process and improved it: ran shifts, trained new starters, owned a system or product area, made decisions others followed." },
      { label: "Led", text: "Led people or projects: managed a team, a store, a budget or a major project, and set direction for others." },
    ],
  },
  {
    id: "results",
    label: "Results",
    weight: 0.35,
    instructions: (cv) => `How well do the bullets in \`${cv}\` show the results of the person's work, not just their duties?`,
    levels: [
      { label: "Duties only", text: "Bullets describe duties and responsibilities only, with no outcomes." },
      { label: "Vague", text: "Some outcomes are mentioned, but vaguely, such as 'improved sales' or 'helped the team'." },
      { label: "Some numbers", text: "A few bullets give concrete, measurable results: percentages, money, time saved, volumes, ratings." },
      { label: "Mostly measured", text: "Most bullets lead with a concrete, measurable result tied to what the person did." },
    ],
  },
  {
    id: "clarity",
    label: "Clarity",
    weight: 0.2,
    instructions: (cv) =>
      `A recruiter skims \`${cv}\` for ten seconds. How quickly can they tell what kind of work the person does, at what level, and what they want next?`,
    levels: [
      { label: "Hard to tell", text: "It's hard to tell what the person does or wants; the content is thin, jumbled or generic." },
      { label: "Takes effort", text: "The picture comes through only after reading closely." },
      { label: "Clear", text: "The kind of work and level are clear from the summary and the most recent role." },
      { label: "Instantly clear", text: "Within seconds it's obvious what the person does, how senior they are and what they're after." },
    ],
  },
];

const TARGET_DIMENSION: Dimension = {
  id: "target",
  label: "Fits the target",
  weight: 0.15,
  instructions: (cv) => `How well does the experience in \`${cv}\` support applying for the kind of job described in \`target\`?`,
  levels: [
    { label: "Unrelated", text: "Nothing in the CV relates to the target jobs." },
    { label: "Transferable", text: "Only transferable experience, such as general teamwork or customer contact." },
    { label: "Related", text: "Related work that covers part of what the target jobs involve." },
    { label: "Direct", text: "The person has done this kind of job already." },
  ],
};

const MATCH_DIMENSIONS: Dimension[] = [
  {
    id: "must_haves",
    label: "Must-haves",
    weight: 0.4,
    instructions: (cv) =>
      `Find the essential requirements in \`job_description\` (the must-haves, not the nice-to-haves). How many of them does \`${cv}\` show real evidence for? A skill that is only listed, with no experience behind it, counts as half.`,
    levels: [
      { label: "None", text: "None of the essential requirements are evidenced." },
      { label: "A few", text: "A few of the essential requirements are evidenced." },
      { label: "About half", text: "About half of the essential requirements are evidenced." },
      { label: "Most", text: "Most of the essential requirements are evidenced." },
      { label: "All", text: "Every essential requirement is evidenced." },
    ],
  },
  {
    id: "relevant_work",
    label: "Relevant work",
    weight: 0.3,
    instructions: (cv) => `How closely does the work described in \`${cv}\` resemble the day-to-day work of the job in \`job_description\`?`,
    levels: [
      { label: "Unrelated", text: "The work is unrelated to this job." },
      { label: "Transferable", text: "Only transferable experience, such as general teamwork or customer contact." },
      { label: "Related", text: "Related work that covers part of what this job involves." },
      { label: "Same kind", text: "The same kind of work, in a different setting or at a different scale." },
      { label: "Same work", text: "The same work, in a similar setting." },
    ],
  },
  {
    id: "level",
    label: "Level",
    weight: 0.2,
    instructions: (cv) => `Compare the seniority and amount of experience in \`${cv}\` with what \`job_description\` asks for.`,
    levels: [
      { label: "Far short", text: "Far short of the seniority or experience asked for." },
      { label: "Somewhat short", text: "Somewhat short of what's asked for." },
      { label: "About right", text: "About what's asked for." },
      { label: "At or above", text: "At or above what's asked for." },
    ],
  },
  {
    id: "industry",
    label: "Industry",
    weight: 0.1,
    instructions: (cv) => `How familiar is the person in \`${cv}\` with the industry or setting of the job in \`job_description\`?`,
    levels: [
      { label: "New to it", text: "No experience in this industry or setting." },
      { label: "Adjacent", text: "Experience in a neighbouring industry or a similar setting." },
      { label: "Worked in it", text: "Has worked in this industry or setting." },
    ],
  },
];

const PROGRESSION: Record<string, string> = {
  "Steady growth": "Clear progression into roles with more responsibility",
  "Lateral moves": "Similar roles at different employers",
  "Career change": "Moved from one field into another",
  "Short stints": "Several roles with short tenure",
  "Early career": "Too early in their career to show a pattern",
  Unclear: "The pattern is unclear",
};

const YEARS = ["None", "Under 1 year", "1–2 years", "3–5 years", "6–9 years", "10+ years"];

const MENTORING = { true: "They trained, mentored or coached someone.", false: "Nothing shows them training, mentoring or coaching anyone." };
const BLOCKER = { true: "A stated hard requirement is clearly not met.", false: "Every stated hard requirement is met, or none is stated." };

const slim = (cv: CvContent) => ({
  summary: cv.summary,
  experience: cv.experience.map(({ title, company, location, start, end, bullets }) => ({ title, company, location, start, end: end ?? "Present", bullets: bullets.map((b) => b.text) })),
  projects: cv.projects.filter((p) => !p.optional).map(({ name, subtitle, details, bullets }) => ({ name, subtitle, details, bullets: bullets.map((b) => b.text) })),
  education: cv.education.map(({ institution, qualification, start, end, details }) => ({ institution, qualification, start, end, details })),
  skills: cv.skills.map((g) => ({ group: g.label, items: g.items })),
  certifications: cv.certifications,
});

const scoreQuestion = (d: Dimension, cv: string): ScoreQuestion => ({ type: "score", instructions: d.instructions(cv), criteria: d.levels.map((l) => l.text) });
const readable = (question: string) => question.replace(/`(tailored_cv|cv)`/g, "the CV").replace(/`job_description`/g, "the job description").replace(/`target`/g, "the target jobs").replace(/`today`/g, "today");

type Spec = { id: string; label: string; question: string; options: Level[]; weight?: number };

function readAnswer(spec: Spec, answer: Answer | undefined): JevAnswer | null {
  const base = { id: spec.id, label: spec.label, question: readable(spec.question), weight: spec.weight ?? 0 };
  if (answer?.type === "score") {
    const options = spec.options.map((o, i) => ({ ...o, probability: answer.probabilities[String(i)] ?? 0 }));
    const pick = options.reduce((best, o) => (o.probability > best.probability ? o : best), options[0]);
    return { ...base, kind: "score", options, pick: pick.label, confidence: answer.confidence, score: answer.score, share: answer.score / (options.length - 1) };
  }
  if (answer?.type === "choice") {
    const options = spec.options.map((o) => ({ ...o, probability: answer.probabilities[o.label] ?? 0 })).sort((a, b) => b.probability - a.probability);
    return { ...base, kind: "choice", options, pick: answer.choice, confidence: answer.confidence, score: null, share: answer.probabilities[answer.choice] ?? 0 };
  }
  if (answer?.type === "noul") {
    const [yes, no] = spec.options;
    const options = [{ ...yes, probability: answer.noul }, { ...no, probability: 1 - answer.noul }];
    return { ...base, kind: "noul", options, pick: answer.noul >= 0.5 ? yes.label : no.label, confidence: null, score: null, share: answer.noul };
  }
  return null;
}

const dimensionSpec = (d: Dimension, cv: string, weight: number): Spec => ({ id: d.id, label: d.label, question: d.instructions(cv), options: d.levels, weight });
const yesNo = (criteria: { true: string; false: string }) => [
  { label: "Yes", text: criteria.true },
  { label: "No", text: criteria.false },
];

function composite(dimensions: Dimension[], answers: Record<string, Answer>, prefix: string, cv: string) {
  const total = dimensions.reduce((n, d) => n + d.weight, 0);
  const read = dimensions.flatMap((d) => readAnswer(dimensionSpec(d, cv, d.weight / total), answers[`${prefix}${d.id}`]) ?? []);
  const weight = read.reduce((n, a) => n + a.weight, 0);
  return { overall: weight ? (100 * read.reduce((n, a) => n + a.weight * a.share, 0)) / weight : 0, dimensions: read };
}

const run = (response: { model: string; inputTokens: number }): JevRun => ({ model: response.model, inputTokens: response.inputTokens, scoredAt: new Date().toISOString() });

export const cvScoreKey = (cv: CvContent, target: string[]) => sha256(JSON.stringify([JEV_SCORE_VERSION, slim(cv), target]));

const FACTS: (Spec & { ask: (question: string, today: string) => Question })[] = [
  {
    id: "years",
    label: "Experience",
    question: "How many years of paid work experience does the person in `cv` have, as of `today`?",
    options: YEARS.map((y) => ({ label: y, text: y })),
    ask: (question, today) => ({ type: "score", instructions: { question, today }, criteria: YEARS }),
  },
  {
    id: "progression",
    label: "Career path",
    question: "What kind of career progression does `cv` show?",
    options: Object.entries(PROGRESSION).map(([label, text]) => ({ label, text })),
    ask: (question) => ({ type: "choice", instructions: question, criteria: PROGRESSION }),
  },
  {
    id: "mentoring",
    label: "Mentoring",
    question: "Does `cv` show the person training, mentoring or coaching others?",
    options: yesNo(MENTORING),
    ask: (question) => ({ type: "noul", instructions: question, criteria: MENTORING }),
  },
];

export async function scoreCv(apiKey: string, cv: CvContent, target: string[], today: string): Promise<{ score: JevCvScore; spend: JevSpend }> {
  const dimensions = target.length ? [...CV_DIMENSIONS, TARGET_DIMENSION] : CV_DIMENSIONS;
  const questions: Record<string, Question> = Object.fromEntries(dimensions.map((d) => [d.id, scoreQuestion(d, "cv")]));
  for (const fact of FACTS) questions[fact.id] = fact.ask(fact.question, today);

  const response = await askJev<Answer>(apiKey, { today, target, cv: slim(cv) }, questions);
  const facts = FACTS.flatMap((fact) => readAnswer(fact, response.answers[fact.id]) ?? []);
  return {
    score: { version: JEV_SCORE_VERSION, key: await cvScoreKey(cv, target), ...composite(dimensions, response.answers, "", "cv"), facts, ...run(response) },
    spend: { model: response.model, inputTokens: response.inputTokens },
  };
}

export const matchKey = (description: string, before: CvContent, after: CvContent | null) =>
  sha256(JSON.stringify([JEV_SCORE_VERSION, description, slim(before), after && slim(after)]));

const blockerQuestion = (cv: string) =>
  `Does \`job_description\` state a hard requirement that \`${cv}\` clearly does not meet, such as a licence, a degree, a language, a certification, a security clearance or a minimum number of years?`;

function matchQuestions(cv: string, prefix: string): Record<string, Question> {
  return {
    ...Object.fromEntries(MATCH_DIMENSIONS.map((d) => [`${prefix}${d.id}`, scoreQuestion(d, cv)])),
    [`${prefix}blocker`]: { type: "noul", instructions: blockerQuestion(cv), criteria: BLOCKER },
  };
}

function matchSide(answers: Record<string, Answer>, prefix: string, cv: string): JevMatchSide {
  const blocker = readAnswer({ id: "blocker", label: "Hard requirements", question: blockerQuestion(cv), options: yesNo(BLOCKER) }, answers[`${prefix}blocker`]);
  return { ...composite(MATCH_DIMENSIONS, answers, prefix, cv), blocker };
}

export async function scoreMatch(apiKey: string, description: string, before: CvContent, after: CvContent | null): Promise<{ match: JevMatch; spend: JevSpend }> {
  const questions = { ...matchQuestions("cv", "before_"), ...(after ? matchQuestions("tailored_cv", "after_") : {}) };
  const state = { job_description: description, cv: slim(before), ...(after ? { tailored_cv: slim(after) } : {}) };
  const response = await askJev<Answer>(apiKey, state, questions);
  return {
    match: {
      version: JEV_SCORE_VERSION,
      key: await matchKey(description, before, after),
      before: matchSide(response.answers, "before_", "cv"),
      after: after ? matchSide(response.answers, "after_", "tailored_cv") : null,
      ...run(response),
    },
    spend: { model: response.model, inputTokens: response.inputTokens },
  };
}
