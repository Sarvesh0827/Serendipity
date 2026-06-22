"use client";

import { CATEGORY_COLORS, categoryOf } from "@/lib/category";
import type { Person } from "@/lib/types";

export default function PersonPanel({
  person,
  busy,
  onClose,
  onFindIntros,
}: {
  person: Person;
  busy?: boolean;
  onClose: () => void;
  onFindIntros: (personId: string) => void;
}) {
  const category = categoryOf(person);

  return (
    <div className="flex max-h-[min(85vh,680px)] w-[340px] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel-2)] shadow-xl">
      <div className="shrink-0 border-b border-[var(--border)] p-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-3 w-3 shrink-0 rounded-full"
                style={{ background: CATEGORY_COLORS[category] }}
              />
              <div className="truncate text-lg font-semibold">{person.name}</div>
            </div>
            <div className="mt-0.5 text-xs text-[var(--muted)]">{person.role}</div>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-md px-2 py-1 text-sm text-[var(--muted)] hover:bg-[var(--panel)] hover:text-white"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-3">
        {person.building && (
          <p className="text-sm leading-relaxed text-[var(--foreground)]/85">
            {person.building}
          </p>
        )}
        <DetailList label="Offers" items={person.offers} />
        <DetailList label="Needs" items={person.needs} />
      </div>

      <div className="shrink-0 border-t border-[var(--border)] p-4 pt-3">
        <button
          onClick={() => onFindIntros(person.id)}
          disabled={busy}
          className="w-full rounded-md bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-black transition hover:brightness-105 disabled:opacity-50"
        >
          {busy
            ? "Finding intros…"
            : `Find intros for ${person.name.split(" ")[0]}`}
        </button>
      </div>
    </div>
  );
}

function DetailList({ label, items }: { label: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div className="mt-3">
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
