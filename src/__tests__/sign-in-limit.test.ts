import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hash } from "bcrypt";
import { TOO_MANY_TRIES } from "@greekdash/shared/sign-in";

const { db, findUserIdByEmail } = vi.hoisted(() => ({
  db: { user: { findUnique: vi.fn() } },
  findUserIdByEmail: vi.fn(),
}));
// Stands in for the table. tests/e2e/password-tries.spec.ts uses the real one.
vi.mock("@/lib/password-tries", () => {
  const tries = new Map<string, number>();
  return {
    mayTryPassword: async (who: string) => tries.set(who, (tries.get(who) ?? 0) + 1).get(who)! <= 10,
    clearPasswordTries: async (who: string) => void tries.delete(who),
  };
});
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/user-lookup", async (original) => ({ ...(await original<object>()), findUserIdByEmail }));
vi.mock("@/lib/mobile-session", () => ({ mobileSession: async (id: string) => ({ token: "t", user: { id } }) }));

import { authOptions } from "@/lib/auth-options";
import { POST as appSignIn } from "@/app/api/mobile/sign-in/route";

type Authorize = (credentials: object, request: object) => Promise<unknown>;
const password = authOptions.providers.find(({ id }) => id === "credentials") as unknown as { options: { authorize: Authorize } };

// How each one answers: "in", or the message shown
const site = (email: string, pass: string, headers: Record<string, string>) =>
  password.options.authorize({ email, password: pass }, { headers }).then(() => "in", (error: Error) => error.message);
const app = async (email: string, pass: string, headers: Record<string, string>) => {
  const body = JSON.stringify({ email, password: pass });
  const response = await appSignIn(new Request("http://localhost/api/mobile/sign-in", { method: "POST", headers, body }));
  return response.ok ? "in" : (await response.json()).error;
};

let passwordHash: string;
beforeAll(async () => {
  passwordHash = await hash("right-password", 4);
});
beforeEach(() => {
  findUserIdByEmail.mockResolvedValue("u1");
  db.user.findUnique.mockResolvedValue({ id: "u1", password: passwordHash });
});

describe.each([["site", site], ["app", app]])("wrong passwords on the %s", (name, signIn) => {
  const from = (ip: string) => ({ "x-forwarded-for": ip });

  it("stops after 10, even for the right password, and only for that person and network", async () => {
    const email = `limit-${name}@example.com`;
    for (let i = 0; i < 10; i++) expect(await signIn(email, "wrong", from("1.1.1.1"))).not.toBe(TOO_MANY_TRIES);
    expect(await signIn(email.toUpperCase(), "right-password", from("1.1.1.1"))).toBe(TOO_MANY_TRIES);
    expect(await signIn(`other-${email}`, "right-password", from("1.1.1.1"))).toBe("in");
    expect(await signIn(email, "right-password", from("2.2.2.2"))).toBe("in");
  });

  it("starts the count again after signing in", async () => {
    const email = `reset-${name}@example.com`;
    for (let i = 0; i < 9; i++) await signIn(email, "wrong", from("1.1.1.1"));
    expect(await signIn(email, "right-password", from("1.1.1.1"))).toBe("in");
    for (let i = 0; i < 9; i++) await signIn(email, "wrong", from("1.1.1.1"));
    expect(await signIn(email, "right-password", from("1.1.1.1"))).toBe("in");
  });

  it("can't be dodged with a made-up address header", async () => {
    const email = `dodge-${name}@example.com`;
    const headers = (i: number) => ({ ...from("1.1.1.1"), "cf-connecting-ip": `9.9.9.${i}` });
    for (let i = 0; i < 10; i++) await signIn(email, "wrong", headers(i));
    expect(await signIn(email, "right-password", headers(10))).toBe(TOO_MANY_TRIES);
  });
});

it("counts tries on the site and the app together", async () => {
  const email = "both@example.com";
  const headers = { "x-forwarded-for": "3.3.3.3" };
  for (let i = 0; i < 5; i++) {
    await site(email, "wrong", headers);
    await app(email, "wrong", headers);
  }
  expect(await site(email, "right-password", headers)).toBe(TOO_MANY_TRIES);
  expect(await app(email, "right-password", headers)).toBe(TOO_MANY_TRIES);
});
