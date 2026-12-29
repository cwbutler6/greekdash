import { describe, expect, it } from "vitest";
import { toAssignableMembers } from "@/components/finances/dues/assign-dues-dialog";

const membership = (over: object) => ({
  id: "membership-1",
  userId: "user-1",
  role: "MEMBER",
  user: { name: "Dana", email: "dana@example.com" },
  ...over,
});

describe("toAssignableMembers", () => {
  it("uses the user id, which is what the assign route looks members up by", () => {
    expect(toAssignableMembers([membership({})])).toEqual([{ id: "user-1", name: "Dana" }]);
  });

  it("falls back to the email when a member has no name", () => {
    const noName = membership({ user: { name: null, email: "dana@example.com" } });
    expect(toAssignableMembers([noName])[0].name).toBe("dana@example.com");
  });

  it("leaves out people still waiting for approval", () => {
    expect(toAssignableMembers([membership({ role: "PENDING_MEMBER" })])).toEqual([]);
  });
});
