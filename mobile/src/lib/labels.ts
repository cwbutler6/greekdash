import type { RsvpStatus } from "@shared/api";

export const replyLabels: Record<RsvpStatus, string> = {
  GOING: "Going",
  MAYBE: "Maybe",
  NOT_GOING: "Not going",
};

export const replyOptions = (["GOING", "MAYBE", "NOT_GOING"] as const).map((value) => ({
  value,
  label: replyLabels[value],
}));
