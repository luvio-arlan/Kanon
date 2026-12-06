import os from "node:os";
import { parseArgs } from "node:util";
import { createSignupInvite } from "../repositories/security/signup-invites-store";
import { withSystemContext } from "../repositories/security/tenant-context";
import { failCli, openCliDb } from "./open-cli-db";

/**
 * `pnpm invite:create --uses 1 --days 14 --note "<备注>"`
 * Writes through DATABASE_URL_MIGRATE (production) or the local PGlite at KANON_DATA_DIR,
 * and prints the plaintext code and signup link exactly once.
 */
function parseCliArgs() {
  const { values } = parseArgs({
    options: {
      uses: { type: "string", default: "1" },
      days: { type: "string", default: "14" },
      note: { type: "string" },
      json: { type: "boolean", default: false },
    },
    strict: true,
  });
  return {
    maxUses: Number(values.uses),
    days: Number(values.days),
    note: values.note,
    json: values.json,
  };
}

async function main() {
  const args = parseCliArgs();
  const appUrl = (process.env.KANON_APP_URL?.trim() || "https://app.kanon.hk").replace(/\/+$/, "");
  const { db, close } = await openCliDb("invite:create");
  try {
    const invite = await withSystemContext(db, "auth_bootstrap", (tx) =>
      createSignupInvite(tx, { ...args, createdBy: `cli:${os.userInfo().username}` }),
    );
    const link = `${appUrl}/register?invite=${encodeURIComponent(invite.code)}`;
    if (args.json) {
      process.stdout.write(`${JSON.stringify({ code: invite.code, link })}\n`);
    } else {
      process.stdout.write(
        `邀请码  ${invite.code}\n注册链接 ${link}\n可用 ${args.maxUses} 次，${invite.expiresAt.toISOString()} 到期。明文不会再次显示。\n`,
      );
    }
  } catch (err) {
    failCli("invite:create", err instanceof Error ? err.message : String(err));
  } finally {
    await close();
  }
}

void main();
