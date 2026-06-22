import { NextResponse } from "next/server";
import { addPerson, findPersonByName, getPersonHistory, getPeople, slugify, updatePerson } from "@/lib/store";
import { ingestProfile, pollStatus, hydraEnabled } from "@/lib/hydra";
import { configuredProvider } from "@/lib/nebius";
import type { Person } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const lookup = searchParams.get("lookup");

  if (lookup) {
    const person = findPersonByName(lookup);
    if (!person) return NextResponse.json({ person: null, history: null });
    const history = getPersonHistory(person.id);
    return NextResponse.json({ person, history });
  }

  const people = getPeople();

  // If HydraDB just became active (key was added after server start), kick off
  // background ingestion for any seed people still sitting at "disabled".
  // Fire-and-forget — people are matchable immediately via in-memory store.
  if (hydraEnabled()) {
    const uningested = people.filter(
      (p) =>
        !p.isLive &&
        (p.hydraStatus === "disabled" ||
          p.hydraStatus === "errored" ||
          !p.sourceIds?.length)
    );
    if (uningested.length > 0) {
      console.log(`[hydra] queuing ingestion for ${uningested.length} seed people`);
      Promise.all(
        uningested.map(async (p) => {
          updatePerson(p.id, { hydraStatus: "queued" });
          try {
            const sourceIds = await ingestProfile(p);
            if (sourceIds.length > 0) {
              updatePerson(p.id, { sourceIds, hydraStatus: "processing" });
              const status = await pollStatus(sourceIds);
              updatePerson(p.id, { hydraStatus: status });
            }
          } catch {
            updatePerson(p.id, { hydraStatus: "errored" });
          }
        })
      ).catch(() => {});
    }
  }

  return NextResponse.json({
    people,
    hydraEnabled: hydraEnabled(),
    provider: configuredProvider(),
  });
}

function toList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === "string")
    return v
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
  return [];
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const name = String(body.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  // If caller passes an existing id (returning user update), reuse it so
  // match history stays linked. Otherwise mint a fresh slug.
  const existingId = typeof body.id === "string" ? body.id.trim() : "";
  const person: Person = {
    id: existingId || slugify(name),
    name,
    role: String(body.role ?? "Participant").trim() || "Participant",
    building: String(body.building ?? "").trim(),
    offers: toList(body.offers),
    needs: toList(body.needs),
    tags: toList(body.tags),
    isLive: true,
    hydraStatus: hydraEnabled() ? "queued" : "disabled",
  };

  addPerson(person);

  // Ingest into HydraDB in the background; the person is matchable immediately
  // via in-memory candidates, and recall grounding improves once indexed.
  if (hydraEnabled()) {
    ingestProfile(person)
      .then(async (sourceIds) => {
        updatePerson(person.id, { sourceIds, hydraStatus: "processing" });
        const status = await pollStatus(sourceIds);
        updatePerson(person.id, { hydraStatus: status });
      })
      .catch(() => updatePerson(person.id, { hydraStatus: "errored" }));
  }

  return NextResponse.json({ person });
}
