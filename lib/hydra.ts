import type { Evidence, HydraStatus, OutcomeRecord, Person } from "@/lib/types";
import { profileToText } from "@/lib/types";

// HydraDB REST wrapper (v2 API).
// Docs: https://docs.hydradb.com/api-reference/v2/
// v1 paths (/ingestion/*, /recall/*) return 404 on current HydraDB — use v2.

const BASE_URL = process.env.HYDRA_BASE_URL || "https://api.hydradb.com";
const API_KEY = process.env.HYDRA_API_KEY;
const TENANT = process.env.HYDRA_TENANT || "default-tenant";

export function hydraEnabled(): boolean {
  return Boolean(API_KEY);
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Authorization: `Bearer ${API_KEY}`,
    "API-Version": "2",
    ...extra,
  };
}

async function safeJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function logHydraFailure(label: string, res: Response): Promise<void> {
  const body = await safeJson(res);
  console.warn(`[hydra] ${label} failed`, res.status, body);
}

/** Unwrap v2 envelope: { success, data, error } → data */
function unwrapData(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.data && typeof obj.data === "object")
    return obj.data as Record<string, unknown>;
  return obj;
}

/**
 * Ingest a single person's profile as a knowledge source (v2).
 * POST /context/ingest with type=knowledge + documents upload.
 */
export async function ingestProfile(person: Person): Promise<string[]> {
  if (!hydraEnabled()) return [];
  try {
    const text = profileToText(person);
    const form = new FormData();
    form.append("type", "knowledge");
    form.append("tenant_id", TENANT);
    form.append("upsert", "true");
    const blob = new Blob([text], { type: "text/plain" });
    form.append("documents", blob, `${person.id}.txt`);
    form.append(
      "document_metadata",
      JSON.stringify([
        {
          id: person.id,
          metadata: { person_id: person.id, name: person.name, role: person.role },
        },
      ])
    );

    const res = await fetch(`${BASE_URL}/context/ingest`, {
      method: "POST",
      headers: authHeaders(),
      body: form,
    });
    if (!res.ok) {
      await logHydraFailure("context/ingest", res);
      return [];
    }
    const raw = await safeJson(res);
    const data = unwrapData(raw);
    const ids = extractSourceIds(data);
    if (ids.length > 0) {
      console.log(`[hydra] ingested ${person.name} → ${ids.join(", ")}`);
    }
    return ids;
  } catch (err) {
    console.warn("[hydra] ingestProfile error", err);
    return [];
  }
}

function extractSourceIds(data: Record<string, unknown> | null): string[] {
  if (!data) return [];
  // v2: { results: [{ id, status }] }
  if (Array.isArray(data.results)) {
    return (data.results as Array<Record<string, unknown>>)
      .map((r) => String(r.id ?? ""))
      .filter(Boolean);
  }
  // v1 fallback shapes
  const candidates = [
    data["source_ids"],
    data["file_ids"],
    data["ids"],
  ];
  for (const c of candidates) {
    if (Array.isArray(c)) return c.map((x) => String(x));
  }
  if (Array.isArray(data["sources"])) {
    return (data["sources"] as Array<Record<string, unknown>>)
      .map((s) => String(s.id ?? s.source_id ?? ""))
      .filter(Boolean);
  }
  return [];
}

/** Poll indexing status for the given source ids (v2). GET /context/status */
export async function pollStatus(sourceIds: string[]): Promise<HydraStatus> {
  if (!hydraEnabled() || sourceIds.length === 0) return "disabled";
  try {
    const params = new URLSearchParams();
    params.set("tenant_id", TENANT);
    for (const id of sourceIds) params.append("ids", id);

    const res = await fetch(`${BASE_URL}/context/status?${params.toString()}`, {
      method: "GET",
      headers: authHeaders(),
    });
    if (!res.ok) {
      await logHydraFailure("context/status", res);
      return "processing";
    }
    const raw = await safeJson(res);
    const data = unwrapData(raw);
    return extractStatus(data);
  } catch {
    return "processing";
  }
}

