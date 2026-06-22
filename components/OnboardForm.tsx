"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Person, PersonHistory } from "@/lib/types";
import WelcomeBack from "@/components/WelcomeBack";

const ROLES = [
  { label: "Founder", color: "#f5c518" },
  { label: "Engineer", color: "#4ade80" },
  { label: "Investor", color: "#60a5fa" },
  { label: "Design", color: "#f472b6" },
  { label: "Research", color: "#a78bfa" },
  { label: "Growth", color: "#fb923c" },
  { label: "Other", color: "#cbd5e1" },
];

type Mode = "new" | "returning" | null;

export default function OnboardForm({
  people,
  onAdded,
}: {
  people: Person[];
  onAdded: (personId: string) => void;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [history, setHistory] = useState<PersonHistory | null>(null);
  const [form, setForm] = useState({
    name: "",
    role: "",
    building: "",
    offers: "",
    needs: "",
    tags: "",
  });
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const livePeople = people.filter((p) => p.isLive);

  const lookupName = useCallback(async (name: string) => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setHistory(null);
      setNotFound(false);
      return;
    }
    setChecking(true);
    setNotFound(false);
    try {
      const res = await fetch(
        `/api/people?lookup=${encodeURIComponent(trimmed)}`
      );
      const data = await res.json();
      if (data.history) {
        setHistory(data.history);
        setNotFound(false);
      } else {
        setHistory(null);
        setNotFound(true);
      }
    } catch {
      setHistory(null);
      setNotFound(false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (mode !== "returning") return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const name = form.name.trim();
    if (name.length < 2) {
      setHistory(null);
      setNotFound(false);
      return;
    }
    debounceRef.current = setTimeout(() => lookupName(name), 400);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [form.name, mode, lookupName]);

  const set =
    (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  function reset() {
    setMode(null);
    setHistory(null);
    setNotFound(false);
    setForm({ name: "", role: "", building: "", offers: "", needs: "", tags: "" });
  }

  async function submitNew() {
    if (!form.name.trim() || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.person) {
        reset();
        onAdded(data.person.id);
      }
    } finally {
      setBusy(false);
    }
  }

  function pickReturning(person: Person) {
    setForm((f) => ({ ...f, name: person.name }));
    lookupName(person.name);
  }

  // Collapsed — two clear entry points
  if (!mode) {
    return (
      <div className="space-y-2">
        <button
          onClick={() => setMode("new")}
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2 text-sm font-medium hover:border-[var(--accent)]/50"
        >
          + Onboard someone new
        </button>
        <button
          onClick={() => setMode("returning")}
          className="w-full rounded-lg border border-violet-500/30 bg-violet-500/8 px-3 py-2 text-sm font-medium text-violet-300 hover:border-violet-400/50"
        >
          ↩ I&apos;m back — find my profile
        </button>
      </div>
    );
  }

  // Welcome back panel
  if (history) {
    return (
      <WelcomeBack
        history={history}
        onSameAsBefore={(id) => {
          reset();
          onAdded(id);
        }}
        onUpdate={(id) => {
          reset();
          onAdded(id);
        }}
        onCancel={reset}
      />
    );
  }

  // Returning user — name lookup only
  if (mode === "returning") {
    return (
      <div className="animate-fade-in space-y-3 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-violet-400">
            Returning?
          </div>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Type the name you used before — Relay remembers your profile and
            past intros.
          </p>
        </div>

        <label className="block">
          <span className="text-xs text-[var(--muted)]">Your name</span>
          <div className="relative mt-1">
            <input
              autoFocus
              value={form.name}
              onChange={set("name")}
              onKeyDown={(e) => e.key === "Enter" && lookupName(form.name)}
              placeholder="e.g. Alex Kim"
              className="w-full rounded-md border border-[var(--border)] bg-[var(--panel)] px-2 py-1.5 text-sm outline-none focus:border-violet-400/60"
            />
            {checking && (
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-[var(--muted)]">
                checking…
              </span>
            )}
          </div>
        </label>

        {notFound && form.name.trim().length >= 2 && !checking && (
          <p className="text-xs text-amber-400/90">
            No profile found for &ldquo;{form.name.trim()}&rdquo;. Names must
            match exactly. Try onboarding as new, or pick someone below.
          </p>
        )}

        {livePeople.length > 0 && (
          <div>
            <div className="mb-1.5 text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Recently onboarded in this session
            </div>
            <div className="flex flex-wrap gap-1.5">
              {livePeople.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => pickReturning(p)}
                  className="rounded-full border border-violet-500/30 bg-[var(--panel)] px-2.5 py-1 text-xs text-violet-300 hover:border-violet-400/50"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            onClick={() => lookupName(form.name)}
            disabled={checking || form.name.trim().length < 2}
            className="flex-1 rounded-md bg-violet-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            Find me
          </button>
          <button
            onClick={reset}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--muted)]"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // New person form
  const field = (
    key: keyof typeof form,
    label: string,
    placeholder: string
  ) => (
    <label className="block">
      <span className="text-xs text-[var(--muted)]">{label}</span>
      <input
        value={form[key]}
        onChange={set(key)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--panel)] px-2 py-1.5 text-sm outline-none focus:border-[var(--accent)]/60"
      />
    </label>
  );

  return (
    <div className="animate-fade-in space-y-2 rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-3">
      <label className="block">
        <span className="text-xs text-[var(--muted)]">Name *</span>
        <input
          autoFocus
          value={form.name}
          onChange={set("name")}
          placeholder="Jordan Lee"
          className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--panel)] px-2 py-1.5 text-sm outline-none focus:border-[var(--accent)]/60"
        />
      </label>

      <div>
        <span className="text-xs text-[var(--muted)]">Role</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {ROLES.map(({ label, color }) => {
            const active = form.role === label;
            return (
              <button
                key={label}
                type="button"
                onClick={() =>
                  setForm((f) => ({ ...f, role: active ? "" : label }))
                }
                className={
                  "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition " +
                  (active
                    ? "border-transparent text-black"
                    : "border-[var(--border)] bg-[var(--panel)] text-[var(--muted)] hover:border-[var(--accent)]/40 hover:text-white")
                }
                style={active ? { background: color, borderColor: color } : {}}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: color }}
                />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {field("building", "What are you building?", "An AI tutor for...")}
      {field("offers", "Can offer / help with", "react, fundraising intros")}
      {field("needs", "Looking for", "a backend partner, design help")}
      {field("tags", "Topics", "ai, education, mobile")}

      <div className="flex gap-2 pt-1">
        <button
          onClick={submitNew}
          disabled={busy || !form.name.trim()}
          className="flex-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-black disabled:opacity-50"
        >
          {busy ? "Adding…" : "Add & broker"}
        </button>
        <button
          onClick={reset}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--muted)]"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
