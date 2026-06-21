"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LLMProvider, Match, Person } from "@/lib/types";
import { CATEGORY_COLORS, categoryOf } from "@/lib/category";
import Graph from "@/components/Graph";
import IntroFeed from "@/components/IntroFeed";
import OnboardForm from "@/components/OnboardForm";
import WhyTrace from "@/components/WhyTrace";

export default function Home() {
  const [people, setPeople] = useState<Person[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false);
  const [meta, setMeta] = useState<{ hydra: boolean; provider: LLMProvider }>({
    hydra: false,
    provider: "heuristic",
  });

  const graphBox = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });

  const loadPeople = useCallback(async () => {
    const res = await fetch("/api/people");
    const data = await res.json();
    setPeople(data.people ?? []);
    setMeta((m) => ({
      hydra: Boolean(data.hydraEnabled),
      provider: (data.provider as LLMProvider) ?? m.provider,
    }));
  }, []);

  useEffect(() => {
    loadPeople();
  }, [loadPeople]);

  useEffect(() => {
    if (!graphBox.current) return;
    const el = graphBox.current;
    const update = () =>
      setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mergeMatches = (incoming: Match[], targetIds: string[]) => {
    setMatches((prev) => {
      const kept = prev.filter((m) => !targetIds.includes(m.aId));
      return [...kept, ...incoming];
    });
  };

  const runBroker = useCallback(
    async (personId?: string) => {
      if (busy) return;
      setBusy(true);
      try {
        const res = await fetch("/api/broker", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(personId ? { personId } : {}),
        });
        const data = await res.json();
        setMeta({ hydra: data.usedHydra, provider: data.provider ?? "heuristic" });
        const incoming: Match[] = data.matches ?? [];
        if (personId) {
          mergeMatches(incoming, [personId]);
        } else {
          setMatches(incoming);
        }
        await loadPeople();
      } finally {
        setBusy(false);
      }
    },
    [busy, loadPeople]
  );

  const onAdded = useCallback(
    async (personId: string) => {
      await loadPeople();
      setSelectedId(personId);
      runBroker(personId);
    },
    [loadPeople, runBroker]
  );

  const selectedPerson = people.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="flex w-[360px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--panel)]">
        <div className="border-b border-[var(--border)] p-4">
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold tracking-tight">Serendipity</span>
            <span className="rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              broker
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Agents that broker the introductions a room would never make on its
            own.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-[10px]">
            <Badge on={meta.hydra} label="HydraDB memory" />
            <Badge
              on={meta.provider !== "heuristic"}
              label={providerLabel(meta.provider)}
            />
          </div>
        </div>

        <div className="space-y-2 border-b border-[var(--border)] p-4">
          <button
            onClick={() => runBroker()}
            disabled={busy}
            className="w-full rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-black transition hover:brightness-105 disabled:opacity-50"
          >
            {busy ? "Brokering…" : "⚡ Run broker on the room"}
          </button>
          <OnboardForm onAdded={onAdded} />
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Intros worth making
            </h2>
            <span className="text-xs text-[var(--muted)]">
              {people.length} people
            </span>
          </div>
          <IntroFeed
            matches={matches}
            people={people}
            onSelectMatch={(m) => {
              setSelectedMatch(m);
              setSelectedId(m.aId);
            }}
          />
        </div>

        <div className="border-t border-[var(--border)] p-3">
          <Legend />
        </div>
      </aside>

      {/* Graph */}
      <main className="relative flex-1">
        <div ref={graphBox} className="absolute inset-0">
          {size.w > 0 && (
            <Graph
              people={people}
              matches={matches}
              selectedId={selectedId}
              width={size.w}
              height={size.h}
              onSelectPerson={(id) => {
                setSelectedId(id);
                setSelectedMatch(null);
              }}
              onSelectMatch={(m) => {
                setSelectedMatch(m);
                setSelectedId(m.aId);
              }}
            />
          )}
        </div>

        {/* Floating detail panel */}
        <div className="pointer-events-none absolute right-4 top-4 w-[340px] space-y-3">
          {selectedMatch && (
            <div className="pointer-events-auto">
              <WhyTrace
                match={selectedMatch}
                people={people}
                onClose={() => setSelectedMatch(null)}
              />
            </div>
          )}
          {selectedPerson && !selectedMatch && (
            <div className="pointer-events-auto animate-fade-in rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-4">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-full"
                  style={{ background: CATEGORY_COLORS[categoryOf(selectedPerson)] }}
                />
                <div className="text-lg font-semibold">{selectedPerson.name}</div>
              </div>
              <div className="text-xs text-[var(--muted)]">
                {selectedPerson.role}
              </div>
              {selectedPerson.building && (
                <p className="mt-2 text-sm text-[var(--foreground)]/85">
                  {selectedPerson.building}
                </p>
              )}
              <DetailList label="Offers" items={selectedPerson.offers} />
              <DetailList label="Needs" items={selectedPerson.needs} />
              <button
                onClick={() => runBroker(selectedPerson.id)}
                disabled={busy}
                className="mt-3 w-full rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-black disabled:opacity-50"
              >
                Find intros for {selectedPerson.name.split(" ")[0]}
              </button>
            </div>
          )}
        </div>

        {people.length > 0 && matches.length === 0 && !busy && (
          <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full border border-[var(--border)] bg-[var(--panel-2)] px-4 py-2 text-sm text-[var(--muted)]">
            Click a node, or hit{" "}
            <span className="text-[var(--accent)]">Run broker</span> to light up
            the connections.
          </div>
        )}
      </main>
    </div>
  );
}

function providerLabel(p: LLMProvider): string {
  if (p === "nebius") return "Nebius agent";
  if (p === "google") return "Gemini agent";
  return "LLM";
}

function Badge({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      className={
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium " +
        (on
          ? "bg-[var(--accent)]/15 text-[var(--accent)]"
          : "bg-[var(--panel-2)] text-[var(--muted)]")
      }
    >
      <span
        className={
          "h-1.5 w-1.5 rounded-full " +
          (on ? "bg-[var(--accent)]" : "bg-[var(--muted)]")
        }
      />
      {label} {on ? "live" : "fallback"}
    </span>
  );
}

function DetailList({ label, items }: { label: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div className="mt-2">
      <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
        {label}
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        {items.map((it, i) => (
          <span
            key={i}
            className="rounded-md border border-[var(--border)] bg-[var(--panel)] px-2 py-0.5 text-xs"
          >
            {it}
          </span>
        ))}
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[var(--muted)]">
      {Object.entries(CATEGORY_COLORS).map(([cat, color]) => (
        <span key={cat} className="inline-flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: color }}
          />
          {cat}
        </span>
      ))}
    </div>
  );
}
