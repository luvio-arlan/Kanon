import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveSignupMode } from "../../../contracts/account-contracts";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { signupInvitesTable, usersTable } from "../../schema";
import { registerUser } from "../auth-store";
import { createSignupInvite, SignupInviteRejectedError } from "./signup-invites-store";
import { withSystemContext, withTenantContext } from "./tenant-context";

const PASSWORD = "Password123!";

describe("WP1 invite-only signup (signup_invites)", () => {
  let db: KanonDb;
  let close: () => Promise<void>;
  let phoneSeq = 0;

  beforeAll(async () => {
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
  });

  afterAll(async () => {
    await close();
  });

  function nextPhone() {
    phoneSeq += 1;
    return `+86138000490${String(phoneSeq).padStart(2, "0")}`;
  }

  function mintInvite(maxUses = 1, days = 14) {
    return withSystemContext(db, "auth_bootstrap", (tx) =>
      createSignupInvite(tx, { maxUses, days, note: "test", createdBy: "vitest" }),
    );
  }

  function registerWith(inviteCode: string | undefined, phone = nextPhone()) {
    return withSystemContext(db, "auth_bootstrap", (tx) =>
      registerUser(
        tx,
        {
          phone,
          password: PASSWORD,
          confirmPassword: PASSWORD,
          seedStarterWorkspace: false,
          inviteCode,
        },
        { requireInvite: true },
      ),
    );
  }

  async function rejection(promise: Promise<unknown>) {
    const err = await promise.then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(SignupInviteRejectedError);
    return (err as SignupInviteRejectedError).code;
  }

  async function usedCount(id: string) {
    const [row] = await withSystemContext(db, "auth_bootstrap", (tx) =>
      tx.select().from(signupInvitesTable).where(eq(signupInvitesTable.id, id)),
    );
    return row?.usedCount;
  }

  it("fails closed to invite mode unless KANON_SIGNUP_MODE is explicitly open", () => {
    expect(resolveSignupMode(undefined)).toBe("invite");
    expect(resolveSignupMode("")).toBe("invite");
    expect(resolveSignupMode("opn")).toBe("invite");
    expect(resolveSignupMode(" OPEN ")).toBe("open");
  });

  it("stores only the hash and accepts the code in any case or grouping", async () => {
    const invite = await mintInvite();
    expect(invite.code).toMatch(/^[2-9A-HJKMNP-Z]{4}(-[2-9A-HJKMNP-Z]{4}){3}$/);
    const rows = await withSystemContext(db, "auth_bootstrap", (tx) =>
      tx.select().from(signupInvitesTable).where(eq(signupInvitesTable.id, invite.id)),
    );
    expect(JSON.stringify(rows)).not.toContain(invite.code);
    const res = await registerWith(` ${invite.code.toLowerCase().replaceAll("-", "")} `);
    expect(res.user.role).toBe("member");
    expect(await usedCount(invite.id)).toBe(1);
  });

  it("rejects missing, unknown, expired, revoked and exhausted codes without creating users", async () => {
    const before = await withSystemContext(db, "auth_bootstrap", (tx) =>
      tx.select({ n: sql<number>`count(*)::int` }).from(usersTable),
    );
    expect(await rejection(registerWith(undefined))).toBe("INVITE_REQUIRED");
    expect(await rejection(registerWith("AAAA-BBBB-CCCC-DDDD"))).toBe("INVITE_INVALID");

    const expired = await mintInvite();
    await withSystemContext(db, "auth_bootstrap", async (tx) => {
      await tx
        .update(signupInvitesTable)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(signupInvitesTable.id, expired.id));
    });
    expect(await rejection(registerWith(expired.code))).toBe("INVITE_INVALID");

    const revoked = await mintInvite(5);
    await withSystemContext(db, "auth_bootstrap", async (tx) => {
      await tx
        .update(signupInvitesTable)
        .set({ revokedAt: new Date() })
        .where(eq(signupInvitesTable.id, revoked.id));
    });
    expect(await rejection(registerWith(revoked.code))).toBe("INVITE_INVALID");

    const single = await mintInvite(1);
    await registerWith(single.code);
    expect(await rejection(registerWith(single.code))).toBe("INVITE_INVALID");
    expect(await usedCount(single.id)).toBe(1);

    const after = await withSystemContext(db, "auth_bootstrap", (tx) =>
      tx.select({ n: sql<number>`count(*)::int` }).from(usersTable),
    );
    expect(after[0]?.n).toBe((before[0]?.n ?? 0) + 1);
  });

  it("lets exactly one of two concurrent registrations spend a single-use code", async () => {
    const invite = await mintInvite(1);
    const results = await Promise.allSettled([
      registerWith(invite.code),
      registerWith(invite.code),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toBeInstanceOf(SignupInviteRejectedError);
    expect(await usedCount(invite.id)).toBe(1);
  });

  it("rolls back the spent use when the user insert fails (duplicate phone)", async () => {
    const phone = nextPhone();
    const first = await mintInvite(1);
    await registerWith(first.code, phone);
    const second = await mintInvite(1);
    await expect(registerWith(second.code, phone)).rejects.not.toBeInstanceOf(
      SignupInviteRejectedError,
    );
    expect(await usedCount(second.id)).toBe(0);
  });

  it("is invisible and unwritable outside system context", async () => {
    const reg = await registerWith((await mintInvite()).code);
    const seen = await withTenantContext(db, reg.user.id, (tx) =>
      tx.select().from(signupInvitesTable),
    );
    expect(seen).toHaveLength(0);
    await expect(
      withTenantContext(db, reg.user.id, (tx) =>
        createSignupInvite(tx, { maxUses: 1, days: 1, createdBy: reg.user.id }),
      ),
    ).rejects.toThrow();
  });

  it("validates mint bounds", async () => {
    await expect(mintInvite(0)).rejects.toThrow(RangeError);
    await expect(mintInvite(101)).rejects.toThrow(RangeError);
    await expect(mintInvite(1, 0)).rejects.toThrow(RangeError);
    await expect(mintInvite(1, 91)).rejects.toThrow(RangeError);
  });
});
