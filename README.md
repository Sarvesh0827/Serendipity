# Serendipity — Opportunity Broker

An agent that brokers the introductions a room would never make on its own.

Onboard a community of people (founders, engineers, investors, designers…), and
Serendipity finds the **non-obvious, complementary** connections — "you two
should talk, because…" — grounded in what each person is building, needs, and
can offer. Results animate onto a live force-directed graph, with a "why these
two, now?" trace for every intro.

Built for the **Agents You Love** hackathon on HydraDB + Nebius.

## How it works

- **HydraDB** is the memory/recall layer: each profile is ingested as a
  knowledge source; the broker recalls relevant context to ground its rationale.
- **Nebius (Token Factory)** runs the broker agent: it reads the target person +
  candidates and returns complementary intros with cited facts.
- **Live graph** (react-force-graph) renders people as nodes and brokered intros
  as edges, with a why-trace popover.

> The app runs fully **without any keys** via built-in fallbacks (a deterministic
> complementarity matcher in place of Nebius, in-memory candidates in place of
> HydraDB recall), so you can develop and demo immediately, then "light up" the
> real stack by adding keys.

## Run it

```bash
npm install
npm run dev
# open http://localhost:3000
```

Click **Run broker on the room** to surface intros across the seeded pool, click
a node to broker for one person, or **Onboard someone** to add a live participant
(e.g. a judge) and watch them get matched.

## Light up the real stack

Copy `.env.example` to `.env.local` and fill in:

```
HYDRA_API_KEY=...        # from hydradb.com (also create a tenant; default: event_pool)
HYDRA_TENANT=event_pool
NEBIUS_API_KEY=...       # from tokenfactory.nebius.com
NEBIUS_MODEL=meta-llama/Meta-Llama-3.1-70B-Instruct
```

The status badges in the sidebar show whether each service is **live** or running
on **fallback**.

> Note: HydraDB ingest/recall endpoint field names are implemented per the public
> docs and degrade gracefully on any mismatch; confirm against
> [docs.hydradb.com](https://docs.hydradb.com) and adjust `lib/hydra.ts` if needed.

## Demo script (90s)

1. Open on the seeded room. Hit **Run broker** — edges bloom across the graph.
2. Open an intro in the feed — read the **why-trace** (cited facts, why now).
3. **Onboard a judge** live (30s intake) — their node appears, broker runs,
   and a real, specific intro surfaces between them and someone they didn't expect.

## Project layout

- `lib/hydra.ts` — HydraDB REST wrapper (ingest, poll, recall) + graceful fallback
- `lib/nebius.ts` — Nebius broker agent + deterministic heuristic fallback
- `lib/store.ts`, `lib/types.ts`, `data/seed.ts` — in-memory store, types, seed pool
- `app/api/people/route.ts` — list/add people (+ background HydraDB ingest)
- `app/api/broker/route.ts` — recall → broker → matches
- `components/Graph.tsx` — live force-directed graph
- `components/{IntroFeed,OnboardForm,WhyTrace}.tsx` — UI panels
- `app/page.tsx` — dashboard
