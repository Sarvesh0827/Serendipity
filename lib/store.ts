import type { Match, Person } from "@/lib/types";
import { SEED_PEOPLE } from "@/data/seed";

type Store = {
  people: Person[];
  matches: Match[];
  seeded: boolean;
};

const g = globalThis as unknown as { __serendipity?: Store };

function getStore(): Store {
  if (!g.__serendipity) {
    g.__serendipity = { people: [], matches: [], seeded: false };
  }
  const store = g.__serendipity;
  if (!store.seeded) {
    store.people = SEED_PEOPLE.map((p) => ({
      ...p,
      offers: [...p.offers],
      needs: [...p.needs],
      tags: [...p.tags],
      hydraStatus: "disabled",
    }));
    store.seeded = true;
  }
  return store;
}

export function getPeople(): Person[] {
  return getStore().people;
}

export function getPerson(id: string): Person | undefined {
  return getStore().people.find((p) => p.id === id);
}

export function addPerson(p: Person): Person {
  const store = getStore();
  const existing = store.people.findIndex((x) => x.id === p.id);
  if (existing >= 0) {
    store.people[existing] = p;
  } else {
    store.people.push(p);
  }
  return p;
}

export function updatePerson(id: string, patch: Partial<Person>): void {
  const store = getStore();
  const idx = store.people.findIndex((p) => p.id === id);
  if (idx >= 0) store.people[idx] = { ...store.people[idx], ...patch };
}

export function getMatches(): Match[] {
  return getStore().matches;
}

export function setMatchesForPerson(personId: string, matches: Match[]): void {
  const store = getStore();
  // Drop prior matches that involve this person as the broker target (aId),
  // then add the freshly computed ones. Keep matches from other targets.
  store.matches = store.matches.filter((m) => m.aId !== personId);
  store.matches.push(...matches);
}

export function clearMatches(): void {
  getStore().matches = [];
}

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "person"}-${suffix}`;
}
