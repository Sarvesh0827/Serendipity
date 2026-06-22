"use client";

import type { IntroOutcome, Match, Person } from "@/lib/types";

const OUTCOME_EMOJI: Record<IntroOutcome, string> = {
  helpful: "👍",
  not_useful: "👎",
  already_knew: "🤝",
  working_together: "🚀",
};

export default function IntroFeed({
  matches,
  people,
  onSelectMatch,
}: {
  matches: Match[];
  people: Person[];
  onSelectMatch: (m: Match) => void;
}) {
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? id;

  // De-dupe undirected pairs, strongest first.
  const seen = new Set<string>();
  const ranked = [...matches]
    .sort((a, b) => b.confidence - a.confidence)
    .filter((m) => {
      const key = [m.aId, m.bId].sort().join("__");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  if (ranked.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--muted)]">
        No intros yet. Hit{" "}
        <span className="text-[var(--accent)]">Run broker</span> to surface
        connections.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {ranked.map((m) => (
        <button
          key={m.id}
          onClick={() => onSelectMatch(m)}
          className="animate-fade-in block w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-3 text-left transition hover:border-[var(--accent)]/50 hover:bg-[var(--panel)]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-semibold">
              {nameOf(m.aId)}{" "}
              <span className="text-[var(--accent)]">×</span> {nameOf(m.bId)}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {m.outcome && (
                <span title={m.outcome} className="text-sm">
                  {OUTCOME_EMOJI[m.outcome]}
                </span>
              )}
              {m.memoryInfluenced && !m.outcome && (
                <span className="text-[10px] text-violet-400" title="memory informed">
                  🧠
                </span>
              )}
              <span className="text-xs text-[var(--muted)]">
                {Math.round(m.confidence * 100)}%
              </span>
            </div>
          </div>
          <div className="mt-1 text-xs text-[var(--accent)]/90">
            {m.complementarity}
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-[var(--foreground)]/70">
            {m.rationale}
          </p>
        </button>
      ))}
    </div>
  );
}
