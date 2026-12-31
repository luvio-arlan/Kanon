import type { ValuationScenarioSummary } from "../../schemas/thesis";
import {
  describeStaleModel,
  formatPct,
  isUntouchedScenarioSet,
  MISSING_VALUE,
} from "../display/display-format";
import { calculateImpliedExpectations, UNSET_SCENARIO_REASON } from "../implied-expectations";
import { detectScenarioBreach } from "../scenario-signals";
import { valuationEps } from "../sec-analytics";
import { checkScenarioMonotonicity, roundTo } from "../valuation-scenarios";
import type {
  DiagnosisFinding,
  DiagnosisInput,
  DiagnosisRuleOutput,
  DiagnosisSkipped,
} from "./diagnosis-types";

export const SHALLOW_BEAR_DOWNSIDE_PCT = 15;
export const GROWTH_STRETCH_PCT = 10;
export const RERATING_DOMINANCE = 0.5;

const BASE = { dimension: "valuation", source: "三情景估值", step: 4 } as const;
const price = (value: number) => ({ value: value.toFixed(2), amount: value });

function priceFinding(v: ValuationScenarioSummary): DiagnosisFinding | null {
  if (isUntouchedScenarioSet(v)) return null;
  const breach = detectScenarioBreach(v);
  if (breach.kind === "within") return null;
  const above = breach.kind === "above_bull";
  const bound = above ? "乐观目标" : "悲观目标";
  return {
    ...BASE,
    id: `price-${breach.kind}`,
    severity: "breach",
    title: `现价已${above ? "高于" : "低于"}${bound} ${formatPct(breach.distancePct, 0)}`,
    basis: [
      { label: "现价", ...price(v.currentPrice) },
      { label: bound, ...price(breach.boundPrice) },
      ...(v.modelPrice ? [{ label: "建模时价格", ...price(v.modelPrice) }] : []),
    ],
    nextCheck: above ? "逐项重估 EPS 与倍数，找出被低估的输入" : "先排查未纳入情景的风险",
    question: above
      ? "现价要成立，EPS 和估值倍数各需要达到多少？"
      : "价格跌破悲观情景，可能反映了哪些我没有纳入的风险？",
  };
}

function structureFinding(v: ValuationScenarioSummary): DiagnosisFinding | null {
  if (isUntouchedScenarioSet(v))
    return {
      ...BASE,
      id: "scenario-untouched",
      severity: "gap",
      title: "三情景还没有设定",
      basis: [{ label: "三个目标价", value: MISSING_VALUE }],
      nextCheck: "分别写下三种情景的 EPS 与倍数",
      question: "悲观、中性、乐观三种情景，分别由哪个经营变量决定？",
    };
  const order = checkScenarioMonotonicity({
    bearTarget: v.bear.targetPrice,
    baseTarget: v.base.targetPrice,
    bullTarget: v.bull.targetPrice,
  });
  if (!order.isMonotonic)
    return {
      ...BASE,
      id: "scenario-order",
      severity: "breach",
      title: "三情景目标价次序颠倒",
      basis: [
        { label: "悲观", ...price(v.bear.targetPrice) },
        { label: "中性", ...price(v.base.targetPrice) },
        { label: "乐观", ...price(v.bull.targetPrice) },
      ],
      nextCheck: "修正情景输入，使目标价依次递增",
      question: "三种情景的 EPS 与倍数有没有相互矛盾？",
    };
  const downside = -v.bear.returnPct;
  if (v.bear.targetPrice < v.currentPrice && downside >= SHALLOW_BEAR_DOWNSIDE_PCT) return null;
  if (detectScenarioBreach(v).kind === "below_bear") return null;
  return {
    ...BASE,
    id: "shallow-bear",
    severity: "watch",
    title: downside > 0 ? `悲观情景只下跌 ${formatPct(downside, 0)}` : "悲观情景没有下跌",
    basis: [
      { label: "悲观目标", ...price(v.bear.targetPrice) },
      { label: "悲观倍数", value: `${v.bear.peMultiple}×` },
    ],
    nextCheck: "同时下调盈利与倍数，重算下行",
    question: "如果盈利与估值倍数同时收缩，悲观情景应该低到多少？",
  };
}

