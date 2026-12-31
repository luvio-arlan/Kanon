import {
  CreateThesisResponseSchema,
  type MarketBootstrapResponse,
  MarketBootstrapResponseSchema,
  type MarketQuoteSnapshot,
  type PriceChoice,
  RefreshPricesResponseSchema,
  resolveThesisCurrency,
  type SparklinePoint,
  STARTER_CONVICTION_PREFIX,
  type ThesisDetail,
  ThesisMutationResponseSchema,
  TickerSymbolSchema,
} from "@kanon/core";
import { formatQuotePrice } from "@kanon/ui";
import { toast } from "sonner";
import { buildMarketHeaders, marketConfigFingerprint } from "@/shared/lib/client-provider-storage";
import { numberFieldValue } from "@/shared/lib/input-values";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export interface NewThesisDraft {
  ticker: string;
  companyName: string;
  sectorTag: string;
  currentPrice: string;
  convictionSummary: string;
  latestSecEps?: number;
  priceHistory?: SparklinePoint[];
}

export const INSTITUTIONAL_THESIS_PRESETS: readonly NewThesisDraft[] = [
  {
    ticker: "TSM",
    companyName: "台积电",
    sectorTag: "晶圆代工 · 先进封装",
    currentPrice: "",
    convictionSummary: `${STARTER_CONVICTION_PREFIX}先进制程的产品组合和产能利用率，能否覆盖扩产带来的折旧？`,
  },
  {
    ticker: "MSFT",
    companyName: "微软",
    sectorTag: "企业软件 · Azure 云",
    currentPrice: "",
    convictionSummary: `${STARTER_CONVICTION_PREFIX}云业务新增收入能否覆盖算力投入和折旧？`,
  },
  {
    ticker: "ASML",
    companyName: "阿斯麦",
    sectorTag: "半导体设备 · EUV 光刻",
    currentPrice: "",
    convictionSummary: `${STARTER_CONVICTION_PREFIX}新设备交付与服务收入能否支撑毛利率？`,
  },
  {
    ticker: "COST",
    companyName: "开市客",
    sectorTag: "会员零售 · 供应链效率",
    currentPrice: "",
    convictionSummary: `${STARTER_CONVICTION_PREFIX}续费率与会员费收入能否缓冲经营成本上升？`,
  },
  {
    ticker: "META",
    companyName: "Meta Platforms",
    sectorTag: "数字广告 · 开源 AI",
    currentPrice: "",
    convictionSummary: `${STARTER_CONVICTION_PREFIX}广告投放效率的改善能否抵消新增算力成本？`,
  },
];

const DEFAULT_SECTOR_TAG = "待分类";

export function isDraftSubmittable(draft: NewThesisDraft): boolean {
  const priceNum = numberFieldValue(draft.currentPrice);
  return (
    TickerSymbolSchema.safeParse(draft.ticker).success && Number.isFinite(priceNum) && priceNum > 0
  );
}

export async function apiCreateThesis(draft: NewThesisDraft): Promise<ThesisDetail | null> {
  const priceNum = numberFieldValue(draft.currentPrice);
  const ticker = draft.ticker.trim().toUpperCase();
  if (!ticker) {
    toast.error("请先输入股票代码");
    return null;
  }
  if (!Number.isFinite(priceNum) || priceNum <= 0) {
    toast.error("请填写有效的当前参考价");
    return null;
  }
  const res = await kanonFetch("/api/theses", CreateThesisResponseSchema, {
    method: "POST",
    body: {
      ticker,
      companyName: draft.companyName.trim() || ticker,
      sectorTag: draft.sectorTag.trim() || DEFAULT_SECTOR_TAG,
      currentPrice: priceNum,
      convictionSummary: draft.convictionSummary.trim() || undefined,
      latestSecEps: draft.latestSecEps,
      priceHistory: draft.priceHistory,
    },
    fallbackError: "创建标的失败",
  });
  if (!res.ok) {
    toast.error(res.error);
    return null;
  }
  toast.success(`已新建 ${res.data.thesis.companyName} (${res.data.thesis.ticker}) 研究档案`);
  return res.data.thesis;
}

export async function apiBootstrapTicker(
  ticker: string,
  options?: { quiet?: boolean; signal?: AbortSignal },
): Promise<MarketBootstrapResponse | null> {
  const clean = ticker.trim().toUpperCase();
  if (!clean) {
    if (!options?.quiet) toast.error("请先输入美股代码（如 AVGO / COST）");
    return null;
  }
  const res = await kanonFetch(
    `/api/market/bootstrap?ticker=${encodeURIComponent(clean)}`,
    MarketBootstrapResponseSchema,
    {
      headers: buildMarketHeaders(),
      fallbackError: "自动识别美股档案失败，可继续手工填写",
      timeoutMs: 15_000,
      signal: options?.signal,
    },
  );
  if (!res.ok) {
    if (!options?.quiet) toast.error(res.error);
    return null;
  }
  if (res.data.ticker.trim().toUpperCase() !== clean) return null;
  if (!options?.quiet) toast.success(res.data.notice);
  return res.data;
}

export function mergeLiveIntoPreset(
  preset: NewThesisDraft,
  info: MarketBootstrapResponse | null,
): NewThesisDraft {
  if (!info || info.ticker.toUpperCase() !== preset.ticker.trim().toUpperCase())
    return { ...preset, currentPrice: "", latestSecEps: undefined, priceHistory: undefined };
  return {
    ...preset,
    currentPrice: info.currentPrice !== null ? String(info.currentPrice) : "",
    latestSecEps: info.latestEps ?? undefined,
    priceHistory: info.sparkline ?? undefined,
  };
}

export async function apiCalibratePrices(
  selection: PriceChoice[],
): Promise<{ theses: ThesisDetail[]; quotes?: Record<string, MarketQuoteSnapshot> } | null> {
  const fingerprint = marketConfigFingerprint();
  const res = await kanonFetch("/api/market/refresh-prices", RefreshPricesResponseSchema, {
    method: "POST",
    headers: buildMarketHeaders(),
    body: { mode: "extended", selection },
    fallbackError: "行情校准失败，已保留原参考价",
  });
  if (!res.ok) {
    toast.error(res.error);
    return null;
  }
  if (res.data.skippedTickers.length) toast.warning(res.data.notice);
  else if (res.data.updatedCount > 0) toast.success(res.data.notice);
  else toast(res.data.notice);
  return {
    theses: res.data.updatedTheses,
    quotes: fingerprint === marketConfigFingerprint() ? res.data.quotes : undefined,
  };
}

export async function apiCalibratePriceAnchor(
  thesisId: string,
  expectedUpdatedAt: string,
  currentPrice: number,
): Promise<ThesisDetail | null> {
  if (!Number.isFinite(currentPrice) || currentPrice < 0.01) {
    toast.error("请输入不低于 0.01 的参考价");
    return null;
  }
  const res = await kanonFetch(`/api/theses/${thesisId}`, ThesisMutationResponseSchema, {
    method: "PATCH",
    body: { step: "price_anchor", currentPrice, expectedUpdatedAt },
    fallbackError: "校准参考价失败",
  });
  if (!res.ok) {
    toast.error(res.error);
    return null;
  }
  toast.success(
    `已将 ${res.data.thesis.ticker} 参考价校准至 ${formatQuotePrice(res.data.thesis.currentPrice, resolveThesisCurrency({ ticker: res.data.thesis.ticker }))}`,
  );
  return res.data.thesis;
}
