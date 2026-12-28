import type { CreateResearchNoteInput, HypothesisVerdictItem } from "../../schemas/research";
import { SEED_THESIS_RECORDS } from "./seed-theses";
import { SEED_THESIS_TSM } from "./seed-thesis-tsm";
import type { SeedThesisRecord } from "./seed-types";

export const DEMO_THESIS_RECORDS: readonly SeedThesisRecord[] = [
  ...SEED_THESIS_RECORDS,
  SEED_THESIS_TSM,
];

export const DEMO_DISPLAY_NAME = "演示研究员";

export interface DemoReviewFixture {
  quarterLabel: string;
  summary: string;
  verdicts: ReadonlyArray<
    Omit<HypothesisVerdictItem, "hypothesisId" | "title"> & { seedId: string }
  >;
}

export const DEMO_REVIEWS: Readonly<Record<string, DemoReviewFixture>> = {
  MU: {
    quarterLabel: "FY27 Q1",
    summary:
      "营收 636 亿美元，毛利率 86.7%，利润增长仍主要来自涨价；合同负债翻倍，长期协议开始落到账上。",
    verdicts: [
      {
        seedId: "mu-h1",
        verdict: "unchanged",
        evidence: "毛利率 86.7%，与上季持平；还没有经过价格下跌的检验。",
      },
      {
        seedId: "mu-h2",
        verdict: "strengthened",
        evidence: "合同负债从 129 亿升到 267 亿美元，主要是客户保证金。",
      },
      { seedId: "mu-h3", verdict: "unchanged", evidence: "单季资本开支 132 亿美元，占营收 21%。" },
    ],
  },
  NVDA: {
    quarterLabel: "FY27 Q3",
    summary: "数据中心营收同比增长 110%，但应收账款周转升到 64 天，客户担保上限升到 1180 亿美元。",
    verdicts: [
      {
        seedId: "nvda-h1",
        verdict: "strengthened",
        evidence: "四大云厂第三季度资本开支合计同比增长 108%。",
      },
      { seedId: "nvda-h2", verdict: "weakened", evidence: "本季 74.8%，下季指引 71–72%。" },
      {
        seedId: "nvda-h3",
        verdict: "weakened",
        evidence: "应收账款周转天数从 60 天升到 64 天，超过阈值。",
      },
    ],
  },
  TSM: {
    quarterLabel: "FY2024 20-F",
    summary: "HPC 占比与 CoWoS 扩产符合假设，海外厂毛利稀释是下一季的关键验证点。",
    verdicts: [
      { seedId: "tsm-h1", verdict: "strengthened", evidence: "20-F 披露 HPC 营收占比继续上升。" },
      {
        seedId: "tsm-h2",
        verdict: "unchanged",
        evidence: "年度毛利率 56.1%，海外厂爬坡影响尚未完全体现。",
      },
      { seedId: "tsm-h3", verdict: "strengthened", evidence: "下游客户仍表示先进封装产能受限。" },
    ],
  },
};

export const DEMO_LEDGER = {
  accountName: "演示账户",
  deposit: { amount: 100_000, tradeDate: "2026-03-02" },
  buys: [
    { ticker: "MU", quantity: 60, price: 400.77, tradeDate: "2026-03-04" },
    { ticker: "NVDA", quantity: 110, price: 183.04, tradeDate: "2026-03-04" },
    { ticker: "TSM", quantity: 50, price: 172, tradeDate: "2026-04-15" },
  ],
} as const;

export const DEMO_ALERT_KINDS = ["irr_ladder_entry", "position_limit_breach"] as const;

export const DEMO_NOTES: Readonly<Record<string, readonly CreateResearchNoteInput[]>> = {
  MU: [
    {
      kind: "filing_note",
      periodLabel: "FY27 Q1",
      title: "10-Q：长期协议怎么约束客户",
      content:
        "协议为照付不议，多数带价格上下限；客户预交保证金，未达到最低采购量时美光可以留下部分或全部保证金。",
    },
  ],
  NVDA: [
    {
      kind: "filing_note",
      periodLabel: "FY27 Q3",
      title: "CFO 说明：承诺与担保",
      content:
        "供应承诺从 2790 亿升到 3900 亿美元，主要是多年期存储采购；客户担保上限合计 1180 亿美元，尚未付过一笔。",
    },
    {
      kind: "guidance_log",
      periodLabel: "FY27 Q3",
      title: "下季毛利率指引",
      content: "本季 GAAP 毛利率 74.8%，公司指引下季 71–72%，等二月财报核对。",
      guidanceMetric: "GAAP 毛利率",
      guidancePromised: "71–72%",
      guidanceDelivered: "",
    },
  ],
  TSM: [
    {
      kind: "filing_note",
      periodLabel: "FY2024",
      title: "20-F：海外厂毛利稀释披露",
      content: "年报披露海外晶圆厂爬坡对毛利率的稀释幅度，并说明通过定价与产品组合部分抵消。",
    },
  ],
};

export interface DemoForecastFixture {
  question: string;
  probabilities: [number, number];
  resolveInDays: number;
}

export const DEMO_FORECASTS: Readonly<Record<string, DemoForecastFixture>> = {
  MU: {
    question: "下一季毛利率不低于 85%？",
    probabilities: [0.65, 0.35],
    resolveInDays: 90,
  },
  NVDA: {
    question: "四大云厂 2026 年第四季度资本开支合计同比增速低于 30%？",
    probabilities: [0.25, 0.75],
    resolveInDays: 120,
  },
  TSM: { question: "下一季毛利率指引不低于 53%？", probabilities: [0.7, 0.3], resolveInDays: 90 },
};
