import crypto from "node:crypto";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import type { KanonDb } from "../../client";
import { signupInvitesTable } from "../../schema";

const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LENGTH = 16;
const CODE_GROUP = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

export const SIGNUP_INVITE_LIMITS = { maxUses: 100, maxDays: 90 } as const;

export type SignupInviteRejection = "INVITE_REQUIRED" | "INVITE_INVALID";

/** Thrown inside the registration transaction so the user insert and invite consumption roll back together. */
export class SignupInviteRejectedError extends Error {
  readonly code: SignupInviteRejection;

  constructor(code: SignupInviteRejection) {
    super(code);
    this.name = "SignupInviteRejectedError";
    this.code = code;
  }
}

function normalizeSignupInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

function hashSignupInviteCode(raw: string): string {
  return crypto.createHash("sha256").update(normalizeSignupInviteCode(raw)).digest("hex");
}

function generateSignupInviteCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    if (i > 0 && i % CODE_GROUP === 0) code += "-";
    code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

export interface CreateSignupInviteInput {
  maxUses: number;
  days: number;
  note?: string;
  createdBy: string;
  now?: Date;
}

/** Creates an invite and returns the plaintext code exactly once; only its hash is persisted. */
export async function createSignupInvite(
  db: KanonDb,
  input: CreateSignupInviteInput,
): Promise<{ id: string; code: string; expiresAt: Date }> {
  const { maxUses, days } = input;
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > SIGNUP_INVITE_LIMITS.maxUses) {
    throw new RangeError(`maxUses must be an integer in 1..${SIGNUP_INVITE_LIMITS.maxUses}`);
  }
  if (!Number.isFinite(days) || days <= 0 || days > SIGNUP_INVITE_LIMITS.maxDays) {
    throw new RangeError(`days must be in (0, ${SIGNUP_INVITE_LIMITS.maxDays}]`);
  }
  const now = input.now ?? new Date();
  const code = generateSignupInviteCode();
  const id = `inv-${crypto.randomUUID().slice(0, 12)}`;
  const expiresAt = new Date(now.getTime() + days * DAY_MS);
  await db.insert(signupInvitesTable).values({
    id,
    codeHash: hashSignupInviteCode(code),
    createdBy: input.createdBy,
    maxUses,
    expiresAt,
    note: input.note?.trim() || null,
    createdAt: now,
  });
  return { id, code, expiresAt };
}

/**
 * Atomically spends one use of a live invite. The row lock taken by the conditional UPDATE
 * serializes concurrent callers, and the re-checked `used_count < max_uses` lets exactly
 * `max_uses` of them through.
 */
export async function consumeSignupInvite(
  db: KanonDb,
  rawCode: string,
  now: Date = new Date(),
): Promise<boolean> {
  if (normalizeSignupInviteCode(rawCode).length !== CODE_LENGTH) return false;
  const rows = await db
    .update(signupInvitesTable)
    .set({ usedCount: sql`${signupInvitesTable.usedCount} + 1` })
    .where(
      and(
        eq(signupInvitesTable.codeHash, hashSignupInviteCode(rawCode)),
        isNull(signupInvitesTable.revokedAt),
        gt(signupInvitesTable.expiresAt, now),
        lt(signupInvitesTable.usedCount, signupInvitesTable.maxUses),
      ),
    )
    .returning();
  return rows.length === 1;
}
