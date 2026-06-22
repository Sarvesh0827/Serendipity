"use client";

import type { Match } from "@/lib/types";

type BucketKey = "fundraising" | "hiring" | "cofounder" | "gtm" | "other";

const BUCKETS: { key: BucketKey; label: string; icon: string; keywords: string[] }[] = [
  {
    key: "fundraising",
    label: "Fundraising",
    icon: "💰",
    keywords: ["fundrais", "investor", "seed", "funding", "capital", "vc", "angel", "raise"],
  },
  {
    key: "hiring",
    label: "Hiring",
    icon: "🧑‍💻",
    keywords: [
      "engineer", "developer", "hire", "hiring", "recruit", "talent",
      "frontend", "backend", "ios", "android", "ml ", "ai engineer",
    ],
  },
  {
    key: "cofounder",
    label: "Cofounder",
    icon: "🤝",
    keywords: ["cofounder", "co-founder", "co founder", "founding", "technical partner"],
  },
  {
    key: "gtm",
    label: "GTM / Sales",
    icon: "📣",
    keywords: ["sales", "marketing", "gtm", "go-to-market", "growth", "customer", "distribution"],
  },
];

function classify(m: Match): BucketKey {
  const haystack = [m.complementarity, m.rationale, m.whyNow, ...m.citedFacts]
    .join(" ")
    .toLowerCase();
  for (const bucket of BUCKETS) {
    if (bucket.keywords.some((kw) => haystack.includes(kw))) return bucket.key;
  }
  return "other";
}

export default function OpportunityStats({
  matches,
  peopleCount,
}: {
  matches: Match[];
  peopleCount?: number;
}) {
  if (matches.length === 0) return null;

  const counts: Record<BucketKey, number> = {
    fundraising: 0,
    hiring: 0,
    cofounder: 0,
    gtm: 0,
    other: 0,
  };

  const seen = new Set<string>();
  const unique: Match[] = [];
  for (const m of matches) {
    const key = [m.aId, m.bId].sort().join("__");
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(m);
      counts[classify(m)]++;
    }
  }

  const memoryCount = unique.filter((m) => m.memoryInfluenced).length;
  const nonObvious = unique.filter((m) => m.confidence >= 0.75).length;

  return (
    <div className="animate-fade-in rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-4">
      <div className="mb-3">
        <div className="text-xs uppercase tracking-wider text-[var(--muted)]">
          Missed opportunities surfaced
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-3xl font-bold text-[var(--accent)]">
            {unique.length}
          </span>
          <span className="text-sm text-[var(--muted)]">strong introductions found</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {BUCKETS.filter((b) => counts[b.key] > 0).map((b) => (
          <div
            key={b.key}
            className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2"
          >
            <span className="text-lg">{b.icon}</span>
            <div>
              <div className="text-sm font-semibold">{counts[b.key]}</div>
              <div className="text-[10px] text-[var(--muted)]">{b.label}</div>
            </div>
          </div>
        ))}
        {counts.other > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2">
            <span className="text-lg">✨</span>
            <div>
              <div className="text-sm font-semibold">{counts.other}</div>
              <div className="text-[10px] text-[var(--muted)]">Other</div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {nonObvious > 0 && (
          <span className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
            {nonObvious} high-confidence (&ge;75%)
          </span>
        )}
        {memoryCount > 0 && (
          <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] text-violet-400">
            {memoryCount} memory-informed
          </span>
        )}
      </div>

      <p className="mt-3 text-[10px] leading-relaxed text-[var(--muted)]">
        Without the agent these connections would likely remain undiscovered in a
        room of {peopleCount ?? "this many"} people.
      </p>
    </div>
  );
}
