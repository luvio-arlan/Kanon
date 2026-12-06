/**
 * Migration 0048 · Wave W3 hot-path composite & partial indexes:
 * Eliminates sequential scans on audit_log chain-tail, memberships, filings, corporate_actions,
 * theses ticker lookups, alert_rules cursor paging, jobs maintenance/lease recovery, and ledger tables.
 */
export const KANON_WAVE_W3_PERF_INDEXES_SQL = `
CREATE INDEX IF NOT EXISTS idx_filings_security_form_filed
  ON filings (security_id, form, filed_at DESC);

CREATE INDEX IF NOT EXISTS idx_corporate_actions_security_kind_date
  ON corporate_actions (security_id, kind, ex_date ASC);

CREATE INDEX IF NOT EXISTS idx_audit_log_chain_tail
  ON audit_log (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_org_created
  ON audit_log (org_id, created_at DESC)
  WHERE org_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_memberships_user_accepted
  ON memberships (user_id, org_id, role)
  WHERE accepted_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_theses_ticker_status
  ON theses (ticker, status);

CREATE INDEX IF NOT EXISTS idx_alert_rules_enabled_id
  ON alert_rules (id)
  WHERE enabled = true;

CREATE INDEX IF NOT EXISTS idx_alert_rules_kind_thesis
  ON alert_rules (kind, thesis_id)
  WHERE enabled = true;

CREATE INDEX IF NOT EXISTS idx_jobs_running_locked_until
  ON jobs (locked_until)
  WHERE status = 'running';

CREATE INDEX IF NOT EXISTS idx_jobs_status_created
  ON jobs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_portfolio_accounts_user_created
  ON portfolio_accounts (user_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_app_error_events_last_seen
  ON app_error_events (last_seen_at);

CREATE INDEX IF NOT EXISTS idx_ic_approvals_thesis_created
  ON ic_approvals (thesis_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_thesis_comments_thesis_created
  ON thesis_comments (thesis_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_securities_cik
  ON securities (cik)
  WHERE cik IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_forecasts_user_unresolved
  ON forecasts (user_id, resolve_by)
  WHERE resolved_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_account_date_created
  ON transactions (account_id, trade_date DESC, created_at DESC);
`;
