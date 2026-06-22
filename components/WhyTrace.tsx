"use client";

import { useState } from "react";
import type { IntroOutcome, Match, Person } from "@/lib/types";
import { outcomeLearning } from "@/lib/outcomeCopy";

const REACTIONS: { outcome: IntroOutcome; emoji: string; label: string }[] = [
  { outcome: "helpful", emoji: "👍", label: "Helpful" },
  { outcome: "not_useful", emoji: "👎", label: "Not useful" },
  { outcome: "already_knew", emoji: "🤝", label: "Already knew" },
  { outcome: "working_together", emoji: "🚀", label: "Working together" },
];

export default function WhyTrace({
  match,
  people,
  onClose,
  onOutcome,
  onEvolve,
  evolving = false,
  evolveNotice,
}: {
  match: Match;
  people: Person[];
  onClose: () => void;
  onOutcome?: (
    matchId: string,
    outcome: IntroOutcome,
    learning: { headline: string; effect: string },
    aName: string,
    bName: string
  ) => void;
  onEvolve?: (personId: string) => void;
  evolving?: boolean;
  evolveNotice?: string | null;
}) {
  const a = people.find((p) => p.id === match.aId);
  const b = people.find((p) => p.id === match.bId);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<IntroOutcome | null>(match.outcome ?? null);
  const [learning, setLearning] = useState<{ headline: string; effect: string } | null>(
    match.outcome ? outcomeLearning(match.outcome, a?.name ?? "", b?.name ?? "") : null
  );
  const [justSaved, setJustSaved] = useState(false);

  if (!a || !b) return null;

  async function react(outcome: IntroOutcome) {
    if (saving || !a || !b) return;
    setSaving(true);
    try {
      const res = await fetch("/api/outcomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: match.id,
          aId: match.aId,
          bId: match.bId,
          outcome,
        }),
      });
      const data = await res.json();
      const learned =
        data.learning ?? outcomeLearning(outcome, a.name, b.name);
      setSaved(outcome);
      setLearning(learned);
      setJustSaved(true);
      onOutcome?.(match.id, outcome, learned, a.name, b.name);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex max-h-[min(85vh,680px)] w-[340px] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel-2)] shadow-xl">
      {/* Header — always visible */}
      <div className="shrink-0 border-b border-[var(--border)] p-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wider text-[var(--muted)]">
              Why these two, now?
            </div>
            <div className="mt-1 text-lg font-semibold">
              {a.name} <span className="text-[var(--accent)]">×</span> {b.name}
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-[var(--muted)] hover:bg-[var(--panel)] hover:text-white"
          >
            ✕
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1 text-xs">
            <span className="text-[var(--muted)]">complementarity:</span>
            <span className="font-medium">{match.complementarity}</span>
          </span>
          {match.memoryInfluenced && (
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-400">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
              memory informed
            </span>
          )}
        </div>
      </div>

      {/* Scrollable body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-3">
        <p className="text-sm leading-relaxed text-[var(--foreground)]/90">
          {match.rationale}
        </p>

        <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-3">
          <div className="text-xs uppercase tracking-wider text-[var(--muted)]">
            Why now
          </div>
          <p className="mt-1 text-sm">{match.whyNow}</p>
        </div>

        {match.citedFacts.length > 0 && (
          <div className="mt-3">
            <div className="mb-1 text-xs uppercase tracking-wider text-[var(--muted)]">
              Grounded in
            </div>
            <ul className="space-y-1">
              {match.citedFacts.map((f, i) => (
                <li
                  key={i}
                  className="flex gap-2 text-sm text-[var(--foreground)]/80"
                >
                  <span className="text-[var(--accent)]">•</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {match.connectorContext && (
          <div className="mt-3 rounded-lg border border-violet-500/30 bg-violet-500/8 p-3">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-violet-400">
              <span>🧠</span>
              <span>Memory that shaped this</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--foreground)]/80">
              {match.connectorContext}
            </p>
          </div>
        )}

        <div className="mt-3 flex items-center justify-between text-xs text-[var(--muted)]">
          <span>
            confidence{" "}
            <span className="text-[var(--foreground)]">
              {Math.round(match.confidence * 100)}%
            </span>
          </span>
          <span
            className={
              match.source !== "heuristic"
                ? "rounded bg-[var(--accent)]/15 px-2 py-0.5 text-[var(--accent)]"
                : "rounded bg-[var(--panel)] px-2 py-0.5"
            }
          >
            {match.source === "nebius"
              ? "Nebius agent"
              : match.source === "google"
                ? "Gemini agent"
                : "heuristic"}
          </span>
        </div>
      </div>

      {/* Footer — reactions + learning + evolve — always visible, no scroll needed */}
      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--panel-2)] p-4 pt-3">
        <div className="mb-2 text-xs uppercase tracking-wider text-[var(--muted)]">
          How did this intro go?
        </div>
        <div className="flex flex-wrap gap-1.5">
          {REACTIONS.map(({ outcome, emoji, label }) => {
            const isActive = saved === outcome;
            return (
              <button
                key={outcome}
                onClick={() => react(outcome)}
                disabled={saving || evolving}
                title={label}
                className={
                  "flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition " +
                  (isActive
                    ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--panel)] text-[var(--muted)] hover:border-[var(--accent)]/50 hover:text-white")
                }
              >
                <span>{emoji}</span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {evolveNotice && (
          <div className="mt-2 rounded-md border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-3 py-2 text-xs text-[var(--accent)]">
            ✓ {evolveNotice}
          </div>
        )}

        {saved && learning && (
          <div
            className={
              "mt-2 rounded-lg border p-3 " +
              (justSaved
                ? "border-violet-500/40 bg-violet-500/10"
                : "border-[var(--border)] bg-[var(--panel)]")
            }
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-300">
              <span>🧠</span>
              <span>What Relay learned</span>
            </div>
            <p className="mt-1 text-xs font-medium text-[var(--foreground)]">
              {learning.headline}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--muted)]">
              {learning.effect}
            </p>
          </div>
        )}

        {(justSaved || saved) && onEvolve && (
          <button
            onClick={() => onEvolve(match.aId)}
            disabled={evolving}
            className="mt-2 w-full rounded-md bg-violet-500 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:opacity-60"
          >
            {evolving
              ? "↻ Re-running broker with memory…"
              : `↻ Re-run broker for ${a.name.split(" ")[0]} — see recommendations evolve`}
          </button>
        )}
      </div>
    </div>
  );
}
