import type { BacktestConfig } from "@kanon/core";
import {
  getPriceBarCoverage,
  getSecurityByTicker,
  type KanonDb,
  type LoadedBacktestMarket,
  loadBacktestMarket,
} from "@kanon/core/db";
import { generateRequestId, logStructuredApiEvent } from "../../_lib/logger";
import { runSyncDailyBarsForTicker } from "../../_lib/on-demand-sync";

const SYNC_TIMEOUT_MS = 15_000;
/** Same depth the daily-bars sync treats as "has history" (≈ one trading year). */
const MIN_WAREHOUSE_BARS = 240;
const STALE_AFTER_MS = 7 * 86_400_000;

async function needsSync(
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>,
  ticker: string,
): Promise<boolean> {
  const coverage = await withDb(async (tx) => {
    const security = await getSecurityByTicker(tx, ticker);
    return security ? getPriceBarCoverage(tx, security.id) : null;
  });
  if (!coverage || coverage.count < MIN_WAREHOUSE_BARS || !coverage.latestDate) return true;
  return Date.now() - Date.parse(`${coverage.latestDate}T00:00:00Z`) > STALE_AFTER_MS;
}

async function syncBarsBestEffort(ticker: string, startedAt: number): Promise<void> {
  try {
    await runSyncDailyBarsForTicker(ticker, { signal: AbortSignal.timeout(SYNC_TIMEOUT_MS) });
  } catch (err) {
    logStructuredApiEvent({
      level: "warn",
      requestId: generateRequestId(),
      route: "/api/lab/backtests",
      status: 422,
      durationMs: Math.round(performance.now() - startedAt),
      code: "LAB_BARS_SYNC_FAILED",
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Reads the shared `price_bars_daily` warehouse. Only when the ticker's history is missing, thin or
 * stale does it run the same on-demand Yahoo / Polygon sync the thesis flow uses (a window outside
 * existing coverage cannot be fixed by syncing). Never synthesizes bars.
 */
export async function loadLabMarket(
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>,
  config: BacktestConfig,
  withFundamentals: boolean,
  startedAt: number,
): Promise<LoadedBacktestMarket | null> {
  if (await needsSync(withDb, config.ticker)) await syncBarsBestEffort(config.ticker, startedAt);
  return withDb((tx) => loadBacktestMarket(tx, config, { withFundamentals }));
}
