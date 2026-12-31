import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { db } = vi.hoisted(() => ({
  db: {
    user: { findUnique: vi.fn() },
    chapter: { findUnique: vi.fn() },
    donationCampaign: { findFirstOrThrow: vi.fn(), update: vi.fn() },
    changeRecord: { create: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));
vi.mock("next-auth/next", () => ({
  getServerSession: vi.fn().mockResolvedValue({ user: { email: "u@example.com" } }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/db", () => ({ prisma: db }));

import { PATCH } from "@/app/api/chapters/[chapterSlug]/donations/campaigns/[campaignId]/route";
import { EditCampaignDialog } from "@/components/finances/donations/edit-campaign-dialog";

const campaign = {
  id: "camp",
  title: "Old title",
  description: "For books",
  goalAmount: 1000,
  status: "ACTIVE",
} as React.ComponentProps<typeof EditCampaignDialog>["campaign"];

// Sends what the form sends straight to the real route
const saveForm = async (change: () => void) => {
  const onOpenChange = vi.fn();
  render(<EditCampaignDialog campaign={campaign} open onOpenChange={onOpenChange} />);
  change();
  fireEvent.submit(screen.getByLabelText("Campaign Name").closest("form")!);
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
};

beforeEach(() => {
  vi.clearAllMocks();
  db.user.findUnique.mockResolvedValue({ id: "u", memberships: [{}] });
  db.chapter.findUnique.mockResolvedValue({ id: "c" });
  db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
  db.donationCampaign.findFirstOrThrow.mockResolvedValue({ title: "Old title" });
  db.donationCampaign.update.mockResolvedValue({ title: "New title", chapterId: "c" });
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    PATCH(new Request(`http://localhost${url}`, init), {
      params: Promise.resolve({ chapterSlug: "abc", campaignId: "camp" }),
    })
  );
});

it("saves a new campaign title", async () => {
  await saveForm(() =>
    fireEvent.change(screen.getByLabelText("Campaign Name"), { target: { value: "New title" } })
  );
  expect(db.donationCampaign.update).toHaveBeenCalledWith({
    where: { id: "camp", chapterId: "c" },
    data: { title: "New title", description: "For books", goalAmount: 1000, status: "ACTIVE" },
  });
});

it("removes the goal when it is cleared", async () => {
  await saveForm(() =>
    fireEvent.change(screen.getByLabelText("Goal Amount ($)"), { target: { value: "" } })
  );
  expect(db.donationCampaign.update.mock.calls[0][0].data.goalAmount).toBeNull();
});
