import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { getServerSession, db, service } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  db: {
    user: { findUnique: vi.fn() },
    chapter: { findUnique: vi.fn() },
    membership: { findFirst: vi.fn() },
    expense: { findFirst: vi.fn() },
    duesPlan: { findFirst: vi.fn(), delete: vi.fn() },
    duesPayment: { count: vi.fn(), findFirst: vi.fn() },
  },
  service: { updateExpense: vi.fn(), getBudget: vi.fn() },
}));
vi.mock("next-auth", () => ({ getServerSession, default: vi.fn() }));
vi.mock("next-auth/next", () => ({ getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/auth-options", () => ({ authOptions: {} }));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/services/finance-service", () => ({ financeService: service }));

import { PATCH } from "@/app/api/chapters/[chapterSlug]/finance/expenses/[id]/route";
import { DELETE } from "@/app/api/chapters/[chapterSlug]/finance/dues/plans/[planId]/route";

const patch = async (body: object) =>
  (await PATCH(new Request("http://localhost/x", { method: "PATCH", body: JSON.stringify(body) }), {
    params: Promise.resolve({ chapterSlug: "abc", id: "e" }),
  })).status;
const as = (role: string, status = "PENDING") => {
  db.membership.findFirst.mockResolvedValue({ role });
  db.expense.findFirst.mockResolvedValue({ id: "e", chapterId: "c", submittedById: "u", status });
};

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue({ user: { id: "u", email: "u@example.com" } });
  service.updateExpense.mockResolvedValue({});
});

it("won't let an edit move an expense to another chapter", async () => {
  as("ADMIN");
  expect(await patch({ title: "New", chapterId: "other" })).toBe(200);
  expect(service.updateExpense).toHaveBeenCalledWith("e", "c", { title: "New" }, { userId: "u" });
});

it("won't let members approve their own expense, or edit it after review", async () => {
  as("MEMBER");
  expect(await patch({ title: "New", status: "APPROVED" })).toBe(403);
  as("MEMBER", "APPROVED");
  expect(await patch({ amount: 900 })).toBe(403);
  expect(service.updateExpense).not.toHaveBeenCalled();
});

it("keeps a dues plan that has dues on it", async () => {
  db.user.findUnique.mockResolvedValue({ memberships: [{}] });
  db.chapter.findUnique.mockResolvedValue({ id: "c" });
  db.duesPlan.findFirst.mockResolvedValue({ id: "p", _count: { duesPayments: 1 } });
  db.duesPayment.count.mockResolvedValue(1);
  db.duesPayment.findFirst.mockResolvedValue({ id: "d" });
  const res = await DELETE(new NextRequest("http://localhost/x", { method: "DELETE" }), {
    params: Promise.resolve({ chapterSlug: "abc", planId: "p" }),
  });
  expect(res.status).toBe(409);
  expect(db.duesPlan.delete).not.toHaveBeenCalled();
});
