import type { CreateResearchNoteInput, HypothesisVerdictItem } from "../../schemas/research";
import { SEED_THESIS_RECORDS } from "./seed-theses";
import { SEED_THESIS_TSM } from "./seed-thesis-tsm";
import type { SeedThesisRecord } from "./seed-types";

/** MU, NVDA and TSM: the three dossiers `pnpm demo:seed` provisions for the demo account. */
export const DEMO_THESIS_RECORDS: readonly SeedThesisRecord[] = [
  ...SEED_THESIS_RECORDS,
  SEED_THESIS_TSM,
];

export const DEMO_DISPLAY_NAME = "演示研究员";

export interface DemoReviewFixture {
  quarterLabel: string;
  summary: string;
  /** Keyed by the seed hypothesis id; the seeder maps it to the user-scoped id. */
  verdicts: ReadonlyArray<
    Omit<HypothesisVerdictItem, "hypothesisId" | "title"> & { seedId: string }
  >;
}

export const DEMO_REVIEWS: Readonly<Record<string, DemoReviewFixture>> = {
  MU: {
    quarterLabel: "FY26 Q4",
    summary: "HBM 出货与数据中心占比继续抬升，传统 DRAM 价格仍有波动，维持观察三星良率。",
    verdicts: [
      {
        seedId: "mu-h1",
        verdict: "strengthened",
        evidence: "10-K 披露 HBM 营收环比增长，客户锁单延至 2027。",
      },
      { seedId: "mu-h2", verdict: "unchanged", evidence: "数据中心毛利率持平，未见价格战迹象。" },
      { seedId: "mu-h3", verdict: "unchanged", evidence: "库存天数回落但仍高于周期中枢。" },
    ],
  },
  NVDA: {
    quarterLabel: "FY27 Q3",
    summary: "数据中心营收与毛利率符合假设，云厂资本开支指引分化，H3 继续列为观察项。",
    verdicts: [
      {
        seedId: "nvda-h1",
        verdict: "strengthened",
        evidence: "数据中心年化营收超过阈值，推理占比提升。",
      },
      { seedId: "nvda-h2", verdict: "unchanged", evidence: "毛利率维持在 72% 以上。" },
      { seedId: "nvda-h3", verdict: "weakened", evidence: "一家云厂下调下一年度 CapEx 指引。" },
    ],
  },
  TSM: {
    quarterLabel: "FY2025 20-F",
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
    { ticker: "MU", quantity: 60, price: 96, tradeDate: "2026-03-04" },
    { ticker: "NVDA", quantity: 110, price: 118, tradeDate: "2026-03-04" },
    { ticker: "TSM", quantity: 50, price: 172, tradeDate: "2026-04-15" },
  ],
} as const;

/** WP3 rules switched on for the demo; evaluated once at seed time for this account only. */
export const DEMO_ALERT_KINDS = ["irr_ladder_entry", "position_limit_breach"] as const;

export const DEMO_NOTES: Readonly<Record<string, readonly CreateResearchNoteInput[]>> = {
  MU: [
    {
      kind: "earnings_call",
      periodLabel: "FY26 Q4",
      title: "电话会：HBM 锁单与产能分配",
      content:
        "管理层表示 2026 年 HBM 产能已全部锁定，12 层产品占出货比例继续提升；资本开支向 HBM 倾斜。",
    },
  ],
  NVDA: [
    {
      kind: "earnings_call",
      periodLabel: "FY27 Q3",
      title: "电话会：推理需求与供给约束",
      content:
        "管理层强调推理负载占比上升，机柜级产品供给仍受先进封装约束；未给出下一年度 CapEx 口径。",
    },
    {
      kind: "guidance_log",
      periodLabel: "FY27 Q3",
      title: "毛利率指引兑现",
      content: "上季指引非 GAAP 毛利率 72% 以上，本季实际兑现。",
      guidanceMetric: "非 GAAP 毛利率",
      guidancePromised: "> 72%",
      guidanceDelivered: "兑现",
    },
  ],
  TSM: [
    {
      kind: "filing_note",
      periodLabel: "FY2025",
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

/** Open forecasts only: resolve dates sit in the future, never backfilled. */
export const DEMO_FORECASTS: Readonly<Record<string, DemoForecastFixture>> = {
  MU: {
    question: "下一季数据中心毛利率不低于 42%？",
    probabilities: [0.65, 0.35],
    resolveInDays: 90,
  },
  NVDA: {
    question: "两家以上北美云厂在下次财报下调 CapEx 指引？",
    probabilities: [0.25, 0.75],
    resolveInDays: 120,
  },
  TSM: { question: "下一季毛利率指引不低于 53%？", probabilities: [0.7, 0.3], resolveInDays: 90 },
};
