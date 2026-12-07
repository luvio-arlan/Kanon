import { eq } from "drizzle-orm";
import { normalizeChinaPhone } from "../../../contracts/auth-contracts";
import type { KanonDb } from "../../bootstrap";
import { thesesTable, usersTable } from "../../schema";
import {
  DEMO_ALERT_KINDS,
  DEMO_DISPLAY_NAME,
  DEMO_FORECASTS,
  DEMO_LEDGER,
  DEMO_NOTES,
  DEMO_REVIEWS,
  DEMO_THESIS_RECORDS,
} from "../../seeds/demo-fixtures";
import { registerUser } from "../auth-store";
import { createResearchNote } from "../library/research-notes-store";
import { createQuarterlyReview } from "../review-and-agent-store";
import { buildUserScopedId, provisionStarterWorkspaceForUser } from "../starter-workspace";
import { evaluateAlertRules, upsertAlertRule } from "../workflows/alert-evaluator-store";
import { createImmutableForecast, listInboxItems } from "../workflows/inbox-and-forecasts-store";
import {
  createPortfolioAccount,
  recordPortfolioTransaction,
} from "../workflows/portfolio-ledger-store";

export class DemoAccountExistsError extends Error {
  constructor(phone: string) {
    super(`手机号 ${phone} 已注册，演示账号未创建。换一个 --phone 再试。`);
    this.name = "DemoAccountExistsError";
  }
}

/** Creates a regular member login for the demo (role `demo` cannot sign in). Run in `auth_bootstrap`. */
export async function createDemoAccount(
  db: KanonDb,
  input: { phone: string; password: string },
): Promise<{ userId: string; phone: string }> {
  const phone = normalizeChinaPhone(input.phone);
  if (!phone) throw new Error(`手机号 ${input.phone} 不是有效的 +86 11 位手机号。`);
  const [taken] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.phoneE164, phone))
    .limit(1);
  if (taken) throw new DemoAccountExistsError(phone);
  const { user } = await registerUser(db, {
    phone,
    password: input.password,
    confirmPassword: input.password,
    displayName: DEMO_DISPLAY_NAME,
    seedStarterWorkspace: false,
  });
  return { userId: user.id, phone };
}

async function seedDemoLedger(db: KanonDb, userId: string, thesisByTicker: Map<string, string>) {
  const account = await createPortfolioAccount(db, { userId, name: DEMO_LEDGER.accountName });
  await recordPortfolioTransaction(db, {
    accountId: account.id,
    userId,
    ticker: "CASH",
    action: "deposit",
    quantity: DEMO_LEDGER.deposit.amount,
    price: 1,
    tradeDate: DEMO_LEDGER.deposit.tradeDate,
    noLeverageConfirmed: true,
    note: "期初现金",
  });
  for (const buy of DEMO_LEDGER.buys) {
    await recordPortfolioTransaction(db, {
      accountId: account.id,
      userId,
      thesisId: thesisByTicker.get(buy.ticker) ?? null,
      ticker: buy.ticker,
      action: "buy",
      quantity: buy.quantity,
      price: buy.price,
      tradeDate: buy.tradeDate,
      noLeverageConfirmed: true,
      note: "现金买入，零杠杆",
    });
  }
}

async function seedDemoReviews(db: KanonDb, userId: string, thesisByTicker: Map<string, string>) {
  for (const record of DEMO_THESIS_RECORDS) {
    const fixture = DEMO_REVIEWS[record.ticker];
    const thesisId = thesisByTicker.get(record.ticker);
    if (!fixture || !thesisId) continue;
    const titles = new Map(record.hypotheses.map((h) => [h.id, h.title]));
    await createQuarterlyReview(
      db,
      thesisId,
      {
        quarterLabel: fixture.quarterLabel,
        summary: fixture.summary,
        applyStatusUpdates: true,
        hypothesisVerdicts: fixture.verdicts.map(({ seedId, ...rest }) => ({
          ...rest,
          hypothesisId: buildUserScopedId(userId, seedId),
          title: titles.get(seedId) ?? seedId,
        })),
      },
      userId,
    );
  }
}

async function seedDemoLibrary(
  db: KanonDb,
  userId: string,
  thesisByTicker: Map<string, string>,
  now: Date,
) {
  for (const [ticker, thesisId] of thesisByTicker) {
    for (const input of DEMO_NOTES[ticker] ?? []) {
      await createResearchNote(db, { thesisId, userId, input });
    }
    const forecast = DEMO_FORECASTS[ticker];
    if (!forecast) continue;
    const resolveBy = new Date(now.getTime() + forecast.resolveInDays * 86_400_000);
    await createImmutableForecast(db, {
      userId,
      thesisId,
      question: forecast.question,
      probabilities: forecast.probabilities,
      resolveBy: resolveBy.toISOString().slice(0, 10),
    });
  }
}

/**
 * Fills a fresh demo account: three five-step dossiers (MU, NVDA, TSM), a zero-leverage ledger,
 * one quarterly review, research notes and an open forecast per dossier, and WP3 discipline rules evaluated once for this user only.
 * IC Agent runs are added by the `pnpm demo:seed` CLI, which owns the AI engine.
 */
export async function seedDemoWorkspace(
  db: KanonDb,
  userId: string,
  now = new Date(),
): Promise<{ thesisIds: string[]; alerts: number }> {
  await provisionStarterWorkspaceForUser(db, userId, DEMO_THESIS_RECORDS);
  const rows = await db
    .select({ id: thesesTable.id, ticker: thesesTable.ticker })
    .from(thesesTable)
    .where(eq(thesesTable.userId, userId));
  const thesisByTicker = new Map(rows.map((r) => [r.ticker, r.id]));
  await seedDemoLedger(db, userId, thesisByTicker);
  await seedDemoReviews(db, userId, thesisByTicker);
  await seedDemoLibrary(db, userId, thesisByTicker, now);
  for (const kind of DEMO_ALERT_KINDS) {
    await upsertAlertRule(db, { userId, kind, configJson: {} });
  }
  await evaluateAlertRules(db, { now, userId });
  return {
    thesisIds: DEMO_THESIS_RECORDS.flatMap((r) => thesisByTicker.get(r.ticker) ?? []),
    alerts: (await listInboxItems(db, userId)).length,
  };
}
