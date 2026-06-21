import { NextResponse } from "next/server";
import { addPerson, getPeople, slugify, updatePerson } from "@/lib/store";
import { ingestProfile, pollStatus, hydraEnabled } from "@/lib/hydra";
import { configuredProvider } from "@/lib/nebius";
import type { Person } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    people: getPeople(),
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

  const person: Person = {
    id: slugify(name),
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