function extractStatus(data: Record<string, unknown> | null): HydraStatus {
  if (!data) return "processing";
  const list =
    (data["statuses"] as Array<Record<string, unknown>> | undefined) || [];
  const raw =
    (list[0] && (list[0].indexing_status ?? list[0].status)) ||
    data["status"] ||
    "processing";
  const s = String(raw);
  if (
    s === "queued" ||
    s === "processing" ||
    s === "graph_creation" ||
    s === "completed" ||
    s === "errored"
  ) {
    return s;
  }
  return "processing";
}

/**
 * Persist an introduction outcome to HydraDB as a knowledge document.
 */
export async function ingestOutcome(
  record: OutcomeRecord,
  aName: string,
  bName: string
): Promise<void> {
  if (!hydraEnabled()) return;
  const OUTCOME_LABELS: Record<string, string> = {
    helpful: "was marked helpful",
    not_useful: "was marked not useful",
    already_knew: "they already knew each other",
    working_together: "led to active collaboration",
  };
  const label = OUTCOME_LABELS[record.outcome] ?? record.outcome;
  const text = [
    `INTRO_OUTCOME`,
    `Match: ${aName} <-> ${bName}`,
    `Outcome: ${label}`,
    `Timestamp: ${new Date(record.timestamp).toISOString()}`,
    `MatchId: ${record.matchId}`,
  ].join("\n");

  try {
    const form = new FormData();
    form.append("type", "knowledge");
    form.append("tenant_id", TENANT);
    form.append("upsert", "true");
    const blob = new Blob([text], { type: "text/plain" });
    form.append("documents", blob, `outcome-${record.matchId}.txt`);
    form.append(
      "document_metadata",
      JSON.stringify([{ id: record.matchId, metadata: { type: "intro_outcome" } }])
    );

    const res = await fetch(`${BASE_URL}/context/ingest`, {
      method: "POST",
      headers: authHeaders(),
      body: form,
    });
    if (!res.ok) await logHydraFailure("ingestOutcome", res);
    else console.log(`[hydra] outcome saved: ${aName} × ${bName} → ${label}`);
  } catch (err) {
    console.warn("[hydra] ingestOutcome error", err);
  }
}

/**
 * Recall context from HydraDB (v2). POST /query with type=knowledge.
 */
export async function recall(query: string, maxResults = 8): Promise<Evidence[]> {
  if (!hydraEnabled()) return [];
  try {
    const res = await fetch(`${BASE_URL}/query`, {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        tenant_id: TENANT,
        query,
        type: "knowledge",
        max_results: maxResults,
        graph_context: true,
        mode: "fast",
      }),
    });
    if (!res.ok) {
      await logHydraFailure("query", res);
      return [];
    }
    const raw = await safeJson(res);
    const data = unwrapData(raw);
    const evidence = extractEvidence(data);
    if (evidence.length > 0) {
      console.log(`[hydra] recall "${query.slice(0, 40)}…" → ${evidence.length} chunks`);
    }
    return evidence;
  } catch (err) {
    console.warn("[hydra] recall error", err);
    return [];
  }
}

function extractEvidence(data: Record<string, unknown> | null): Evidence[] {
  if (!data) return [];
  const chunks =
    (data["chunks"] as Array<Record<string, unknown>> | undefined) || [];
  const sources =
    (data["sources"] as Array<Record<string, unknown>> | undefined) || [];
  const titleById = new Map<string, string>();
  for (const s of sources) {
    if (s.id) titleById.set(String(s.id), String(s.title ?? ""));
  }
  return chunks
    .map((c) => {
      const content = String(
        c.chunk_content ?? c.content ?? c.text ?? ""
      ).trim();
      if (!content) return null;
      const sid = c.source_id ?? c.id;
      const title = sid ? titleById.get(String(sid)) : undefined;
      return { snippet: content, sourceTitle: title } as Evidence;
    })
    .filter((e): e is Evidence => Boolean(e));
}
