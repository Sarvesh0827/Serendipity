"use client";

import type { Match, Person } from "@/lib/types";

export default function WhyTrace({
  match,
  people,
  onClose,
}: {
  match: Match;
  people: Person[];
  onClose: () => void;
}) {
  const a = people.find((p) => p.id === match.aId);
  const b = people.find((p) => p.id === match.bId);
  if (!a || !b) return null;

  return (
    <div className="animate-fade-in rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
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

      <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1 text-xs">
        <span className="text-[var(--muted)]">complementarity:</span>
        <span className="font-medium">{match.complementarity}</span>
      </div>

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
  );
}
