"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef } from "react";
import type { Match, Person } from "@/lib/types";
import { colorOf } from "@/lib/category";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
});

type GNode = {
  id: string;
  name: string;
  role: string;
  color: string;
  degree: number;
  isLive?: boolean;
};

type GLink = {
  source: string;
  target: string;
  confidence: number;
  matchId: string;
};

export default function Graph({
  people,
  matches,
  selectedId,
  onSelectPerson,
  onSelectMatch,
  width,
  height,
}: {
  people: Person[];
  matches: Match[];
  selectedId: string | null;
  onSelectPerson: (id: string) => void;
  onSelectMatch: (m: Match) => void;
  width: number;
  height: number;
}) {
  const fgRef = useRef<any>(null);

  const data = useMemo(() => {
    const degree = new Map<string, number>();
    for (const m of matches) {
      degree.set(m.aId, (degree.get(m.aId) ?? 0) + 1);
      degree.set(m.bId, (degree.get(m.bId) ?? 0) + 1);
    }
    const nodes: GNode[] = people.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      color: colorOf(p),
      degree: degree.get(p.id) ?? 0,
      isLive: p.isLive,
    }));
    const seen = new Set<string>();
    const links: GLink[] = [];
    for (const m of matches) {
      const key = [m.aId, m.bId].sort().join("__");
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({
        source: m.aId,
        target: m.bId,
        confidence: m.confidence,
        matchId: m.id,
      });
    }
    return { nodes, links };
  }, [people, matches]);

  // Keep the simulation gently alive ("breathing") and reheat on data change.
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    fg.d3Force("charge")?.strength(-180);
    if (fg.d3ReheatSimulation) fg.d3ReheatSimulation();
  }, [data]);

  const matchById = useMemo(
    () => new Map(matches.map((m) => [m.id, m])),
    [matches]
  );

  return (
    <ForceGraph2D
      ref={fgRef}
      width={width}
      height={height}
      graphData={data}
      backgroundColor="#07080d"
      cooldownTime={Infinity}
      d3AlphaDecay={0.015}
      d3VelocityDecay={0.35}
      d3AlphaMin={0}
      linkColor={() => "rgba(245,197,24,0.35)"}
      linkWidth={(l: any) => 0.6 + (l.confidence ?? 0.5) * 3}
      linkDirectionalParticles={(l: any) => (l.confidence > 0.6 ? 2 : 0)}
      linkDirectionalParticleWidth={2}
      linkDirectionalParticleColor={() => "#f5c518"}
      onLinkClick={(l: any) => {
        const m = matchById.get(l.matchId);
        if (m) onSelectMatch(m);
      }}
      onNodeClick={(n: any) => onSelectPerson(n.id)}
      nodeCanvasObject={(node: any, ctx, globalScale) => {
        const n = node as GNode & { x: number; y: number };
        const r = 4 + Math.min(n.degree, 6) * 1.6;
        const isSel = n.id === selectedId;

        if (isSel) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + 5, 0, 2 * Math.PI);
          ctx.fillStyle = "rgba(245,197,24,0.15)";
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, 2 * Math.PI);
        ctx.fillStyle = n.color;
        ctx.fill();
        if (n.isLive) {
          ctx.lineWidth = 2 / globalScale;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
        }

        const label = n.name;
        const fontSize = Math.max(11 / globalScale, 3.5);
        ctx.font = `${fontSize}px ui-sans-serif, system-ui`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = isSel ? "#ffffff" : "rgba(231,233,238,0.85)";
        ctx.fillText(label, n.x, n.y + r + 1.5);
      }}
      nodePointerAreaPaint={(node: any, color, ctx) => {
        const n = node as GNode & { x: number; y: number };
        const r = 4 + Math.min(n.degree, 6) * 1.6 + 4;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, 2 * Math.PI);
        ctx.fill();
      }}
    />
  );
}
