import {
  analyzeSecForensics,
  analyzeSecQuality,
  hasLocalOnlyMarker,
  restrictedFinancials,
  type SavedAgentRun,
  type SecSnapshot,
} from "@kanon/core";

export const LOCAL_FINANCIAL_MESSAGE = "财报包含仅限本地使用的资料，未向外部工具提供相关指标。";

export function shareableFacts(sec: SecSnapshot | null, latest?: SavedAgentRun | null) {
  const restricted = restrictedFinancials(sec);
  const hidden = restricted || latest?.briefing.localOnly || hasLocalOnlyMarker(latest?.briefing);
  return {
    secQuality: restricted ? null : analyzeSecQuality(sec?.annuals ?? []),
    secForensics: restricted
      ? null
      : analyzeSecForensics(sec?.annuals ?? [], sec?.quarterlies ?? []),
    latestAgentBriefing: hidden ? null : (latest?.briefing ?? null),
    ...(restricted ? { financialGap: LOCAL_FINANCIAL_MESSAGE } : {}),
  };
}
