import { describe, expect, it } from "vitest";
import { roleChangeProblem } from "@/lib/chapter-access";

describe("changing the role of someone waiting for approval", () => {
  it("sends admins to the approval page, which also sets up dues and the email", () => {
    for (const actorRole of ["ADMIN", "OWNER"]) {
      expect(
        roleChangeProblem({ actorRole, currentRole: "PENDING_MEMBER", newRole: "MEMBER", otherActiveOwners: 1 })
      ).toMatch(/Pending Members/);
    }
  });
});
