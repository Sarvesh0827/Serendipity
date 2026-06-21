export type Person = {
  id: string;
  name: string;
  role: string;
  building: string;
  offers: string[];
  needs: string[];
  tags: string[];
  isLive?: boolean;
  sourceIds?: string[];
  hydraStatus?: HydraStatus;
};

export type HydraStatus =
  | "disabled"
  | "queued"
  | "processing"
  | "graph_creation"
  | "completed"
  | "errored";

export type LLMProvider = "nebius" | "google" | "heuristic";

export type Match = {
  id: string;
  aId: string;
  bId: string;
  complementarity: string;
  rationale: string;
  whyNow: string;
  confidence: number;
  citedFacts: string[];
  source: LLMProvider;
  createdAt: number;
};

export type Evidence = {
  snippet: string;
  sourceTitle?: string;
};

export type BrokerResult = {
  matches: Match[];
  usedHydra: boolean;
  provider: LLMProvider;
};

export function profileToText(p: Person): string {
  return [
    `PERSON_ID: ${p.id}`,
    `NAME: ${p.name}`,
    `ROLE: ${p.role}`,
    `BUILDING: ${p.building}`,
    `CAN OFFER / HELP WITH: ${p.offers.join(", ")}`,
    `LOOKING FOR / NEEDS: ${p.needs.join(", ")}`,
    `TOPICS: ${p.tags.join(", ")}`,
  ].join("\n");
}
