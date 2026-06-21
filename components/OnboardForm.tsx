"use client";

import { useState } from "react";

export default function OnboardForm({
  onAdded,
}: {
  onAdded: (personId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: "",
    role: "",
    building: "",
    offers: "",
    needs: "",
    tags: "",
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit() {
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
        setForm({ name: "", role: "", building: "", offers: "", needs: "", tags: "" });
        setOpen(false);
        onAdded(data.person.id);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2 text-sm font-medium hover:border-[var(--accent)]/50"
      >
        + Onboard someone (30s)
      </button>
    );
  }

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
      {field("name", "Name *", "Jordan Lee")}
      {field("role", "Role", "Founder / ML Engineer / Investor")}
      {field("building", "What are you building?", "An AI tutor for...")}
      {field("offers", "Can offer / help with", "react, fundraising intros")}
      {field("needs", "Looking for", "a backend partner, design help")}
      {field("tags", "Topics", "ai, education, mobile")}
      <div className="flex gap-2 pt-1">
        <button
          onClick={submit}
          disabled={busy || !form.name.trim()}
          className="flex-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-black disabled:opacity-50"
        >
          {busy ? "Adding…" : "Add & broker"}
        </button>
        <button
          onClick={() => setOpen(false)}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--muted)]"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
