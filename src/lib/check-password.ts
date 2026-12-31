import { compare } from "bcrypt";
import { prisma } from "@/lib/db";
import { findUserIdByEmail } from "@/lib/user-lookup";

/** The account an email and password belong to, or null if they don't match one. */
export async function checkPassword(email?: string, password?: string) {
  if (!email || !password) return null;
  const userId = await findUserIdByEmail(email);
  const user = userId === null ? null : await prisma.user.findUnique({
    where: { id: userId },
    omit: { password: false },
  });
  return user?.password && (await compare(password, user.password)) ? user : null;
}
