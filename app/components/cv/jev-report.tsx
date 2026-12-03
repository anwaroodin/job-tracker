import { ArrowDown01Icon, Loading03Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import { Meter } from "~/components/ui/meter";
import { shortDate } from "~/components/ui/terminal";
import { cn } from "~/lib/cn";
import type { JevAnswer, JevRun } from "~/types/jev-score";

export const UNSURE_BELOW = 0.5;
export const pct = (n: number) => `${Math.round(n * 100)}%`;

function summaryLine(a: JevAnswer) {
  if (a.kind === "score") return `${(a.score ?? 0).toFixed(2)} of ${a.options.length - 1}${a.weight ? ` · ${pct(a.weight)} of overall` : ""}`;
  return a.kind === "noul" ? `${pct(a.share)} yes` : `${pct(a.share)} likely`;
}

function confidenceLine(a: JevAnswer) {
  if (a.confidence === null) return "A yes-or-no answer has no separate confidence: near 50% means yes and no are about equally likely.";
  const spread = a.kind === "score" ? "levels" : "options";
  return a.confidence < UNSURE_BELOW
    ? `Confidence ${pct(a.confidence)}. Jev spread its answer over several ${spread}, so treat this one loosely.`
    : `Confidence ${pct(a.confidence)}. Most of the probability sits on one ${spread === "levels" ? "level" : "option"}.`;
}

export function AnswerRow({ answer, highlight }: { answer: JevAnswer; highlight?: boolean }) {
  const unsure = answer.confidence !== null ? answer.confidence < UNSURE_BELOW : Math.abs(answer.share - 0.5) < 0.2;
  return (
    <details className="group border-b border-stroke-secondary last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-4 px-4 py-3 transition-colors hover:bg-ink/[0.04] [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium text-text-primary">{answer.label}</p>
          <p className="truncate text-[12.5px] text-text-tertiary group-open:invisible">{answer.question}</p>
        </div>
        {answer.kind === "score" && (
          <div className="hidden w-36 shrink-0 sm:block">
            <Meter share={answer.share * 100} className={highlight ? "bg-green-primary" : undefined} />
          </div>
        )}
        <div className="w-40 shrink-0 text-right">
          <p className={cn("truncate text-[13.5px] font-medium", unsure ? "text-text-secondary" : "text-text-primary")}>
            {answer.pick}
            {unsure && <span className="font-normal text-text-tertiary"> · unsure</span>}
          </p>
          <p className="truncate text-[12.5px] tabular-nums text-text-tertiary">{summaryLine(answer)}</p>
        </div>
        <HugeiconsIcon icon={ArrowDown01Icon} size={16} strokeWidth={1.5} className="shrink-0 text-text-tertiary transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <p className="text-[13.5px] leading-relaxed text-text-secondary">{answer.question}</p>
        <ol className="flex flex-col border border-stroke-secondary">
          {answer.options.map((option, i) => {
            const picked = option.label === answer.pick;
            return (
              <li key={option.label} className={cn("grid grid-cols-[24px_minmax(0,1fr)_minmax(96px,160px)] items-center gap-3 px-3 py-2.5", picked ? "bg-ink/[0.05]" : "even:bg-ink/[0.02]")}>
                <span className="text-[12.5px] tabular-nums text-text-tertiary">{answer.kind === "score" ? i : ""}</span>
                <div className="min-w-0">
                  <p className={cn("text-[13.5px]", picked ? "font-medium text-text-primary" : "text-text-secondary")}>{option.label}</p>
                  {option.text !== option.label && <p className="text-[12.5px] leading-relaxed text-text-tertiary">{option.text}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Meter share={option.probability * 100} className={picked ? "bg-text-primary" : undefined} />
                  <span className={cn("w-10 shrink-0 text-right text-[12.5px] tabular-nums", picked ? "font-medium text-text-primary" : "text-text-tertiary")}>{pct(option.probability)}</span>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="text-[12.5px] leading-relaxed text-text-tertiary">{confidenceLine(answer)}</p>
      </div>
    </details>
  );
}

export function AnswerGroup({ title, description, answers, highlight }: { title: string; description?: string; answers: JevAnswer[]; highlight?: boolean }) {
  if (!answers.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-[12px] font-medium text-text-tertiary">{title}</p>
        {description && <p className="text-[12.5px] text-text-tertiary">{description}</p>}
      </div>
      <div className="border border-stroke-secondary">
        {answers.map((a) => (
          <AnswerRow key={a.id} answer={a} highlight={highlight} />
        ))}
      </div>
    </div>
  );
}

export function Overall({ value, before, size = "large" }: { value: number; before?: number; size?: "large" | "medium" }) {
  const gain = before === undefined ? 0 : Math.round(value) - Math.round(before);
  return (
    <p className="flex items-baseline gap-2">
      <span className={cn("font-medium leading-none tabular-nums text-text-primary", size === "large" ? "text-[40px]" : "text-[28px]")}>{Math.round(value)}%</span>
      {before !== undefined && (
        <span className={cn("text-[13px] tabular-nums", gain > 0 ? "text-green-primary" : "text-text-tertiary")}>
          {gain > 0 ? `+${gain}` : gain} from {Math.round(before)}%
        </span>
      )}
    </p>
  );
}

export const weightsLine = (dimensions: JevAnswer[]) =>
  `Overall is ${dimensions.map((d) => `${pct(d.weight)} ${d.label.toLowerCase()}`).join(", ").replace(/, ([^,]*)$/, " and $1")}.`;

export const runLine = (run: JevRun) => `${run.model} · scored ${shortDate(run.scoredAt)} · ${run.inputTokens.toLocaleString("en-GB")} input tokens`;

export function ScoreButton({ intent, label }: { intent: string; label: string }) {
  const fetcher = useFetcher<{ error?: string }>();
  const busy = fetcher.state !== "idle";
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        type="button"
        variant="secondary"
        size="small"
        disabled={busy}
        onClick={() => fetcher.submit({ intent }, { method: "post" })}
        className="border-stroke-secondary bg-bg-primary text-text-primary hover:border-stroke-primary hover:bg-bg-primary"
      >
        <HugeiconsIcon icon={busy ? Loading03Icon : RefreshIcon} size={15} strokeWidth={1.5} className={busy ? "animate-spin" : undefined} />
        {busy ? "Scoring…" : label}
      </Button>
      {!busy && fetcher.data?.error && <p role="alert" className="text-[12.5px] text-red-primary">{fetcher.data.error}</p>}
    </div>
  );
}

export function StaleNotice({ intent, children }: { intent: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border border-stroke-secondary px-4 py-2.5">
      <p className="text-[13.5px] text-accent-primary">{children}</p>
      <ScoreButton intent={intent} label="Score again" />
    </div>
  );
}
