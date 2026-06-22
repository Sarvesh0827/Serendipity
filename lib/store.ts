import type { IntroOutcome, Match, OutcomeRecord, Person, PersonHistory } from "@/lib/types";
import { SEED_PEOPLE } from "@/data/seed";

type Store = {
  people: Person[];
  matches: Match[];
  outcomes: OutcomeRecord[];
  seeded: boolean;
};

const g = globalThis as unknown as { __relay?: Store };

function getStore(): Store {
  if (!g.__relay) {
    g.__relay = { people: [], matches: [], outcomes: [], seeded: false };
  }
  const store = g.__relay;
  // Guard against stale in-memory stores from before outcomes was added.
  if (!store.outcomes) store.outcomes = [];
  if (!store.seeded) {
    store.people = SEED_PEOPLE.map((p) => ({
      ...p,
      offers: [...p.offers],
      needs: [...p.needs],
      tags: [...p.tags],
      hydraStatus: "disabled",
    }));
    store.seeded = true;
  }
  return store;
}

export function getPeople(): Person[] {
  return getStore().people;
}

export function getPerson(id: string): Person | undefined {
  return getStore().people.find((p) => p.id === id);
}

export function addPerson(p: Person): Person {
  const store = getStore();
  const existing = store.people.findIndex((x) => x.id === p.id);
  if (existing >= 0) {
    store.people[existing] = p;
  } else {
    store.people.push(p);
  }
  return p;
}

export function updatePerson(id: string, patch: Partial<Person>): void {
  const store = getStore();
  const idx = store.people.findIndex((p) => p.id === id);
  if (idx >= 0) store.people[idx] = { ...store.people[idx], ...patch };
}

export function getMatches(): Match[] {
  return getStore().matches;
}

export function setMatchesForPerson(personId: string, matches: Match[]): void {
  const store = getStore();
  // Drop prior matches that involve this person as the broker target (aId),
  // then add the freshly computed ones. Keep matches from other targets.
  store.matches = store.matches.filter((m) => m.aId !== personId);
  store.matches.push(...matches);
}

export function clearMatches(): void {
  getStore().matches = [];
}

// ---- Outcome / connector-reputation storage ----

export function recordOutcome(record: OutcomeRecord): void {
  const store = getStore();
  // Replace any prior outcome for the same match.
  store.outcomes = store.outcomes.filter((o) => o.matchId !== record.matchId);
  store.outcomes.push(record);
  // Mirror onto the in-memory match so the UI reflects it immediately.
  const m = store.matches.find((x) => x.id === record.matchId);
  if (m) m.outcome = record.outcome;
}

export function getOutcomes(): OutcomeRecord[] {
  return getStore().outcomes;
}

/**
 * Returns a plain-text summary of a person's connector reputation based on
 * stored outcome records. Used to prime the broker's system prompt.
 */
export function connectorSummary(personId: string, name: string): string {
  const store = getStore();
  const asConnector = store.outcomes.filter(
    (o) => o.aId === personId || o.bId === personId
  );
  if (asConnector.length === 0) return "";

  const counts: Record<IntroOutcome, number> = {
    helpful: 0,
    not_useful: 0,
    already_knew: 0,
    working_together: 0,
  };
  for (const o of asConnector) counts[o.outcome]++;

  const parts: string[] = [];
  if (counts.helpful > 0) parts.push(`${counts.helpful} marked helpful`);
  if (counts.working_together > 0)
    parts.push(`${counts.working_together} led to active collaboration`);
  if (counts.not_useful > 0)
    parts.push(`${counts.not_useful} not useful`);

  return `${name} has ${asConnector.length} tracked intro outcome(s): ${parts.join(", ")}.`;
}

/** Case-insensitive exact name lookup — used for returning-user recognition. */
export function findPersonByName(name: string): Person | undefined {
  const needle = name.trim().toLowerCase();
  return getStore().people.find((p) => p.name.toLowerCase() === needle);
}

/**
 * Returns a person's full intro history (who they were matched with and what
 * outcomes were recorded). Drives the "Welcome back, here's what I remember"
 * panel.
 */
export function getPersonHistory(personId: string): PersonHistory | null {
  const store = getStore();
  const person = store.people.find((p) => p.id === personId);
  if (!person) return null;

  const intros = store.matches
    .filter((m) => m.aId === personId || m.bId === personId)
    .map((m) => {
      const partnerId = m.aId === personId ? m.bId : m.aId;
      const partner = store.people.find((p) => p.id === partnerId);
      return {
        matchId: m.id,
        partnerId,
        partnerName: partner?.name ?? partnerId,
        partnerRole: partner?.role ?? "",
        complementarity: m.complementarity,
        outcome: m.outcome ?? null,
        createdAt: m.createdAt,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  return { person, intros };
}

/** Undirected pair key for match/outcome lookups. */
export function pairKey(aId: string, bId: string): string {
  return [aId, bId].sort().join("__");
}

/** Pairs the user marked as already_knew — broker should skip these. */
export function blockedPairKeys(): Set<string> {
  const keys = new Set<string>();
  for (const o of getStore().outcomes) {
    if (o.outcome === "already_knew") keys.add(pairKey(o.aId, o.bId));
  }
  return keys;
}

/**
 * Apply stored outcome memory to broker results: drop blocked pairs,
 * boost confidence when connector reputation exists, mark memoryInfluenced.
 */
export function applyOutcomeMemory(
  targetId: string,
  matches: Match[]
): Match[] {
  const blocked = blockedPairKeys();
  const notUsefulPartners = new Set<string>();
  for (const o of getStore().outcomes) {
    if (o.outcome !== "not_useful") continue;
    if (o.aId === targetId) notUsefulPartners.add(o.bId);
    if (o.bId === targetId) notUsefulPartners.add(o.aId);
  }

  return matches
    .filter((m) => !blocked.has(pairKey(m.aId, m.bId)))
    .map((m) => {
      const partnerId = m.aId === targetId ? m.bId : m.aId;
      const partner = getStore().people.find((p) => p.id === partnerId);
      const rep = partner
        ? connectorSummary(partnerId, partner.name)
        : "";
      const penalized = notUsefulPartners.has(partnerId);
      let confidence = m.confidence;
      if (rep) confidence = Math.min(0.98, confidence + 0.08);
      if (penalized) confidence = Math.max(0.3, confidence - 0.2);
      return {
        ...m,
        confidence,
        memoryInfluenced: Boolean(m.memoryInfluenced || rep || penalized),
        connectorContext: m.connectorContext || rep || undefined,
      };
    })
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 3);
}

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "person"}-${suffix}`;
}
