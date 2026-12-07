/**
 * Migration 0052 · WP5 Strategy Lab: `backtest_runs` stores one costed backtest per row — the
 * zero-leverage config, the full result (metrics, honesty panel, leverage warning mirror) and the
 * per-trial Sharpe ratios that make the experiment group's Deflated Sharpe honest. Prices are
 * read from the shared `price_bars_daily` warehouse (source recorded per run), never re-cached.
 * Tenants read and write only their own rows.
 */
const USER_PRED = "kanon_rls_is_system() OR kanon_rls_open() OR user_id = kanon_rls_uid()";

export const KANON_BACKTEST_RUNS_SQL = `
CREATE TABLE IF NOT EXISTS backtest_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  experiment_id TEXT NOT NULL,
  ticker TEXT NOT NULL,
  strategy_kind TEXT NOT NULL,
  config_json JSONB NOT NULL,
  result_json JSONB NOT NULL,
  trial_count INTEGER NOT NULL DEFAULT 0,
  trial_sharpes JSONB NOT NULL DEFAULT '[]'::jsonb,
  price_source TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT backtest_runs_trial_count_check CHECK (trial_count >= 0),
  CONSTRAINT backtest_runs_strategy_kind_check CHECK (strategy_kind IN ('dca', 'value_averaging', 'periodic_rebalance', 'valuation_band', 'thesis_rule'))
);
CREATE INDEX IF NOT EXISTS idx_backtest_runs_user_created ON backtest_runs (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_backtest_runs_user_experiment ON backtest_runs (user_id, experiment_id, created_at);

ALTER TABLE backtest_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE backtest_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_backtest_runs_select ON backtest_runs;
DROP POLICY IF EXISTS kanon_rls_backtest_runs_write ON backtest_runs;
CREATE POLICY kanon_rls_backtest_runs_select ON backtest_runs FOR SELECT USING (${USER_PRED});
CREATE POLICY kanon_rls_backtest_runs_write ON backtest_runs FOR ALL USING (${USER_PRED}) WITH CHECK (${USER_PRED});
`;
