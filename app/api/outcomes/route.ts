import { NextResponse } from "next/server";
import { getOutcomes, getPerson, recordOutcome } from "@/lib/store";
import { ingestOutcome } from "@/lib/hydra";
import { outcomeLearning } from "@/lib/outcomeCopy";
import type { IntroOutcome, OutcomeRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_OUTCOMES = new Set<IntroOutcome>([
  "helpful",
  "not_useful",
  "already_knew",
  "working_together",
]);

export async function GET() {
  const events = getOutcomes()
    .sort((a, b) => b.timestamp - a.timestamp)
    .map((o) => {
      const aName = getPerson(o.aId)?.name ?? o.aId;
      const bName = getPerson(o.bId)?.name ?? o.bId;
      const { headline } = outcomeLearning(o.outcome, aName, bName);
      return { ...o, aName, bName, headline };
    });
  return NextResponse.json({ events });
}

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const { matchId, aId, bId, outcome } = body as Record<string, string>;
  if (!matchId || !aId || !bId || !VALID_OUTCOMES.has(outcome as IntroOutcome)) {
    return NextResponse.json({ error: "missing or invalid fields" }, { status: 400 });
  }

  const record: OutcomeRecord = {
    matchId,
    aId,
    bId,
    outcome: outcome as IntroOutcome,
    timestamp: Date.now(),
  };

  recordOutcome(record);

  const aName = getPerson(aId)?.name ?? aId;
  const bName = getPerson(bId)?.name ?? bId;
  const learning = outcomeLearning(record.outcome, aName, bName);

  ingestOutcome(record, aName, bName).catch(() => {});

  return NextResponse.json({ ok: true, record, learning, aName, bName });
}
