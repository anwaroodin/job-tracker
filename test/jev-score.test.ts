import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_CV, cvContent } from "~/lib/cv";
import { matchKey, scoreCv, scoreMatch } from "~/server/jev/cv-score.server";

const score = (value: number, top: number, confidence = 0.9) => ({ type: "score", score: value, confidence, probabilities: { [String(top)]: 1 } });

function jevReplies(answers: Record<string, unknown>) {
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    const asked = Object.keys(JSON.parse(String(init.body)).questions);
    return Response.json({ model: "jev-test", answers: Object.fromEntries(asked.map((id) => [id, answers[id]])), usage: { input_tokens: 100 } });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

const cv = cvContent({ ...EMPTY_CV, summaries: [{ id: "s", text: "Barista" }] });

describe("Jev CV scoring", () => {
  it("weights the dimensions, drops the target one without a target and reads the facts", async () => {
    const fetch = jevReplies({
      responsibility: score(4, 4),
      results: score(0, 0),
      clarity: score(3, 3),
      years: score(3.2, 3),
      progression: { type: "choice", choice: "Steady growth", confidence: 0.3, probabilities: { "Steady growth": 0.6, "Short stints": 0.4 } },
      mentoring: { type: "noul", noul: 0.9 },
    });
    const { score: result, spend } = await scoreCv("key", cv, [], "2026-11-26");
    expect(Object.keys(JSON.parse(String(fetch.mock.calls[0][1].body)).questions)).not.toContain("target");
    expect(Math.round(result.overall)).toBe(Math.round((100 * (0.3 + 0.2)) / 0.85));
    expect(result.dimensions.map((d) => d.pick)).toEqual(["Led", "Duties only", "Instantly clear"]);
    expect(result.dimensions.map((d) => Math.round(d.weight * 100))).toEqual([35, 41, 24]);
    expect(result.dimensions[0].question).toContain("the CV");
    expect(result.dimensions[0].options[4]).toMatchObject({ label: "Led", probability: 1 });
    expect(result.facts.map((f) => [f.label, f.pick])).toEqual([
      ["Experience", "3–5 years"],
      ["Career path", "Steady growth"],
      ["Mentoring", "Yes"],
    ]);
    expect(result.facts[1].options.slice(0, 2).map((o) => [o.label, o.probability])).toEqual([
      ["Steady growth", 0.6],
      ["Short stints", 0.4],
    ]);
    expect(result.facts[2].options.map((o) => o.probability)).toEqual([0.9, expect.closeTo(0.1)]);
    expect(result.model).toBe("jev-test");
    expect(spend).toEqual({ model: "jev-test", inputTokens: 100 });
  });

  it("scores before and after tailoring in one request, keyed to the job and both CVs", async () => {
    const fetch = jevReplies({
      before_must_haves: score(2, 2),
      after_must_haves: score(4, 4),
      before_blocker: { type: "noul", noul: 0.1 },
      after_blocker: { type: "noul", noul: 0.8 },
    });
    const tailored = { ...cv, summary: "Barista with latte art" };
    const { match } = await scoreMatch("key", "Barista wanted", cv, tailored);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(match.before.overall).toBe(50);
    expect(match.after?.overall).toBe(100);
    expect(match.after?.blocker?.pick).toBe("Yes");
    expect(match.before.blocker?.pick).toBe("No");
    expect(match.key).toBe(await matchKey("Barista wanted", cv, tailored));
    expect(match.key).not.toBe(await matchKey("Barista wanted", cv, null));
  });
});
