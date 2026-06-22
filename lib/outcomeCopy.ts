import type { IntroOutcome } from "@/lib/types";

export function outcomeLearning(
  outcome: IntroOutcome,
  aName: string,
  bName: string
): { headline: string; effect: string } {
  switch (outcome) {
    case "helpful":
      return {
        headline: "Intro marked valuable",
        effect: `Relay will boost future intros involving ${bName}. Connector reputation updated in HydraDB.`,
      };
    case "not_useful":
      return {
        headline: "Intro marked low value",
        effect: `Relay will deprioritize similar matches for ${aName}. This pattern is now in memory.`,
      };
    case "already_knew":
      return {
        headline: "Duplicate intro avoided",
        effect: `Relay won't recommend ${aName} × ${bName} again. Saved a wasted introduction.`,
      };
    case "working_together":
      return {
        headline: "Active collaboration tracked",
        effect: `${bName} is now a proven connector. Future broker runs will cite this success.`,
      };
  }
}
