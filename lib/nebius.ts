import OpenAI from "openai";
import type { Evidence, LLMProvider, Match, Person } from "@/lib/types";
import { profileToText } from "@/lib/types";

// LLM providers, tried in order: Nebius (primary) -> Google Gemini (fallback)
// -> deterministic heuristic (final fallback, no key needed).
// Both Nebius and Google expose OpenAI-compatible endpoints, so one client
// shape works for both.

type ProviderConfig = {
  name: Exclude<LLMProvider, "heuristic">;
  apiKey: string | undefined;
  baseURL: string;
  model: string;
};

const NEBIUS: ProviderConfig = {
  name: "nebius",
  apiKey: process.env.NEBIUS_API_KEY,
  baseURL: process.env.NEBIUS_BASE_URL || "https://api.tokenfactory.nebius.com/v1/",
  model: process.env.NEBIUS_MODEL || "meta-llama/Meta-Llama-3.1-70B-Instruct",
};

const GOOGLE: ProviderConfig = {
  name: "google",
  // Google AI Studio key (accepts GOOGLE_API_KEY or GEMINI_API_KEY).
  apiKey: process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY,
  baseURL:
    process.env.GOOGLE_BASE_URL ||
    "https://generativelanguage.googleapis.com/v1beta/openai/",
  model: process.env.GOOGLE_MODEL || "gemini-2.0-flash",
};

export function nebiusEnabled(): boolean {
  return Boolean(NEBIUS.apiKey);
}

export function googleEnabled(): boolean {
  return Boolean(GOOGLE.apiKey);
}

/** The provider that will be used given current configuration. */
export function configuredProvider(): LLMProvider {
  if (nebiusEnabled()) return "nebius";
  if (googleEnabled()) return "google";
  return "heuristic";
}

type RawIntro = {
  partnerId?: string;
  complementarity?: string;
  rationale?: string;
  whyNow?: string;
  confidence?: number;
  citedFacts?: string[];
};

const SYSTEM_PROMPT = `You are an opportunity broker for a community of people.
Your job is to find the most valuable, NON-OBVIOUS introductions for a target person.

Rules:
- Favor COMPLEMENTARITY: one person needs something the other can offer (need <-> offer), in BOTH directions when possible.
- Do NOT match on surface similarity (two people in the same field is boring). Reward matches that the people themselves would not have found.
- Ground every rationale in SPECIFIC facts from the profiles. Quote concrete details (what they're building, a specific need or offer).
- "whyNow" should explain why this intro is worth making at this moment.
- Return 2-3 of the strongest intros only. Skip weak ones.

Respond with ONLY a JSON object of the form:
{"intros":[{"partnerId":"<id>","complementarity":"<short label, e.g. 'iOS skills <-> consumer use case'>","rationale":"<2 sentences citing specific facts>","whyNow":"<1 sentence>","confidence":<0-1>,"citedFacts":["<fact>","<fact>"]}]}
No prose, no markdown fences.`;

export async function brokerMatches(
  target: Person,
  candidates: Person[],
  evidence: Evidence[],
  /** Map of personId -> connector-reputation sentence, one per candidate. */
  summaryByPerson: Map<string, string> = new Map()
): Promise<Match[]> {
  const connectorSummaries = [...summaryByPerson.values()].filter(Boolean);
  const hasMemory = connectorSummaries.length > 0 || evidence.length > 0;
  const providers = [NEBIUS, GOOGLE].filter((p) => Boolean(p.apiKey));

  for (const provider of providers) {
    try {
      console.log(`[broker] calling ${provider.name} (${provider.model}) for ${target.name}`);
      const intros = await callProvider(
        provider,
        target,
        candidates,
        evidence,
        connectorSummaries
      );
      const matches = introsToMatches(
        target,
        candidates,
        intros,
        provider.name,
        hasMemory,
        summaryByPerson
      );
      if (matches.length > 0) {
        console.log(`[broker] ${provider.name} → ${matches.length} matches for ${target.name}`);
        return matches;
      }
      console.warn(`[broker] ${provider.name} returned no usable intros for ${target.name}`);
    } catch (err) {
      console.warn(`[broker] ${provider.name} failed for ${target.name}, trying next`, (err as Error).message);
    }
  }

  console.log(`[broker] heuristic fallback for ${target.name}`);
  return heuristicMatches(target, candidates, hasMemory, summaryByPerson);
}

