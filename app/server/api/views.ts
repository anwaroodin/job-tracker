import type { Application } from "~/types/application";
import type { JevAnswer, JevCvScore, JevMatch, JevMatchSide } from "~/types/jev-score";

type ListRow = Pick<Application, "id" | "company" | "role" | "status" | "location" | "workType" | "salary" | "url" | "starred" | "appliedAt" | "updatedAt">;

export const applicationSummary = ({ id, company, role, status, location, workType, salary, url, starred, appliedAt, updatedAt }: ListRow) => ({
  id,
  company,
  role,
  status,
  location,
  workType,
  salary,
  url,
  starred,
  appliedAt,
  updatedAt,
});

const answer = ({ label, pick, score, share, confidence }: JevAnswer) => ({
  label,
  pick,
  ...(score === null ? { likelihood: Math.round(share * 100) / 100 } : { score: Math.round(score * 100) / 100 }),
  confidence,
});

const side = ({ overall, dimensions, blocker }: JevMatchSide) => ({
  overall: Math.round(overall),
  dimensions: dimensions.map(answer),
  hardRequirementMissing: blocker ? Math.round(blocker.share * 100) / 100 : null,
});

export const matchSummary = (match: JevMatch) => ({
  model: match.model,
  scoredAt: match.scoredAt,
  masterCv: side(match.before),
  tailoredCv: match.after ? side(match.after) : null,
});

export const cvScoreSummary = (score: JevCvScore) => ({
  model: score.model,
  scoredAt: score.scoredAt,
  overall: Math.round(score.overall),
  dimensions: score.dimensions.map(answer),
  facts: score.facts.map(answer),
});
