import type { Evidence, HydraStatus, Person } from "@/lib/types";
import { profileToText } from "@/lib/types";

// HydraDB REST wrapper.
// Base URL + endpoints per docs.hydradb.com. Exact field names should be
// confirmed against the live docs; this module degrades gracefully (every
// function is a no-op that returns a safe default) when HYDRA_API_KEY is unset
// or any request fails, so the app always runs.

const BASE_URL = process.env.HYDRA_BASE_URL || "https://api.hydradb.com";
const API_KEY = process.env.HYDRA_API_KEY;
const TENANT = process.env.HYDRA_TENANT || "event_pool";

export function hydraEnabled(): boolean {
  return Boolean(API_KEY);
}

function authHeaders(): Record<string, string> {
  return { Authorization: `Bearer ${API_KEY}` };
}

async function safeJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Ingest a single person's profile as a knowledge source.
 * Uploads the profile as a small text file via multipart/form-data, which is
 * the most stable documented ingestion path.
 * Returns the HydraDB source ids (empty array if disabled/failed).
 */
export async function ingestProfile(person: Person): Promise<string[]> {
  if (!hydraEnabled()) return [];
  try {
    const text = profileToText(person);
    const form = new FormData();
    form.append("tenant_id", TENANT);
    const blob = new Blob([text], { type: "text/plain" });
    form.append("files", blob, `${person.id}.txt`);

    const res = await fetch(`${BASE_URL}/ingestion/upload_knowledge`, {
      method: "POST",
      headers: authHeaders(),
      body: form,
    });
    if (!res.ok) {
      console.warn("[hydra] upload_knowledge failed", res.status);
      return [];
    }
    const data = (await safeJson(res)) as Record<string, unknown> | null;
    return extractSourceIds(data);
  } catch (err) {
    console.warn("[hydra] ingestProfile error", err);
    return [];
  }
}

function extractSourceIds(data: Record<string, unknown> | null): string[] {
  if (!data) return [];
  const candidates = [
    data["source_ids"],
    data["file_ids"],
    data["ids"],
    (data["data"] as Record<string, unknown> | undefined)?.["source_ids"],
  ];
  for (const c of candidates) {
    if (Array.isArray(c)) return c.map((x) => String(x));
  }
  // Sometimes a single id or an array of objects is returned.
  if (Array.isArray(data["sources"])) {
    return (data["sources"] as Array<Record<string, unknown>>)
      .map((s) => String(s.id ?? s.source_id ?? ""))
      .filter(Boolean);
  }
  return [];
}

/** Poll processing status for the given source ids. */
export async function pollStatus(sourceIds: string[]): Promise<HydraStatus> {
  if (!hydraEnabled() || sourceIds.length === 0) return "disabled";
  try {
    const params = new URLSearchParams();
    params.set("tenant_id", TENANT);
    params.set("file_ids", sourceIds.join(","));
    const res = await fetch(
      `${BASE_URL}/ingestion/verify_processing?${params.toString()}`,
      { method: "POST", headers: authHeaders() }
    );
    if (!res.ok) return "processing";
    const data = (await safeJson(res)) as Record<string, unknown> | null;
    return extractStatus(data);
  } catch {
    return "processing";
  }
}

function extractStatus(data: Record<string, unknown> | null): HydraStatus {
  if (!data) return "processing";
  const list =
    (data["statuses"] as Array<Record<string, unknown>> | undefined) ||
    ((data["data"] as Record<string, unknown> | undefined)?.[
      "statuses"
    ] as Array<Record<string, unknown>> | undefined);
  const raw =
    (list && list[0] && (list[0].indexing_status ?? list[0].status)) ||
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
 * Recall context from the shared pool that is relevant to a query.
 * Returns grounding evidence snippets (empty if disabled/failed) used to make
 * the broker's rationale cite real stored facts.
 */
export async function recall(query: string, maxResults = 8): Promise<Evidence[]> {
  if (!hydraEnabled()) return [];
  try {
    const res = await fetch(`${BASE_URL}/recall/full_recall`, {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        tenant_id: TENANT,
        query,
        max_results: maxResults,
        graph_context: true,
      }),
    });
    if (!res.ok) {
      console.warn("[hydra] full_recall failed", res.status);
      return [];
    }
    const data = (await safeJson(res)) as Record<string, unknown> | null;
    return extractEvidence(data);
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
      const content = String(c.chunk_content ?? c.content ?? c.text ?? "").trim();
      if (!content) return null;
      const sid = c.source_id ?? c.id;
      const title = sid ? titleById.get(String(sid)) : undefined;
      return { snippet: content, sourceTitle: title } as Evidence;
    })
    .filter((e): e is Evidence => Boolean(e));
}