async function callProvider(
  provider: ProviderConfig,
  target: Person,
  candidates: Person[],
  evidence: Evidence[],
  connectorSummaries: string[]
): Promise<RawIntro[]> {
  const candidateBlock = candidates
    .map((c) => profileToText(c))
    .join("\n---\n");
  const evidenceBlock = evidence.length
    ? `\n\nRELEVANT CONTEXT RECALLED FROM MEMORY (HydraDB):\n${evidence
        .map((e) => `- ${e.snippet}`)
        .join("\n")}`
    : "";
  const reputationBlock = connectorSummaries.length
    ? `\n\nCONNECTOR REPUTATION (from past intro outcomes — use this to boost confidence and strengthen rationale):\n${connectorSummaries.map((s) => `- ${s}`).join("\n")}`
    : "";

  const userPrompt = `TARGET PERSON:\n${profileToText(target)}\n\nCANDIDATES (choose partnerId only from these):\n${candidateBlock}${evidenceBlock}${reputationBlock}`;

  const openai = new OpenAI({
    baseURL: provider.baseURL,
    apiKey: provider.apiKey,
  });
  const messages = [
    { role: "system" as const, content: SYSTEM_PROMPT },
    { role: "user" as const, content: userPrompt },
  ];

  // Prefer JSON mode; some models reject response_format, so retry without it.
  let content = "";
  try {
    const res = await openai.chat.completions.create({
      model: provider.model,
      temperature: 0.4,
      messages,
      response_format: { type: "json_object" },
    });
    content = res.choices[0]?.message?.content ?? "";
  } catch {
    const res = await openai.chat.completions.create({
      model: provider.model,
      temperature: 0.4,
      messages,
    });
    content = res.choices[0]?.message?.content ?? "";
  }

  return parseIntros(content);
}

function parseIntros(content: string): RawIntro[] {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    const obj = JSON.parse(cleaned);
    if (Array.isArray(obj)) return obj as RawIntro[];
    if (Array.isArray(obj.intros)) return obj.intros as RawIntro[];
    return [];
  } catch {
    // Try to salvage the first JSON object in the string.
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        const obj = JSON.parse(match[0]);
        return Array.isArray(obj.intros) ? obj.intros : [];
      } catch {
        return [];
      }
    }
    return [];
  }
}

function introsToMatches(
  target: Person,
  candidates: Person[],
  intros: RawIntro[],
  source: LLMProvider,
  memoryInfluenced = false,
  summaryByPerson: Map<string, string> = new Map()
): Match[] {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const out: Match[] = [];
  for (const intro of intros) {
    const partner = intro.partnerId ? byId.get(intro.partnerId) : undefined;
    if (!partner) continue;
    const connectorContext = summaryByPerson.get(partner.id) || undefined;
    out.push({
      id: `${target.id}__${partner.id}`,
      aId: target.id,
      bId: partner.id,
      complementarity: intro.complementarity?.trim() || "complementary",
      rationale:
        intro.rationale?.trim() ||
        `${target.name} and ${partner.name} look complementary.`,
      whyNow: intro.whyNow?.trim() || "Both are active right now.",
      confidence:
        typeof intro.confidence === "number"
          ? Math.max(0, Math.min(1, intro.confidence))
          : 0.7,
      citedFacts: Array.isArray(intro.citedFacts)
        ? intro.citedFacts.map((f) => String(f)).slice(0, 4)
        : [],
      source,
      memoryInfluenced,
      connectorContext,
      createdAt: Date.now(),
    });
  }
  return out.slice(0, 3);
}

// ---- Deterministic fallback (no API key needed) ----

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function overlapScore(a: string[], b: string[]): { score: number; hits: string[] } {
  const bWords = new Set(b.flatMap((x) => norm(x).split(" ")).filter((w) => w.length > 2));
  const hits: string[] = [];
  let score = 0;
  for (const item of a) {
    const words = norm(item).split(" ").filter((w) => w.length > 2);
    if (words.some((w) => bWords.has(w))) {
      score += 1;
      hits.push(item);
    }
  }
  return { score, hits };
}

export function heuristicMatches(
  target: Person,
  candidates: Person[],
  memoryInfluenced = false,
  summaryByPerson: Map<string, string> = new Map()
): Match[] {
  const scored = candidates
    .filter((c) => c.id !== target.id)
    .map((c) => {
      // target's needs met by candidate's offers + candidate's needs met by target's offers
      const aToB = overlapScore(target.needs, c.offers);
      const bToA = overlapScore(c.needs, target.offers);
      const tagOverlap = overlapScore(target.tags, c.tags).score;
      const mutual = aToB.score > 0 && bToA.score > 0;
      const score = aToB.score * 2 + bToA.score * 2 + (mutual ? 3 : 0) + tagOverlap;
      return { c, aToB, bToA, tagOverlap, mutual, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return scored.map(({ c, aToB, bToA, mutual, score }) => {
    const facts: string[] = [];
    if (aToB.hits.length)
      facts.push(`${target.name} needs ${aToB.hits[0]}; ${c.name} offers it.`);
    if (bToA.hits.length)
      facts.push(`${c.name} needs ${bToA.hits[0]}; ${target.name} offers it.`);
    const rationale = mutual
      ? `${target.name} (${target.role}) and ${c.name} (${c.role}) are mutually complementary: ${facts.join(" ")}`
      : `${c.name} (${c.role}) can help with what ${target.name} is building: ${facts.join(" ") || c.building}.`;
    return {
      id: `${target.id}__${c.id}`,
      aId: target.id,
      bId: c.id,
      complementarity: mutual
        ? "mutual need <-> offer"
        : "their offer -> your need",
      rationale,
      whyNow: `${c.name} is here now and ${
        mutual ? "you each have exactly what the other is missing" : "directly relevant to your current build"
      }.`,
      confidence: Math.min(0.95, 0.5 + score * 0.08),
      citedFacts: facts,
      source: "heuristic" as const,
      memoryInfluenced,
      connectorContext: summaryByPerson.get(c.id) || undefined,
      createdAt: Date.now(),
    };
  });
}
