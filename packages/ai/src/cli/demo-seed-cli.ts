import crypto from "node:crypto";
import { parseArgs } from "node:util";
import { failCli, openCliDb } from "@kanon/core/db";
import { seedDemoAccount } from "../demo/seed-demo";

/**
 * `pnpm demo:seed [--phone 13800000001] [--password <pw>] [--json]`
 * Writes through DATABASE_URL_MIGRATE (production) or the local PGlite at KANON_DATA_DIR and prints
 * the demo login once. Without --password a random one is generated.
 */
function parseCliArgs() {
  const { values } = parseArgs({
    options: {
      phone: { type: "string", default: "13800000001" },
      password: { type: "string" },
      json: { type: "boolean", default: false },
    },
    strict: true,
  });
  const password = values.password ?? `Demo-${crypto.randomBytes(6).toString("hex")}-7`;
  return { phone: values.phone, password, json: values.json };
}

async function main() {
  const args = parseCliArgs();
  const appUrl = (process.env.KANON_APP_URL?.trim() || "https://app.kanon.hk").replace(/\/+$/, "");
  const { db, close } = await openCliDb("demo:seed");
  try {
    const summary = await seedDemoAccount(db, { phone: args.phone, password: args.password });
    const login = { phone: summary.phone, password: args.password, link: `${appUrl}/login` };
    if (args.json) {
      process.stdout.write(`${JSON.stringify({ ...login, thesisIds: summary.thesisIds })}\n`);
    } else {
      process.stdout.write(
        `手机号  ${login.phone}\n密码    ${login.password}\n登录    ${login.link}\n已写入 ${summary.thesisIds.length} 份研究档案、${summary.icRuns} 次 IC 记录、${summary.alerts} 条纪律提醒。密码不会再次显示。\n`,
      );
    }
  } catch (err) {
    failCli("demo:seed", err instanceof Error ? err.message : String(err));
  } finally {
    await close();
  }
}

void main();
