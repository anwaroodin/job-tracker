export const JEV_SCORE_VERSION = 2;

export function storedJev<T extends { version: number }>(json: string | null): T | null {
  try {
    const parsed = json ? (JSON.parse(json) as T) : null;
    return parsed?.version === JEV_SCORE_VERSION ? parsed : null;
  } catch {
    return null;
  }
}
