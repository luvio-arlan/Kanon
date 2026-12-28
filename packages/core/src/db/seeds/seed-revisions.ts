import type { RevisionStep } from "../../schemas/research";

export const SEED_REVISIONS: ReadonlyArray<{
  id: string;
  thesisId: string;
  step: RevisionStep;
  summary: string;
  currentPrice: number;
  baseTargetPrice: number;
  riskRewardRatio: number | null;
  readinessScore: number;
  createdAt: Date;
}> = [
  {
    id: "rev-mu-seed-1",
    thesisId: "thesis-mu",
    step: "valuation",
    summary: "FY27 Q1 10-Q 后重估：中性情景按 95 美元每股收益、10 倍市盈率计算",
    currentPrice: 760.19,
    baseTargetPrice: 950,
    riskRewardRatio: 0.46,
    readinessScore: 100,
    createdAt: new Date("2026-12-24T10:00:00.000Z"),
  },
  {
    id: "rev-mu-seed-2",
    thesisId: "thesis-mu",
    step: "discipline",
    summary: "写下减仓条件：毛利率环比下降超过 10 个百分点，且合同负债开始减少",
    currentPrice: 760.19,
    baseTargetPrice: 950,
    riskRewardRatio: 0.46,
    readinessScore: 100,
    createdAt: new Date("2026-12-18T14:30:00.000Z"),
  },
  {
    id: "rev-nvda-seed-1",
    thesisId: "thesis-nvda",
    step: "cross_checks",
    summary: "对照四大云厂与美光的 10-Q，新增一条关于客户融资的分歧",
    currentPrice: 141.83,
    baseTargetPrice: 208,
    riskRewardRatio: 1.15,
    readinessScore: 100,
    createdAt: new Date("2026-12-22T09:15:00.000Z"),
  },
];
