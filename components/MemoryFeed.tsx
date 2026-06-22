"use client";

import type { IntroOutcome } from "@/lib/types";

export type MemoryEvent = {
  matchId: string;
  aName: string;
  bName: string;
  outcome: IntroOutcome;
  timestamp: number;
  headline: string;
};

const EMOJI: Record<IntroOutcome, string> = {
  helpful: "👍",
  not_useful: "👎",
  already_knew: "🤝",
  working_together: "🚀",
};

export default function MemoryFeed({ events }: { events: MemoryEvent[] }) {
  if (events.length === 0) return null;

  return (
    <div className="mb-3 animate-fade-in rounded-xl border border-violet-500/30 bg-violet-500/5 p-3">
      <div className="mb-2 flex items-center gap-2">
        <span className="h-2 w-2 animate-pulse rounded-full bg-violet-400" />
        <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-400">
          Agent memory — live
        </span>
      </div>
      <div className="space-y-2">
        {events.slice(0, 5).map((e) => (
          <div
            key={`${e.matchId}-${e.timestamp}`}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium text-[var(--foreground)]">
                {EMOJI[e.outcome]} {e.headline}
              </span>
              <span className="shrink-0 text-[10px] text-[var(--muted)]">just now</span>
            </div>
            <div className="mt-0.5 text-[var(--muted)]">
              {e.aName} × {e.bName}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
