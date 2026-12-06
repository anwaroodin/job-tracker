import { useState } from "react";
import { PageSection } from "~/components/ui/page-section";
import { Segmented } from "~/components/ui/segmented";
import { SideBlock } from "~/components/ui/side-block";
import { shortDate } from "~/components/ui/terminal";
import type { JevCvScore, JevMatch } from "~/types/jev-score";
import { AnswerGroup, Overall, runLine, ScoreButton, StaleNotice, weightsLine } from "./jev-report";

const BLOCKER_FROM = 0.5;

function NotScored({ title, children, intent }: { title: string; children: React.ReactNode; intent?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 border border-stroke-secondary px-6 py-10 text-center">
      <div>
        <p className="font-medium text-text-primary">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-[13px] leading-relaxed text-text-tertiary">{children}</p>
      </div>
      {intent && <ScoreButton intent={intent} label="Score with Jev" />}
    </div>
  );
}

function Header({ overall, before, weights, run }: { overall: number; before?: number; weights: string; run: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Overall value={overall} before={before} />
      <p className="text-[13.5px] leading-relaxed text-text-secondary">{weights}</p>
      <p className="text-[12.5px] text-text-tertiary">{run}</p>
    </div>
  );
}

export function JevCvSection({ score, stale }: { score: JevCvScore | null; stale: boolean }) {
  return (
    <PageSection id="recruiter-read" title="Recruiter read" description="Jev reads this CV the way a recruiter skims it. Not tied to any job; open a row to see how it decided.">
      {!score ? (
        <NotScored title="Not scored yet" intent="jev-score">
          Jev rates the responsibility, results and clarity the CV shows, and reads your years of experience, career path and mentoring.
        </NotScored>
      ) : (
        <div className="flex flex-col gap-6">
          {stale && <StaleNotice intent="jev-score">This CV has changed since it was scored.</StaleNotice>}
          <Header overall={score.overall} weights={weightsLine(score.dimensions)} run={runLine(score)} />
          <AnswerGroup title="What makes up the score" answers={score.dimensions} />
          <AnswerGroup title="Also read from the CV" description="Not part of the score." answers={score.facts} />
        </div>
      )}
    </PageSection>
  );
}

export function JevMatchReport({ match, stale, canScore }: { match: JevMatch | null; stale: boolean; canScore: boolean }) {
  const [view, setView] = useState<"after" | "before">("after");
  if (!match) {
    return (
      <NotScored title="Not scored yet" intent={canScore ? "jev-match" : undefined}>
        {canScore
          ? "Jev reads the job and your CV and judges the fit like a recruiter would: must-haves, relevant work, level and industry. Once tailored, it scores both versions."
          : "Needs a job description to score against."}
      </NotScored>
    );
  }
  const side = view === "after" && match.after ? match.after : match.before;
  const tailored = side === match.after;
  const blocked = side.blocker && side.blocker.share >= BLOCKER_FROM;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {stale && canScore && <StaleNotice intent="jev-match">The CV or the job has changed since this score.</StaleNotice>}
      {match.after && (
        <Segmented
          label="Which CV"
          value={view}
          onChange={setView}
          options={[
            { value: "after", label: "Tailored CV" },
            { value: "before", label: "Before tailoring" },
          ]}
        />
      )}
      <Header overall={side.overall} before={tailored ? match.before.overall : undefined} weights={`${weightsLine(side.dimensions)} Unlike the keyword score, it judges meaning, not wording.`} run={runLine(match)} />
      {blocked && (
        <p className="border border-stroke-secondary px-4 py-2.5 text-[13.5px] text-accent-primary">
          Jev thinks the job asks for something this CV clearly doesn't show, like a licence, a degree or a minimum number of years. Check the requirements.
        </p>
      )}
      <AnswerGroup title="What makes up the score" answers={side.dimensions} highlight={tailored} />
      <AnswerGroup title="Checked separately" description="Not part of the score." answers={side.blocker ? [side.blocker] : []} />
    </div>
  );
}

export function JevMatchSummary({ match, stale, canScore }: { match: JevMatch | null; stale: boolean; canScore: boolean }) {
  const side = match?.after ?? match?.before;
  return (
    <SideBlock title="Recruiter read" aside={match ? `Jev · ${shortDate(match.scoredAt)}` : "Jev"}>
      {match && side ? (
        <div className="flex flex-col gap-2">
          <Overall value={side.overall} before={match.after ? match.before.overall : undefined} size="medium" />
          <p className="text-[12.5px] text-text-tertiary">
            {stale ? "Out of date. " : ""}Every question and answer is in the Recruiter read tab.
          </p>
        </div>
      ) : (
        <p className="text-[13px] leading-relaxed text-text-tertiary">{canScore ? "Jev judges the fit like a recruiter would." : "Needs a job description to score against."}</p>
      )}
      {canScore && (!match || stale) && <ScoreButton intent="jev-match" label={match ? "Score again" : "Score with Jev"} />}
    </SideBlock>
  );
}