function reratingShare(v: ValuationScenarioSummary, trailingEps: number): number | null {
  const total = Math.log(v.base.targetPrice / v.currentPrice);
  if (!Number.isFinite(total) || total <= 0) return null;
  return Math.log(v.base.peMultiple / (v.currentPrice / trailingEps)) / total;
}

function reratingFinding(v: ValuationScenarioSummary, eps: number): DiagnosisFinding | null {
  const share = reratingShare(v, eps);
  if (share === null || share <= RERATING_DOMINANCE) return null;
  const currentPe = roundTo(v.currentPrice / eps, 1);
  return {
    ...BASE,
    id: "rerating-dependent",
    severity: "watch",
    title: "中性上行主要来自倍数扩张",
    basis: [
      { label: "倍数贡献", value: share >= 1 ? "全部" : formatPct(share * 100, 0) },
      { label: "当前倍数", value: `${currentPe}×` },
      { label: "中性倍数", value: `${v.base.peMultiple}×` },
    ],
    nextCheck: "倍数不变，只看盈利增长能带来多少回报",
    question: `如果倍数停在 ${currentPe}×，中性情景还剩多少回报？`,
  };
}

function growthFinding(
  v: ValuationScenarioSummary,
  eps: number,
  input: DiagnosisInput,
): DiagnosisFinding | DiagnosisSkipped | null {
  const history = valuationEps(input.thesis.ticker, input.secSnapshot).epsCagrPct;
  const assumed = calculateImpliedExpectations({ summary: v, trailingEps: eps }).baseEpsCagrPct;
  if (history === null || assumed === null)
    return { check: "增速假设对照", reason: "历史每股收益不足以计算增速" };
  if (assumed - history <= GROWTH_STRETCH_PCT) return null;
  return {
    ...BASE,
    id: "growth-stretch",
    severity: "watch",
    title: "中性情景的盈利增速明显高于历史",
    basis: [
      { label: "中性 EPS 年化", value: formatPct(assumed) },
      { label: "历史 EPS 年化", value: formatPct(history) },
    ],
    nextCheck: "写明支撑加速的具体产能、价格或份额变化",
    question: "是什么让未来的盈利增速高于历史，下一期财报能看到什么证据？",
  };
}

function trailingFindings(input: DiagnosisInput): DiagnosisRuleOutput {
  if (input.secSnapshot === undefined) return { findings: [], checked: 0, skipped: [] };
  const v = input.thesis.valuation;
  const { value: eps, reason } = valuationEps(input.thesis.ticker, input.secSnapshot);
  if (eps === null || eps <= 0)
    return {
      findings: [],
      checked: 0,
      skipped: [{ check: "倍数与增速拆解", reason: reason ?? "缺少正值的最近财年每股收益" }],
    };
  const blocked = isUntouchedScenarioSet(v)
    ? UNSET_SCENARIO_REASON
    : describeStaleModel(v) && "情景价格已过期，先重估";
  if (blocked)
    return {
      findings: [],
      checked: 0,
      skipped: [{ check: "倍数与增速拆解", reason: blocked }],
    };
  const rerating = reratingFinding(v, eps);
  const growth = growthFinding(v, eps, input);
  const skipped = growth && !("severity" in growth) ? [growth] : [];
  const findings = [rerating, growth].filter(
    (item): item is DiagnosisFinding => item !== null && "severity" in item,
  );
  return { findings, checked: 2 - skipped.length, skipped };
}

export function diagnoseValuation(input: DiagnosisInput): DiagnosisRuleOutput {
  const v = input.thesis.valuation;
  const trailing = trailingFindings(input);
  const own = [priceFinding(v), structureFinding(v)].filter(
    (f): f is DiagnosisFinding => f !== null,
  );
  return {
    findings: [...own, ...trailing.findings],
    checked: 2 + trailing.checked,
    skipped: trailing.skipped,
  };
}
