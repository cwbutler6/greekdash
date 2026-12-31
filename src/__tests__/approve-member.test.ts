import { beforeEach, expect, it, vi } from "vitest";
import { approveMember } from "@/lib/approve-member";
import { giveNewMemberDues } from "@/lib/new-member-dues";
import { findRosterPerson, linkRosterPerson } from "@/lib/roster";

const membership = { id: "m", userId: "u", user: { id: "u", name: "Mia", email: "mia@demo.test" } };

vi.mock("@/lib/db", () => ({
  prisma: {
    $transaction: (work: (tx: unknown) => unknown) => work({ membership: { update: async () => membership } }),
  },
}));
vi.mock("@/lib/change-history", () => ({ recordChange: vi.fn(), personName: () => "Mia" }));
vi.mock("@/lib/audit", () => ({ logAuditEntry: vi.fn() }));
vi.mock("@/lib/new-member-dues", () => ({ giveNewMemberDues: vi.fn() }));
vi.mock("@/lib/roster", () => ({ findRosterPerson: vi.fn(), linkRosterPerson: vi.fn() }));

const approve = () => approveMember({ chapterId: "c", membershipId: "m", approvedById: "admin" });

beforeEach(() => vi.clearAllMocks());

it("says which dues someone now has twice, and adds no more", async () => {
  vi.mocked(findRosterPerson).mockResolvedValue({ id: "listed" } as never);
  vi.mocked(linkRosterPerson).mockResolvedValue({ wasOnList: true, repeatedPlans: ["Spring dues"] } as never);
  expect(await approve()).toMatchObject({ linked: true, repeatedPlans: ["Spring dues"] });
  expect(giveNewMemberDues).not.toHaveBeenCalled();
});

it("gives new member dues to someone who wasn't on the list", async () => {
  vi.mocked(findRosterPerson).mockResolvedValue(null);
  expect(await approve()).toMatchObject({ linked: false, repeatedPlans: [] });
  expect(giveNewMemberDues).toHaveBeenCalledWith("c", "u");
});
