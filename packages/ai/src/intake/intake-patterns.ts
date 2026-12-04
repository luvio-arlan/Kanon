import type { IntakeMetric, IntakeUnit } from "@kanon/core";

export interface UnitBanner {
  currency: string;
  multiplier: number;
  label: string;
}

export interface MetricMatch {
  metric: IntakeMetric;
  unit: IntakeUnit;
  label: string;
}

const METRIC_RULES: ReadonlyArray<{ metric: IntakeMetric; unit: IntakeUnit; pattern: RegExp }> = [
  {
    metric: "gross_margin",
    unit: "pct",
    pattern: /\b(?:gross\s+profit\s+margin|gross\s+margin)\b|毛利率/i,
  },
  {
    metric: "operating_margin",
    unit: "pct",
    pattern: /\b(?:operating\s+profit\s+margin|operating\s+margin)\b|营业利润率|经营利润率/i,
  },
  {
    metric: "diluted_eps",
    unit: "per_share",
    pattern:
      /\b(?:diluted\s+(?:earnings\s+per\s+share|eps)|earnings\s+per\s+share\s*\(?diluted\)?|\beps\b)\b|摊薄每股盈利|稀释每股收益|每股盈利|每股收益/i,
  },
  {
    metric: "free_cash_flow",
    unit: "currency",
    pattern: /\b(?:free\s+cash\s+flow|fcf)\b|自由现金流/i,
  },
  {
    metric: "capex",
    unit: "currency",
    pattern: /\b(?:capital\s+expenditures?|capex)\b|资本开支|资本支出/i,
  },
  { metric: "gross_profit", unit: "currency", pattern: /\bgross\s+profit\b|毛利(?!率)/i },
  {
    metric: "operating_income",
    unit: "currency",
    pattern: /\b(?:operating\s+(?:profit|income)|profit\s+from\s+operations)\b|经营盈利|营业利润/i,
  },
  {
    metric: "net_income",
    unit: "currency",
    pattern:
      /\b(?:profit\s+for\s+the\s+year|profit\s+attributable|net\s+(?:income|profit))\b|年内盈利|期内盈利|净利润/i,
  },
  {
    metric: "cash",
    unit: "currency",
    pattern: /\bcash\s+and\s+cash\s+equivalents\b|现金及现金等价物/i,
  },
  {
    metric: "total_debt",
    unit: "currency",
    pattern: /\b(?:total\s+(?:borrowings|debt)|bank\s+borrowings)\b|借款总额|总债务|银行借款/i,
  },
  {
    metric: "revenue",
    unit: "currency",
    pattern: /\b(?:total\s+revenue|revenues?|turnover)\b|营业收入|营业额|总收入|营收/i,
  },
  {
    metric: "guidance",
    unit: "currency",
    pattern: /\b(?:guidance|outlook|expect(?:s|ed)?\s+to\s+reach)\b|指引|展望/i,
  },
];

const BANNER_RULES: ReadonlyArray<UnitBanner & { pattern: RegExp }> = [
  {
    currency: "HKD",
    multiplier: 1e4,
    label: "HKD 万元",
    pattern: /(?:HK\$|HKD|港币|港元)\s*万元?/i,
  },
  { currency: "CNY", multiplier: 1e4, label: "CNY 万元", pattern: /(?:CNY|RMB|人民币)\s*万元?/i },
  { currency: "USD", multiplier: 1e4, label: "USD 万元", pattern: /(?:US\$|USD|美元)\s*万元?/i },
  {
    currency: "HKD",
    multiplier: 1e3,
    label: "HK$'000",
    pattern: /HK\$\s*['’]?\s*000|HKD\s*['’]?\s*000|港币千元|港元千元/i,
  },
  {
    currency: "HKD",
    multiplier: 1e6,
    label: "HK$ million",
    pattern: /(?:HK\$|HKD)\s*(?:in\s+)?(?:millions?|mn\b)|港币百万元|港元百万元/i,
  },
  {
    currency: "HKD",
    multiplier: 1e9,
    label: "HK$ billion",
    pattern: /(?:HK\$|HKD)\s*(?:in\s+)?(?:billions?|bn\b)|港币十亿元/i,
  },
  {
    currency: "CNY",
    multiplier: 1e3,
    label: "RMB'000",
    pattern: /(?:RMB|CNY)\s*['’]?\s*000|人民币千元/i,
  },
  {
    currency: "CNY",
    multiplier: 1e6,
    label: "RMB million",
    pattern: /(?:RMB|CNY)\s*(?:in\s+)?(?:millions?|mn\b)|人民币百万元/i,
  },
  {
    currency: "CNY",
    multiplier: 1e8,
    label: "RMB 亿",
    pattern: /(?:人民币|RMB|CNY)\s*亿元|亿元人民币/i,
  },
  {
    currency: "CNY",
    multiplier: 1e9,
    label: "RMB billion",
    pattern: /(?:RMB|CNY)\s*(?:in\s+)?(?:billions?|bn\b)/i,
  },
  {
    currency: "USD",
    multiplier: 1e3,
    label: "US$'000",
    pattern: /(?:US\$|USD)\s*['’]?\s*000|美元千元/i,
  },
  {
    currency: "USD",
    multiplier: 1e6,
    label: "US$ million",
    pattern: /(?:US\$|USD)\s*(?:in\s+)?(?:millions?|mn\b)|美元百万元/i,
  },
  {
    currency: "USD",
    multiplier: 1e9,
    label: "US$ billion",
    pattern: /(?:US\$|USD)\s*(?:in\s+)?(?:billions?|bn\b)|美元十亿元/i,
  },
];

export function detectUnitBanners(text: string): UnitBanner[] {
  const hits: UnitBanner[] = [];
  for (const rule of BANNER_RULES) {
    if (rule.pattern.test(text)) {
      hits.push({ currency: rule.currency, multiplier: rule.multiplier, label: rule.label });
    }
  }
  return hits;
}

export function detectMetric(text: string): MetricMatch | null {
  for (const rule of METRIC_RULES) {
    const m = rule.pattern.exec(text);
    if (m) return { metric: rule.metric, unit: rule.unit, label: m[0].trim() };
  }
  return null;
}
