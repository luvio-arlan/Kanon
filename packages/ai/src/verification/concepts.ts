const CONCEPT_CUES: ReadonlyArray<readonly [RegExp, string]> = [
  [/毛利率|gross\s+margin/i, "gross_margin"],
  [/税率|tax\s+rate/i, "tax_rate"],
  [/(?:营业|经营|运营|EBIT\s*)利润率|operating\s+margin|ebit\s+margin/i, "operating_margin"],
  [
    /(?:营业|经营|运营)利润(?!率)|operating\s+(?:income|profit)|\bebit\b(?!\s*(?:margin|利润率))/i,
    "operating_income",
  ],
  [/净利率|net\s+margin/i, "net_margin"],
  [/营收|营业收入|收入|revenue|sales/i, "revenue"],
  [/净利润|净亏损|net\s+(?:income|loss)/i, "net_income"],
  [/自由现金流|fcf\b|free\s+cash\s+flow/i, "free_cash_flow"],
  [/(?:经营|运营)(?:活动)?现金流|(?<!\/)\bocf\b|operating cash flow/i, "operating_cash_flow"],
  [/SBC\s*\/\s*OCF/i, "sbc_ocf"],
  [/应收(?:账款)?周转天数|\bdso\b|days sales outstanding/i, "dso"],
  [/(?:存货|库存)周转天数|\bdio\b|days inventory outstanding/i, "dio"],
  [/应收账款|accounts receivable/i, "receivables"],
  [/存货|库存|\binventory\b/i, "inventory"],
  [/资本开支|资本支出|\bcapex\b|capital expenditures?/i, "capex"],
  [/每股价值|value per share/i, "value_per_share"],
  [/\beps\b|每股收益|(?<!value )per\s+share/i, "diluted_eps"],
  [/roic|投入资本回报/i, "roic"],
  [/roe|净资产收益/i, "roe"],
  [/wacc|折现率/i, "wacc"],
  [/参考价|现价|current price|share price/i, "share_price"],
  [/(?:情景|中性|悲观|乐观)目标|目标价/i, "scenario_price"],
];

function closer(pos: number, previous: number, last: boolean) {
  return last ? pos > previous : pos < previous;
}

function matchClosestCue(slice: string, pickLast: boolean): string | null {
  let best: { concept: string; pos: number } | null = null;
  for (const [re, concept] of CONCEPT_CUES) {
    const matches = slice.matchAll(new RegExp(re.source, "gi"));
    const m = pickLast ? [...matches].at(-1) : matches.next().value;
    if (m?.index === undefined) continue;
    const pos = pickLast ? m.index + m[0].length : m.index;
    if (!best || closer(pos, best.pos, pickLast)) best = { concept, pos };
  }
  return best?.concept ?? null;
}

const BOUNDARY = /[。！？；;，、\n]|,(?!\d{3}\b)|\.\s+/;
export function inferNearbyConcept(text: string, index: number, radius: number): string | null {
  const before =
    text
      .slice(Math.max(0, index - radius), index)
      .split(BOUNDARY)
      .at(-1) ?? "";
  const after = text.slice(index, index + 32).split(BOUNDARY)[0] ?? "";
  const direct = after.match(
    /^[^\d]{0,4}\d[\d.,]*\s*(?:[%％]|倍|美元|USD|bps)?\s*([\u4e00-\u9fff]+|[a-z]+(?: [a-z]+)?)/i,
  )?.[1];
  if (direct && /(?:与|及|和|and)\s*$/i.test(before)) {
    const suffix = matchClosestCue(direct, false);
    if (suffix) return suffix;
  }
  const cue = matchClosestCue(before, true);
  if (cue) return cue;
  if (/^(?:\s*(?:基期|情景|由|从|→)|.*[→])/.test(before)) {
    const parent = text
      .slice(Math.max(0, index - radius), index)
      .split(/[。！？；;\n]/)
      .at(-1);
    if (parent) return matchClosestCue(parent, true);
  }
  return matchClosestCue(after, false);
}
