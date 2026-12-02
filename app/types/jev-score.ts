export interface JevOption {
  label: string;
  text: string;
  probability: number;
}

export interface JevAnswer {
  id: string;
  label: string;
  kind: "score" | "choice" | "noul";
  question: string;
  options: JevOption[];
  pick: string;
  confidence: number | null;
  score: number | null;
  share: number;
  weight: number;
}

export interface JevRun {
  model: string;
  inputTokens: number;
  scoredAt: string;
}

export interface JevCvScore extends JevRun {
  version: number;
  key: string;
  overall: number;
  dimensions: JevAnswer[];
  facts: JevAnswer[];
}

export interface JevMatchSide {
  overall: number;
  dimensions: JevAnswer[];
  blocker: JevAnswer | null;
}

export interface JevMatch extends JevRun {
  version: number;
  key: string;
  before: JevMatchSide;
  after: JevMatchSide | null;
}
