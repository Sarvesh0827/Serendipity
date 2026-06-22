"use client";

import { useState } from "react";
import type { IntroOutcome, PersonHistory } from "@/lib/types";

const OUTCOME_EMOJI: Record<IntroOutcome, string> = {
  helpful: "👍",
  not_useful: "👎",
  already_knew: "🤝",
  working_together: "🚀",
};

const OUTCOME_LABEL: Record<IntroOutcome, string> = {
  helpful: "Helpful",
  not_useful: "Not useful",
  already_knew: "Already knew",
  working_together: "Now collaborating",
};

export default function WelcomeBack({
  history,
  onSameAsBefore,
  onUpdate,
  onCancel,
}: {
  history: PersonHistory;
  onSameAsBefore: (personId: string) => void;
  onUpdate: (personId: string) => void;
  onCancel: () => void;
}) {
  const { person, intros } = history;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    building: person.building,
    offers: person.offers.join(", "),
    needs: person.needs.join(", "),
    tags: person.tags.join(", "),
  });

  const set = (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submitUpdate() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: person.id,
          name: person.name,
          role: person.role,
          building: form.building,
          offers: form.offers,
          needs: form.needs,
          tags: form.tags,
        }),
      });
      const data = await res.json();
      if (data.person) onUpdate(data.person.id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="animate-fade-in space-y-3 rounded-xl border border-violet-500/40 bg-violet-500/5 p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-violet-400">
            I remember you
          </div>
          <div className="mt-0.5 text-base font-semibold">
            Welcome back, {person.name.split(" ")[0]}!
          </div>
        </div>
        <button
          onClick={onCancel}
          className="rounded px-1.5 py-0.5 text-xs text-[var(--muted)] hover:bg-[var(--panel)] hover:text-white"
        >
          ✕
        </button>
      </div>

      {/* Last-known profile */}
      <div className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-3 text-xs">
        <div className="mb-1 text-[10px] uppercase tracking-wider text-[var(--muted)]">
          Last time
        </div>
        <div className="font-medium">{person.role}</div>
        {person.building && (
          <div className="mt-0.5 text-[var(--foreground)]/70">
            Building: {person.building}
          </div>
        )}
        {person.needs.length > 0 && (
          <div className="mt-0.5 text-[var(--foreground)]/70">
            Looking for: {person.needs.join(", ")}
          </div>
        )}
      </div>

      {/* Intro history */}
      {intros.length > 0 && (
        <div>
          <div className="mb-1.5 text-[10px] uppercase tracking-wider text-[var(--muted)]">
            Introductions I made for you ({intros.length})
          </div>
          <div className="space-y-1.5">
            {intros.map((intro) => (
              <div
                key={intro.matchId}
                className="flex items-start justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-medium">{intro.partnerName}</span>
                  {intro.partnerRole && (
                    <span className="ml-1 text-[var(--muted)]">
                      · {intro.partnerRole}
                    </span>
                  )}
                  <div className="mt-0.5 text-[var(--foreground)]/60">
                    {intro.complementarity}
                  </div>
                </div>
                {intro.outcome ? (
                  <span
                    className="shrink-0 rounded-full bg-[var(--panel-2)] px-2 py-0.5 text-[10px]"
                    title={OUTCOME_LABEL[intro.outcome]}
                  >
                    {OUTCOME_EMOJI[intro.outcome]} {OUTCOME_LABEL[intro.outcome]}
                  </span>
                ) : (
                  <span className="shrink-0 text-[10px] text-[var(--muted)]">
                    no outcome yet
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* What's changed? */}
      {editing ? (
        <div className="space-y-2">
          <div className="text-xs font-medium text-[var(--muted)]">
            What&apos;s changed?
          </div>
          {(
            [
              ["building", "What are you building now?"],
              ["offers", "Can offer / help with"],
              ["needs", "Looking for"],
              ["tags", "Topics"],
            ] as [keyof typeof form, string][]
          ).map(([key, label]) => (
            <label key={key} className="block">
              <span className="text-[10px] text-[var(--muted)]">{label}</span>
              <input
                value={form[key]}
                onChange={set(key)}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--panel)] px-2 py-1.5 text-xs outline-none focus:border-[var(--accent)]/60"
              />
            </label>
          ))}
          <div className="flex gap-2 pt-1">
            <button
              onClick={submitUpdate}
              disabled={busy}
              className="flex-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-50"
            >
              {busy ? "Updating…" : "Update & broker"}
            </button>
            <button
              onClick={() => setEditing(false)}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--muted)]"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            onClick={() => onSameAsBefore(person.id)}
            className="flex-1 rounded-md border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)]/50"
          >
            Same as before, just broker
          </button>
          <button
            onClick={() => setEditing(true)}
            className="flex-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-black"
          >
            What&apos;s changed →
          </button>
        </div>
      )}
    </div>
  );
}
