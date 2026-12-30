import type { DonationCampaignStatus } from "@/generated/prisma";

export const campaignStatusLabels: Record<DonationCampaignStatus, string> = {
  DRAFT: "Draft",
  ACTIVE: "Active",
  PAUSED: "Paused",
  COMPLETED: "Completed",
  CANCELLED: "Canceled",
};
