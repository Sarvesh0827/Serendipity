import { NextResponse } from "next/server";
import { getPeople, getPerson, setMatchesForPerson, connectorSummary, applyOutcomeMemory } from "@/lib/store";
import { recall, hydraEnabled } from "@/lib/hydra";
import { brokerMatches, configuredProvider } from "@/lib/nebius";
import type { LLMProvider, Match } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    // empty body => broker for everyone
  }

  const targetId = body.personId ? String(body.personId) : null;
  const people = getPeople();

  const targets = targetId
    ? [getPerson(targetId)].filter(Boolean)
    : people;

  if (targets.length === 0) {
    return NextResponse.json({ error: "no target" }, { status: 404 });
  }

  const all: Match[] = [];
  try {
    for (const target of targets) {
      if (!target) continue;
      const candidates = people.filter((p) => p.id !== target.id);

      // Recall grounding from HydraDB based on what the target needs / is building.
      const query = [target.building, ...target.needs, ...target.offers]
        .filter(Boolean)
        .join(". ");
      const evidence = await recall(query);

      // Build per-person connector-reputation map so both the LLM prompt and
      // each resulting Match can carry which specific memory shaped this intro.
      const entries: [string, string][] = candidates.map((c) => [
        c.id,
        connectorSummary(c.id, c.name),
      ]);
      const summaryByPerson = new Map<string, string>(entries);

      let matches = await brokerMatches(
        target,
        candidates,
        evidence,
        summaryByPerson
      );
      matches = applyOutcomeMemory(target.id, matches);
      setMatchesForPerson(target.id, matches);
      all.push(...matches);
    }
  } catch (err) {
    console.error("[broker] unhandled error", err);
    return NextResponse.json(
      { error: "broker failed", matches: [], usedHydra: false, provider: "heuristic" },
      { status: 500 }
    );
  }

  // Report the provider that actually produced matches.
  const providerOrder: LLMProvider[] = ["nebius", "google", "heuristic"];
  const provider =
    providerOrder.find((p) => all.some((m) => m.source === p)) ??
    configuredProvider();

  return NextResponse.json({
    matches: all,
    usedHydra: hydraEnabled(),
    provider,
  });
}
