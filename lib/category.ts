import type { Person } from "@/lib/types";

export type Category =
  | "Founder"
  | "Engineer"
  | "Investor"
  | "Design"
  | "Research"
  | "Growth"
  | "Other";

export function categoryOf(p: Person): Category {
  const r = p.role.toLowerCase();
  if (r.includes("found")) return "Founder";
  if (r.includes("invest")) return "Investor";
  if (r.includes("design")) return "Design";
  if (r.includes("research") || r.includes("phd")) return "Research";
  if (r.includes("market") || r.includes("growth")) return "Growth";
  if (
    r.includes("engineer") ||
    r.includes("developer") ||
    r.includes("ml") ||
    r.includes("data")
  )
    return "Engineer";
  return "Other";
}

export const CATEGORY_COLORS: Record<Category, string> = {
  Founder: "#f5c518", // amber hub
  Engineer: "#4ade80", // green
  Investor: "#60a5fa", // blue
  Design: "#f472b6", // pink
  Research: "#a78bfa", // purple
  Growth: "#fb923c", // orange
  Other: "#cbd5e1", // slate
};

export function colorOf(p: Person): string {
  return CATEGORY_COLORS[categoryOf(p)];
}
