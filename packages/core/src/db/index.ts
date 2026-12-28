export { failCli, openCliDb } from "./cli/open-cli-db";
export {
  type DbHealthStats,
  getKanonDb,
  type KanonDb,
  type KanonDbEngine,
  MigrationsPendingError,
  pingKanonDb,
  runInTransaction,
} from "./client";
export {
  KANON_MIGRATIONS,
  KANON_POSTGRES_DDL,
  type KanonMigration,
  runKanonMigrations,
} from "./migrations";
export {
  authenticateApiToken,
  createApiToken,
  listApiTokens,
  revokeApiToken,
} from "./repositories/account/api-tokens-store";
export {
  changeUserPassword,
  listUserSessions,
  revokeOtherUserSessions,
  updateUserProfile,
} from "./repositories/account/profile-and-sessions";
export * from "./repositories/agent/agent-apply-store";
export * from "./repositories/agent/mcp-connections-store";
export {
  ArchiveTickerConflictError,
  importThesisArchive,
} from "./repositories/archive-importer";
export {
  finalizeUserLogin,
  getSessionUser,
  registerUser,
  revokeSession,
  SESSION_TTL_DAYS,
  verifyUserCredentials,
} from "./repositories/auth-store";
export * from "./repositories/billing/subscriptions-store";
export { listCopilotOutputs, upsertCopilotOutput } from "./repositories/copilot-store";
export {
  createDemoAccount,
  DemoAccountExistsError,
  seedDemoWorkspace,
} from "./repositories/demo/demo-workspace";
export {
  listDisciplineDecisionsForItems,
  recordDisciplineDecision,
} from "./repositories/discipline/discipline-decisions-store";
export {
  addDisciplineEntry,
  deleteThesis,
  getSecSnapshot,
  listGlossaryTerms,
  upsertSecSnapshot,
} from "./repositories/discipline-mutations";
export * from "./repositories/enterprise/ic-and-compliance-store";
export { buildServerThesisSnapshot } from "./repositories/enterprise/ic-snapshot-hash";
export { submitVersionedMcpProposal } from "./repositories/enterprise/mcp-proposals-store";
export * from "./repositories/enterprise/organizations-and-rls-store";
export * from "./repositories/intel/guidance-candidates-store";
export * from "./repositories/intel/guidance-resolver";
export * from "./repositories/intel/guidance-store";
export {
  adoptIntakeCandidate,
  IntakePolicyError,
  listThesisIntake,
  rejectIntakeCandidate,
  saveIntakeExtraction,
} from "./repositories/intel/intake-store";
export * from "./repositories/intel/redline-store";
export * from "./repositories/intel/segment-store";
export {
  type LoadedBacktestMarket,
  loadBacktestMarket,
} from "./repositories/lab/backtest-market-loader";
export {
  getBacktestRun,
  insertBacktestRun,
  listBacktestRuns,
  listExperimentTrialSharpes,
  newExperimentId,
} from "./repositories/lab/backtest-runs-store";
export {
  createResearchNote,
  deleteResearchNote,
  listResearchNotes,
  updateResearchNote,
} from "./repositories/library/research-notes-store";
export {
  buildMarketQuoteCacheKey,
  getCachedMarketQuotes,
  SERVERLESS_QUOTE_CACHE_TTL_MS,
  upsertCachedMarketQuotes,
} from "./repositories/market/quote-cache-store";
export { createFeedbackNote } from "./repositories/ops/feedback-notes-store";
export { runDatabaseMaintenancePrune } from "./repositories/ops/maintenance-prune";
export { getQueueFreshness } from "./repositories/ops/queue-freshness";
export { recordUsageEvents } from "./repositories/ops/usage-counters-store";
export * from "./repositories/portfolio/analytics-context-store";
export * from "./repositories/portfolio/decision-snapshot-store";
export {
  findEarliestAccountTradeDate,
  findEarliestForeignLedgerDate,
  findFxBackfillStart,
} from "./repositories/portfolio/fx-coverage-store";
export {
  type DailyUsdPerUnitRate,
  loadFxRatesHistory,
} from "./repositories/portfolio/fx-rates-reader";
export * from "./repositories/portfolio/hypothesis-events-store";
export { getAccountTrialBalance } from "./repositories/portfolio/journal-store";
export { replayAndCommitAccountTransaction } from "./repositories/portfolio/ledger-replay-store";
export * from "./repositories/portfolio/performance-inputs-store";
export {
  createQuarterlyReview,
  deleteAgentRun,
  getLatestAgentRun,
  listInboundCrossChecks,
  listQuarterlyReviews,
  listQuarterlyReviewsByThesisIds,
  saveAgentRun,
} from "./repositories/review-and-agent-store";
export * from "./repositories/revision-queries";
export {
  getCachedSecFilingDoc,
  listCachedSecFilingDocsByTicker,
  upsertCachedSecFilingDoc,
} from "./repositories/sec/filing-docs-cache-store";
export {
  getSecSnapshotForUser,
  upsertUserSecOverride,
} from "./repositories/sec/user-sec-overrides-store";
export * from "./repositories/security/ai-credentials-and-usage-store";
export {
  countAppErrorsLast24h,
  countRecurringJobErrors,
  pruneOldAppErrorEvents,
  recordAppErrorEvent,
} from "./repositories/security/app-errors-store";
export { getDbSecurityPosture } from "./repositories/security/db-posture";
export {
  consumePersistentRateLimit,
  type RateLimitCheckResult,
} from "./repositories/security/rate-limit-store";
export { SignupInviteRejectedError } from "./repositories/security/signup-invites-store";
export {
  beginTotpEnrollment,
  checkAccountLockout,
  clearAccountLockout,
  confirmTotpEnrollment,
  disableUserTotpFactor,
  getUserTotpStatus,
  recordFailedLoginAttempt,
  TotpAlreadyEnabledError,
  verifyUserTotpFactor,
} from "./repositories/security/totp-and-lockout-store";
export {
  assertThesisAccess,
  batchUpdatePriceAnchors,
  buildThesisDeleteAccessWhere,
  buildThesisReadAccessWhere,
  buildThesisWriteAccessWhere,
  getThesisAccess,
  getThesisByTicker,
  getThesisIdentity,
  hasThesisCapability,
  listThesisWatchersByTicker,
  type ThesisAccess,
  type ThesisAccessMode,
  type ThesisCapability,
} from "./repositories/thesis/thesis-lookups";
export { loadThesisCanvasBootstrap } from "./repositories/thesis-canvas-bootstrap";
export {
  type CheckedStepUpdateResult,
  createThesis,
  updateThesisStepChecked,
} from "./repositories/thesis-mutations";
export { getThesisById, listTheses } from "./repositories/thesis-queries";
export {
  detectFactRestatements,
  getFactsAsOf,
  listPitFactHistory,
  type UpsertFinancialFactInput,
  upsertFinancialFacts,
} from "./repositories/warehouse/facts-pit-store";
export * from "./repositories/warehouse/filing-chunks-store";
export {
  listPeriodicFilingsBySecurity,
  type PeriodicForm,
  type StoredFilingRow,
  selectPrimaryPeriodicFiling,
  updateFilingPrimaryDocUrl,
  upsertFiling,
} from "./repositories/warehouse/filings-store";
export * from "./repositories/warehouse/jobs-and-peers-store";
export {
  getModelVersionById,
  listModelVersions,
  type ModelVersionDiffItem,
  type ModelVersionRecord,
  saveModelVersion,
} from "./repositories/warehouse/model-versions-store";
export {
  listThesisPeers,
  removeThesisPeer,
  type ThesisPeerRecord,
  upsertThesisPeer,
} from "./repositories/warehouse/peers-and-estimates-store";
export {
  computeRealHistoricalValuationBand,
  type DailyPriceBarInput,
  getLatestPriceBar,
  getPriceBarCoverage,
  listCorporateActions,
  listPriceBars,
  recordCorporateAction,
  replacePriceBarsForSecurity,
  updateThesisPriceByTicker,
  upsertPriceBars,
} from "./repositories/warehouse/price-bars-store";
export {
  type FxRateInput,
  getSecurityByTicker,
  markSecuritySecStatus,
  type SecurityRecord,
  type UpsertSecurityInput,
  upsertFxRates,
  upsertSecurity,
} from "./repositories/warehouse/securities-and-fx-store";
export * from "./repositories/warehouse/watchlist-enqueue";
export * from "./repositories/workflows/alert-evaluator-store";
export { notifyLinkedDownstreamTheses } from "./repositories/workflows/downstream-signal-store";
export {
  EarningsDeltaError,
  listEarningsDeltas,
  openOrUpdateEarningsDelta,
  signEarningsDelta,
} from "./repositories/workflows/earnings-delta-store";
export * from "./repositories/workflows/ibkr-import-store";
export * from "./repositories/workflows/inbox-and-forecasts-store";
export { confirmLegacyAccountCurrency } from "./repositories/workflows/ledger-legacy-confirm";
export * from "./repositories/workflows/portfolio-ledger-store";
export * from "./schema";
