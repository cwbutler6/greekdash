import { MembershipRole } from "@/generated/prisma";
import { ACTIVE_ADMIN, ACTIVE_MEMBER } from "@/lib/chapter-access";

/** Who each choice on the broadcast form reaches. The page counts and the send both use this. */
export const broadcastAudience = {
  all: ACTIVE_MEMBER,
  admins: ACTIVE_ADMIN,
  members: { isActive: true, role: MembershipRole.MEMBER },
};

export type { BroadcastFilter } from "@greekdash/shared/validations/broadcast";
